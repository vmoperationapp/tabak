/**
 * Etiket fotoğrafını okuma akışı: yazıyı bul → oku → tabloyu bul → tabloyu büyütüp yeniden oku.
 * Modeller dışarıdan verilir (uygulamada src/workers/ocr.worker.ts, ölçümde aynı worker).
 */
import { layoutText, type ReadLine } from './labelLayout.ts';
import { nutrientOf } from './labelParser.ts';
import { boxesFrom, decodeLine, detectorInput, lineInput, splitTall, type LineWord, type Pixels, type Quad } from './ppocr.ts';

export interface Models {
  /** [1,3,h,w] → [1,1,h,w] olasılık haritası */
  detect: (chw: Float32Array, width: number, height: number) => Promise<ArrayLike<number>>;
  /** [1,3,48,w] → [1,adım,sınıf] */
  read: (chw: Float32Array, width: number) => Promise<{ data: ArrayLike<number>; steps: number; classes: number }>;
  chars: string[];
}

/** Bulma modeline verilen uzun kenar */
const DETECT_SIDE = 1280;
/** Bir taramada okunacak en çok satır (kalabalık ambalajda süre sınırsız uzamasın) */
const MAX_LINES = 220;

interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

function crop(img: Pixels, r: Region): Pixels {
  const data = new Uint8ClampedArray(r.width * r.height * 4);
  for (let y = 0; y < r.height; y++) {
    const from = ((r.y + y) * img.width + r.x) * 4;
    data.set(img.data.subarray(from, from + r.width * 4), y * r.width * 4);
  }
  return { data, width: r.width, height: r.height };
}

/** Saat yönünde çeyrek dönüşler */
export function rotate({ data, width: w, height: h }: Pixels, turns: number): Pixels {
  const t = ((turns % 4) + 4) % 4;
  if (!t) return { data, width: w, height: h };
  const src = new Uint32Array(data.buffer, data.byteOffset, w * h);
  const out = new Uint32Array(w * h);
  const W = t === 2 ? w : h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [X, Y] = t === 1 ? [h - 1 - y, x] : t === 2 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x];
      out[Y * W + X] = src[y * w + x];
    }
  }
  return { data: new Uint8ClampedArray(out.buffer), width: W, height: t === 2 ? h : w };
}

const surely = (words: LineWord[]) => {
  const n = words.reduce((s, w) => s + w.text.length, 0);
  return n ? words.reduce((s, w) => s + w.conf * w.text.length, 0) / n : 0;
};

/** Fotoğrafın okumaları, en ayrıntılısı başta. parseLabel ayrı okumaları birbiriyle karşılaştırır. */
export async function scanLines(photo: Pixels, models: Models, onProgress: (ratio: number) => void = () => {}): Promise<ReadLine[][]> {
  const find = async (img: Pixels): Promise<Quad[]> => {
    const input = detectorInput(img, DETECT_SIDE);
    const prob = await models.detect(input.chw, input.width, input.height);
    return boxesFrom(prob, input.width, input.height, img.width / input.width, img.height / input.height);
  };
  const readOne = async (img: Pixels, q: Quad): Promise<ReadLine> => {
    const line = lineInput(img, q);
    const { data, steps, classes } = await models.read(line.chw, line.width);
    return { q, words: decodeLine(data, steps, classes, models.chars) };
  };
  const readAll = async (img: Pixels, quads: Quad[], from: number, to: number): Promise<ReadLine[]> => {
    const lines = splitTall(img, quads);
    const list = lines.length > MAX_LINES ? [...lines].sort((a, b) => b.w * b.h - a.w * a.h).slice(0, MAX_LINES) : lines;
    const out: ReadLine[] = [];
    for (const [i, q] of list.entries()) {
      out.push(await readOne(img, q));
      onProgress(from + ((to - from) * (i + 1)) / list.length);
    }
    return out;
  };

  let img = photo;
  let quads = await find(img);
  onProgress(0.15);
  // Yan duran fotoğraf: yazı kutularının çoğu dikeyse çeyrek çevrilir
  const upright = quads.reduce((s, q) => s + (q.h > q.w * 1.5 ? -q.h : q.w > q.h * 1.5 ? q.w : 0), 0);
  if (upright < 0) {
    img = rotate(img, 1);
    quads = await find(img);
  }
  // Baş aşağı mı? En uzun birkaç satır iki yönde okunup karşılaştırılır
  const probe = quads.filter((q) => q.w > q.h * 2.5).sort((a, b) => b.w / b.h - a.w / a.h).slice(0, 6);
  const trust = async (flip: number) => {
    let s = 0;
    for (const q of probe) s += surely((await readOne(img, { ...q, angle: q.angle + flip })).words);
    return probe.length ? s / probe.length : 1;
  };
  const straight = await trust(0);
  if (straight < 0.8 && (await trust(Math.PI)) > straight + 0.08) {
    img = rotate(img, 2);
    quads = await find(img);
  }
  onProgress(0.2);
  let first = await readAll(img, quads, 0.2, 0.6);
  let table = tableRegion(first, img);
  // Tablo fotoğrafın küçük bir köşesindeyse bütün fotoğrafta okunamaz: dört parça ayrı ayrı büyütülür
  if (!table && Math.max(img.width, img.height) > DETECT_SIDE * 1.2) {
    let best = 0;
    for (const [i, r] of quarters(img).entries()) {
      const part = crop(img, r);
      const lines = shift(await readAll(part, await find(part), 0.4 + i * 0.07, 0.47 + i * 0.07), r);
      const names = namesIn(lines).length;
      if (names > Math.max(1, best)) {
        const t = tableRegion(lines, img);
        if (t) [first, table, best] = [lines, t, names];
      }
    }
  }
  if (!table) return [first];
  const close = crop(img, table);
  const near = await find(close);
  onProgress(0.65);
  const second = await readAll(close, near, 0.65, 1);
  return [shift(second, table), first];
}

const shift = (lines: ReadLine[], r: Region): ReadLine[] => lines.map((l) => ({ ...l, q: { ...l.q, cx: l.q.cx + r.x, cy: l.q.cy + r.y } }));

/** Birbirine biraz binen dört parça */
function quarters({ width, height }: Pixels): Region[] {
  const w = Math.ceil(width * 0.58);
  const h = Math.ceil(height * 0.58);
  return [0, height - h].flatMap((y) => [0, width - w].map((x) => ({ x, y, width: w, height: h })));
}

const textOf = (l: ReadLine) => l.words.map((w) => w.text).join(' ');
const namesIn = (lines: ReadLine[]) => lines.filter((l) => nutrientOf(textOf(l)));

/** Fotoğraf → labelParser metni; okumalar '\f' ile ayrılır */
export const scanPixels = async (...args: Parameters<typeof scanLines>): Promise<string> => (await scanLines(...args)).map(layoutText).join('\f');

/** Besin adlarının ve sayılarının bulunduğu bölge; ad yoksa null */
function tableRegion(lines: ReadLine[], img: Pixels): Region | null {
  const names = namesIn(lines);
  if (names.length < 2) return null;
  const H = names.map((l) => l.q.h).sort((a, b) => a - b)[names.length >> 1];
  // Adların en kalabalık kümesi: ambalajın başka yerinde geçen "süt yağı" bölgeyi büyütmesin
  const group = names.map((n) => names.filter((o) => Math.abs(o.q.cy - n.q.cy) < H * 14 && Math.abs(o.q.cx - n.q.cx) < Math.max(H * 14, n.q.w * 1.5))).sort((a, b) => b.length - a.length)[0];
  const side = (l: ReadLine) => ({ x0: l.q.cx - l.q.w / 2, x1: l.q.cx + l.q.w / 2, y0: l.q.cy - l.q.h / 2, y1: l.q.cy + l.q.h / 2 });
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  const add = (l: ReadLine) => {
    const s = side(l);
    box.x0 = Math.min(box.x0, s.x0);
    box.x1 = Math.max(box.x1, s.x1);
    box.y0 = Math.min(box.y0, s.y0);
    box.y1 = Math.max(box.y1, s.y1);
  };
  group.forEach(add);
  const names2 = { ...box };
  // Aynı yükseklikteki sayılar da tabloya girer
  for (const l of lines) if (/\d/.test(textOf(l)) && l.q.cy > names2.y0 - H * 3 && l.q.cy < names2.y1 + H * 3 && l.q.cx > names2.x0 && l.q.cx < names2.x1 + Math.max(H * 16, (names2.x1 - names2.x0) * 1.2)) add(l);
  // Sayılar okunamadıysa sağda yer bırakılır
  const right = Math.max(box.x1 + H * 2, names2.x1 + H * 7);
  const x = Math.max(0, Math.floor(box.x0 - H * 2));
  const y = Math.max(0, Math.floor(box.y0 - H * 5));
  return { x, y, width: Math.min(img.width, Math.ceil(right)) - x, height: Math.min(img.height, Math.ceil(box.y1 + H * 3)) - y };
}
