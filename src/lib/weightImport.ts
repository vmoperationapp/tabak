import { isValidDateKey } from './dates';

/**
 * Başka uygulamadan kilo geçmişi alma. Tarayıcı uygulaması Apple Health'e doğrudan bağlanamaz; kullanıcı
 * Sağlık uygulamasının "Tüm Sağlık Verilerini Dışa Aktar" dosyasını (export.zip) seçer. Dosya cihazda
 * okunur, yalnız vücut ağırlığı satırları alınır, gerisi atılır. CSV de olur (tarih ve kilo sütunu).
 */
export interface ImportedWeight {
  date: string;
  kg: number;
}

const UNIT_KG: Record<string, number> = { kg: 1, lb: 0.45359237, st: 6.35029318, g: 0.001 };
const okKg = (kg: number) => Number.isFinite(kg) && kg >= 20 && kg <= 400;
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** Aynı güne birden çok ölçüm varsa günün son ölçümü kalır. */
function byDay(rows: { at: string; kg: number }[]): ImportedWeight[] {
  const days = new Map<string, { at: string; kg: number }>();
  for (const r of rows) {
    const date = r.at.slice(0, 10);
    const old = days.get(date);
    if (!old || r.at >= old.at) days.set(date, r);
  }
  return [...days].map(([date, r]) => ({ date, kg: Math.round(r.kg * 10) / 10 })).sort((a, b) => a.date.localeCompare(b.date));
}

/** export.xml yüzlerce MB olabilir; akış halinde taranır, tamamı belleğe alınmaz. */
export async function weightsFromHealthXml(stream: ReadableStream<Uint8Array>): Promise<ImportedWeight[]> {
  const rows: { at: string; kg: number }[] = [];
  const reader = stream.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += value;
    let from = 0;
    let cut = Math.max(0, buf.length - 10);
    for (;;) {
      const start = buf.indexOf('<Record ', from);
      if (start < 0) break;
      const end = buf.indexOf('>', start);
      if (end < 0) {
        cut = start;
        break;
      }
      const tag = buf.slice(start, end);
      from = end;
      if (!tag.includes('"HKQuantityTypeIdentifierBodyMass"')) continue;
      const at = attr(tag, 'startDate') ?? '';
      const kg = Number(attr(tag, 'value')) * (UNIT_KG[attr(tag, 'unit') ?? ''] ?? NaN);
      if (isValidDateKey(at.slice(0, 10)) && okKg(kg)) rows.push({ at, kg });
    }
    // Yarım kalmış etiket bir sonraki parçada tamamlanır
    buf = buf.slice(Math.max(from, cut));
    if (done) break;
  }
  return byDay(rows);
}

/** Zip içindeki export.xml'i bulur (merkezî dizinden) ve açılmış akışını verir. */
export async function healthXmlFromZip(file: Blob): Promise<ReadableStream<Uint8Array> | null> {
  const tailSize = Math.min(file.size, 66_000);
  const tail = new DataView(await file.slice(file.size - tailSize).arrayBuffer());
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const cdSize = tail.getUint32(eocd + 12, true);
  const cdStart = tail.getUint32(eocd + 16, true);
  if (cdStart === 0xffffffff || cdSize > 50_000_000) return null; // Zip64: XML dosyası ayrıca seçilebilir
  const cd = new DataView(await file.slice(cdStart, cdStart + cdSize).arrayBuffer());
  for (let p = 0; p + 46 <= cd.byteLength && cd.getUint32(p, true) === 0x02014b50; ) {
    const method = cd.getUint16(p + 10, true);
    const size = cd.getUint32(p + 20, true);
    const nameLen = cd.getUint16(p + 28, true);
    const skip = cd.getUint16(p + 30, true) + cd.getUint16(p + 32, true);
    const offset = cd.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    if (/(^|\/)(export|dışa aktarılan|disa aktarilan)\.xml$/i.test(name.normalize('NFC')) || (/^apple_health_export\/[^/]+\.xml$/i.test(name) && !/cda/i.test(name))) {
      const local = new DataView(await file.slice(offset, offset + 30).arrayBuffer());
      const start = offset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
      const body = file.slice(start, start + size).stream() as ReadableStream<Uint8Array>;
      if (method === 0) return body;
      if (method === 8) return body.pipeThrough(new DecompressionStream('deflate-raw') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
      return null;
    }
    p += 46 + nameLen + skip;
  }
  return null;
}

function parseDate(s: string): string | undefined {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  const tr = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(s);
  const key = iso ? iso[0] : tr ? `${tr[3]}-${tr[2].padStart(2, '0')}-${tr[1].padStart(2, '0')}` : '';
  return isValidDateKey(key) ? key : undefined;
}

/** Tarih (YYYY-AA-GG veya GG.AA.YYYY) ve kilo içeren satırlar. Okunamayan satır sayısı da bildirilir. */
export function weightsFromCsv(text: string): { rows: ImportedWeight[]; skipped: number } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const sep = lines.some((l) => l.includes(';')) ? ';' : lines.some((l) => l.includes('\t')) ? '\t' : ',';
  const rows: { at: string; kg: number }[] = [];
  let skipped = 0;
  lines.forEach((line, i) => {
    const cells = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
    const dateIx = cells.findIndex((c) => parseDate(c));
    const nums = cells.flatMap((c, j) => (j !== dateIx && /^\d{2,3}([.,]\d+)?(\s*kg)?$/i.test(c) ? [Number(c.replace(/\s*kg/i, '').replace(',', '.'))] : []));
    const kg = nums.find(okKg);
    if (dateIx >= 0 && kg !== undefined) rows.push({ at: parseDate(cells[dateIx])!, kg });
    else if (i > 0) skipped++;
  });
  return { rows: byDay(rows), skipped };
}

export async function readWeightFile(file: File): Promise<{ rows: ImportedWeight[]; skipped: number }> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const xml = await healthXmlFromZip(file);
    return { rows: xml ? await weightsFromHealthXml(xml) : [], skipped: 0 };
  }
  if ((await file.slice(0, 200).text()).trimStart().startsWith('<')) return { rows: await weightsFromHealthXml(file.stream() as ReadableStream<Uint8Array>), skipped: 0 };
  return weightsFromCsv(await file.text());
}
