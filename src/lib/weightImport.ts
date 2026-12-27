import { isValidDateKey } from './dates';
import type { Units } from './format';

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

/** Aynı güne birden çok ölçüm varsa günün son ölçümü kalır. Libre gösterilecekse iki basamak saklanır, yoksa 0,1 libre kayar. */
function byDay(rows: { at: string; kg: number }[], unit?: Units): ImportedWeight[] {
  const step = unit === 'us' ? 100 : 10;
  const days = new Map<string, { at: string; kg: number }>();
  for (const r of rows) {
    const date = r.at.slice(0, 10);
    const old = days.get(date);
    if (!old || r.at >= old.at) days.set(date, r);
  }
  return [...days].map(([date, r]) => ({ date, kg: Math.round(r.kg * step) / step })).sort((a, b) => a.date.localeCompare(b.date));
}

/** export.xml yüzlerce MB olabilir; akış halinde taranır, tamamı belleğe alınmaz. */
export async function weightsFromHealthXml(stream: ReadableStream<Uint8Array>, unit?: Units): Promise<ImportedWeight[]> {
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
  return byDay(rows, unit);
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

/** Eğik çizgili tarihte gün mü önce, ay mı (ABD) */
export type DateOrder = 'dmy' | 'mdy';
export interface WeightFile {
  rows: ImportedWeight[];
  /** Okunamayan satır sayısı */
  skipped: number;
  /** 3/4/2026 gibi iki türlü okunabilen tarihler var ve dosyadan anlaşılmıyor; sıra kullanıcıya sorulur */
  ambiguous?: boolean;
}

const LOCAL_DATE = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/;

function parseDate(s: string, order: DateOrder): string | undefined {
  const iso = /^\d{4}-\d{2}-\d{2}/.exec(s);
  if (iso) return isValidDateKey(iso[0]) ? iso[0] : undefined;
  const m = LOCAL_DATE.exec(s);
  if (!m) return undefined;
  // Noktalı yazım (03.12.2026) her ülkede gün.ay.yıldır
  const [d, mo] = order === 'mdy' && m[2] !== '.' ? [m[3], m[1]] : [m[1], m[3]];
  const key = `${m[4].padStart(4, '20')}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return isValidDateKey(key) ? key : undefined;
}

/** Tırnak içindeki ayırıcı ("80,4") hücreyi bölmez */
function splitCells(line: string, sep: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === sep && !quoted) {
      out.push(cell.trim());
      cell = '';
    } else cell += ch;
  }
  return [...out, cell.trim()];
}

const LB = /(^|[^\p{L}])(lbs?|pounds?|libre)($|[^\p{L}])/iu;
const KG = /(^|[^\p{L}])(kgs?|kilogram\p{L}*)($|[^\p{L}])/iu;
const unitOf = (s: string): Units | undefined => (LB.test(s) ? 'us' : KG.test(s) ? 'metric' : undefined);
const NUMBER = /^(\d{2,3}(?:[.,]\d+)?)\s*(kgs?|lbs?)?$/i;
const WEIGHT_COLUMN = /kilo|ağırlı|agirli|weight|mass|gewicht|poids|peso/i;
/** Kilo gibi yazılan ama vücut ağırlığı olmayan sütunlar */
const OTHER_COLUMN = /fat|yağ|yag|lean|muscle|kas|bone|kemik|water|su(yu)?\b|goal|target|hedef|trend|change|değişim|fark|bmi|vki|index|indeks/i;

/**
 * Tarih ve kilo içeren satırlar. Kilo sütunu başlıktan bulunur; başlık yoksa ilk uygun sayı alınır. Birim başlıkta, hücrede ya da
 * birim sütununda aranır; hiçbirinde yazmıyorsa `unit` sayılır (önizlemede ilk ve son kilo gösterilir).
 */
export function weightsFromCsv(text: string, opts: { order?: DateOrder; unit?: Units } = {}): WeightFile {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const bare = lines.map((l) => l.replace(/"[^"]*"/g, ''));
  const sep = bare.some((l) => l.includes(';')) ? ';' : bare.some((l) => l.includes('\t')) ? '\t' : ',';
  const table = lines.map((l) => splitCells(l, sep));

  const slashed = table.flatMap((cells) => cells.map((x) => LOCAL_DATE.exec(x)).filter((m) => m && m[2] !== '.')) as RegExpExecArray[];
  const dayFirst = slashed.some((m) => Number(m[1]) > 12);
  const monthFirst = slashed.some((m) => Number(m[3]) > 12);
  const order: DateOrder = opts.order ?? (monthFirst && !dayFirst ? 'mdy' : 'dmy');
  const ambiguous = !opts.order && !dayFirst && !monthFirst && slashed.some((m) => m[1] !== m[3]);

  const hasDate = (cells: string[]) => cells.some((x) => parseDate(x, order));
  const first = table.findIndex(hasDate);
  const above = first < 0 ? [] : table.slice(0, first);
  const header = above.findLast((cells) => cells.length > 1);
  const column = header ? header.findIndex((h) => WEIGHT_COLUMN.test(h) && !OTHER_COLUMN.test(h)) : -1;
  const fileUnit = (header && unitOf(header[column] ?? '')) ?? above.map((cells) => unitOf(cells.join(' '))).find(Boolean) ?? opts.unit ?? 'metric';

  const rows: { at: string; kg: number }[] = [];
  let skipped = 0;
  table.forEach((raw, i) => {
    let cells = raw;
    // Tırnaksız ondalık virgül (80,4) hücreyi ikiye böldüyse geri birleştirilir
    if (sep === ',' && header && column >= 0 && cells.length === header.length + 1 && /^\d{2,3}$/.test(cells[column]) && /^\d{1,2}$/.test(cells[column + 1])) {
      cells = [...cells.slice(0, column), `${cells[column]}.${cells[column + 1]}`, ...cells.slice(column + 2)];
    }
    const dateIx = cells.findIndex((x) => parseDate(x, order));
    if (dateIx < 0) {
      if (i > Math.max(first, 0)) skipped++;
      return;
    }
    const rowUnit = cells.map((x) => (/^(kgs?|lbs?|pounds?)$/i.test(x) ? unitOf(x) : undefined)).find(Boolean);
    const toKg = (x: string) => {
      const m = NUMBER.exec(x);
      if (!m) return NaN;
      const unit = unitOf(m[2] ?? '') ?? rowUnit ?? fileUnit;
      return Number(m[1].replace(',', '.')) * (unit === 'us' ? UNIT_KG.lb : 1);
    };
    const kg = column >= 0 ? toKg(cells[column] ?? '') : (cells.filter((_, j) => j !== dateIx).map(toKg).find(okKg) ?? NaN);
    const key = parseDate(cells[dateIx], order)!;
    // Saat yalnız ISO yazımda karşılaştırılabilir
    if (okKg(kg)) rows.push({ at: cells[dateIx].startsWith(key) ? cells[dateIx] : key, kg });
    else skipped++;
  });
  return { rows: byDay(rows, opts.unit), skipped, ...(ambiguous ? { ambiguous } : {}) };
}

export async function readWeightFile(file: File, opts: { order?: DateOrder; unit?: Units } = {}): Promise<WeightFile> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const xml = await healthXmlFromZip(file);
    return { rows: xml ? await weightsFromHealthXml(xml, opts.unit) : [], skipped: 0 };
  }
  if ((await file.slice(0, 200).text()).trimStart().startsWith('<')) return { rows: await weightsFromHealthXml(file.stream() as ReadableStream<Uint8Array>, opts.unit), skipped: 0 };
  return weightsFromCsv(await file.text(), opts);
}
