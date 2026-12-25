/**
 * Besin etiketi fotoğrafından metin okuma. Her şey cihazda çalışır: Tesseract (WASM) ve dil dosyaları
 * uygulamayla aynı adresten (`public/ocr/<sürüm>/`, bkz. scripts/copy-ocr.mjs) yalnız ilk taramada iner;
 * fotoğraf hiçbir yere gönderilmez.
 *
 * Tesseract'ın kendi sayfa çözümlemesi çizgili ve kıvrık tablolarda satırları kaçırıyor. Bu yüzden satırlar
 * burada bulunur, tablo çizgileri silinir ve her satır düzleştirilip temiz bir sayfaya dizilir; Tesseract
 * yalnız bu sayfayı okur. Sonra sayılar, sütun sütun, etiketlerin satırına eşlenir. Çıktıda sütunların yatay
 * yeri boşluklarla korunur (labelParser bunu kullanır).
 */

import { nutrientOf, parseLabel, type LabelResult } from './labelParser.ts';

export interface Gray {
  data: Uint8Array;
  width: number;
  height: number;
}

export interface Box {
  /** Bileşen numarası (labels içindeki değer) */
  id: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  area: number;
}

/** Yan yana harflerden oluşan parça; taban çizgisi y = a·x + b */
export interface Segment {
  x0: number;
  x1: number;
  boxes: Box[];
  a: number;
  b: number;
  /** Büyük harf / rakam yüksekliği */
  h: number;
}

export interface Row {
  segments: Segment[];
  h: number;
}

/** Tablo çizgisi parçası: kıvrık pakette satırların eğimini de gösterir */
export interface Rule {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** (x, y) noktasından başlayan satırın `to` konumundaki yüksekliği */
type Extend = (x: number, y: number, to: number, h: number) => number;

interface Placed {
  row: Row;
  top: number;
  scale: number;
  spans: { from: number; to: number; x: number }[];
}

export interface Page {
  image: Gray;
  rowHeight: number;
  rows: Placed[];
  extend: Extend;
  /** Aynı fotoğraftan yalnız verilen satırları çizer */
  redraw: (rows: Row[]) => Page;
}

/** Okunmuş parça, fotoğraf koordinatlarında */
export interface Item {
  text: string;
  x0: number;
  x1: number;
  /** Sol ve sağ uçta taban çizgisi */
  y0: number;
  y1: number;
  h: number;
  /** Fotoğraftaki parça; sayı hücresini yeniden okumak için */
  segment?: Segment;
}

const RULE = -1;

const median = (a: number[]): number => quantile(a, 0.5);
function quantile(a: number[], q: number): number {
  if (!a.length) return 0;
  const s = Float64Array.from(a).sort();
  return s[Math.min(s.length - 1, Math.floor(s.length * q))];
}

/** Sauvola eşiği: gölge ve renkli zemine göre yerel. 1 = yazı pikseli. */
export function binarize({ data, width: w, height: h }: Gray, k = 0.2): Uint8Array {
  const W = w + 1;
  const sum = new Uint32Array(W * (h + 1));
  const sq = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let s = 0;
    let q = 0;
    for (let x = 0; x < w; x++) {
      const v = data[y * w + x];
      s += v;
      q += v * v;
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + s;
      sq[(y + 1) * W + x + 1] = sq[y * W + x + 1] + q;
    }
  }
  const r = Math.max(10, Math.round(Math.max(w, h) / 60));
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const t = Math.max(0, y - r) * W;
    const b = Math.min(h, y + r + 1) * W;
    const rows = (b - t) / W;
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - r);
      const e = Math.min(w, x + r + 1);
      const n = (e - l) * rows;
      const mean = (sum[b + e] - sum[t + e] - sum[b + l] + sum[t + l]) / n;
      const sd = Math.sqrt(Math.max(0, (sq[b + e] - sq[t + e] - sq[b + l] + sq[t + l]) / n - mean * mean));
      // Karanlık fotoğrafta da çalışsın diye eşik ortalamaya değil yerel sapmaya bağlı
      out[y * w + x] = sd > 6 && data[y * w + x] < mean - Math.max(5, k * 2.2 * sd) ? 1 : 0;
    }
  }
  return out;
}

/** 8-komşuluklu bağlı bileşenler (satır parçaları + union-find). labels: piksel → bileşen sırası + 1 */
export function components(bin: Uint8Array, w: number, h: number): { boxes: Box[]; labels: Int32Array } {
  const labels = new Int32Array(w * h);
  const parent: number[] = [0];
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!bin[i]) continue;
      let l = x > 0 ? labels[i - 1] : 0;
      if (y > 0) {
        for (let d = -1; d <= 1; d++) {
          if (x + d < 0 || x + d >= w) continue;
          const u = labels[i - w + d];
          if (!u) continue;
          if (!l) l = u;
          else {
            const p = find(l);
            const q = find(u);
            if (p !== q) parent[Math.max(p, q)] = Math.min(p, q);
          }
        }
      }
      if (!l) {
        l = parent.length;
        parent.push(l);
      }
      labels[i] = l;
    }
  }
  const index = new Int32Array(parent.length);
  const boxes: Box[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!labels[i]) continue;
      const root = find(labels[i]);
      let n = index[root];
      if (!n) {
        n = index[root] = boxes.length + 1;
        boxes.push({ id: n, x0: x, y0: y, x1: x + 1, y1: y + 1, area: 0 });
      }
      labels[i] = n;
      const b = boxes[n - 1];
      if (x < b.x0) b.x0 = x;
      if (x >= b.x1) b.x1 = x + 1;
      b.y1 = y + 1;
      b.area++;
    }
  }
  return { boxes, labels };
}

/**
 * Tablo çizgilerini izleyip siler (yatay ve dikey). İnce ve uzun zincirler çizgi sayılır; çizgiye değen harf,
 * çizgi silinince ayrı bileşen olur. Silinen pikseller `erased` içinde işaretlenir. Yatay çizgilerin kısa
 * parçaları eğim bilgisi olarak döner.
 */
export function eraseRules(bin: Uint8Array, w: number, h: number, charH: number, boxes: Box[], labels: Int32Array, erased: Uint8Array): Rule[] {
  const thick = Math.max(4, Math.round(charH * 0.3));
  const minLen = charH * 3.5;
  const slack = Math.round(charH * 1.3);
  const rules: Rule[] = [];
  const big = new Uint8Array(boxes.length + 1);
  for (const b of boxes) if (Math.max(b.x1 - b.x0, b.y1 - b.y0) >= minLen) big[b.id] = 1;

  interface Chain {
    last: number;
    v: number;
    slope: number;
    u: number[];
    a: number[];
    b: number[];
  }
  for (const across of [true, false]) {
    const len = across ? w : h; // çizgi boyunca
    const dep = across ? h : w; // çizgiye dik
    const su = across ? 1 : w;
    const sv = across ? w : 1;
    const chains: Chain[] = [];
    const near = new Int32Array(dep).fill(-1); // o yükseklikten en son geçen zincir
    for (let u = 0; u < len; u++) {
      for (let v = 0, i = u * su; v < dep; v++, i += sv) {
        if (!bin[i] || !big[labels[i]]) continue;
        const a = v;
        while (v < dep && bin[i]) {
          v++;
          i += sv;
        }
        if (v - a > thick) continue;
        const mid = (a + v) / 2;
        let best = -1;
        let cost = Infinity;
        const m = Math.round(mid);
        for (let q = Math.max(0, m - 9); q <= Math.min(dep - 1, m + 9); q++) {
          const c = near[q];
          if (c < 0 || c === best) continue;
          const chain = chains[c];
          const gap = u - chain.last;
          if (gap <= 0 || gap > slack) continue;
          const d = Math.abs(mid - (chain.v + chain.slope * gap));
          if (d <= 1.6 + Math.min(thick * 0.6, gap * 0.12) && d + gap * 0.1 < cost) {
            cost = d + gap * 0.1;
            best = c;
          }
        }
        if (best < 0) {
          near[Math.min(dep - 1, m)] = chains.length;
          chains.push({ last: u, v: mid, slope: 0, u: [u], a: [a], b: [v] });
        } else {
          const c = chains[best];
          const far = Math.max(0, c.u.length - Math.round(charH));
          if (u - c.u[far] > charH * 0.6) c.slope = (mid - (c.a[far] + c.b[far]) / 2) / (u - c.u[far]);
          c.u.push(u);
          c.a.push(a);
          c.b.push(v);
          c.last = u;
          c.v = c.v * 0.5 + mid * 0.5;
          near[Math.min(dep - 1, m)] = best;
        }
      }
    }
    for (const c of chains) {
      const span = c.last - c.u[0];
      if (span < minLen || c.u.length < span * 0.55) continue;
      for (let k = 0; k < c.u.length; k++) {
        for (let v = Math.max(0, c.a[k] - 1); v < Math.min(dep, c.b[k] + 1); v++) {
          const i = v * sv + c.u[k] * su;
          bin[i] = 0;
          erased[i] = 1;
        }
      }
      if (!across) continue;
      const step = Math.max(4, Math.round((charH * 3 * c.u.length) / span));
      for (let k = 0; k + step < c.u.length; k += step) {
        rules.push({ x0: c.u[k], x1: c.u[k + step], y0: (c.a[k] + c.b[k]) / 2, y1: (c.a[k + step] + c.b[k + step]) / 2 });
      }
    }
  }
  return rules;
}

const charLike = (b: Box, w: number, h: number): boolean => {
  const bw = b.x1 - b.x0;
  const bh = b.y1 - b.y0;
  return bh >= 7 && bh <= Math.max(w, h) * 0.09 && bw <= bh * 7 && bw >= 2 && bh <= bw * 9 && b.area >= bw * bh * 0.12;
};

/**
 * Taban çizgisi: en çok harfin alt kenarının oturduğu doğru. Ortalama veya ortanca kullanılmaz; kısa adların
 * sonundaki "(g)" aşağı sarkar ve çizgiyi yana yatırır, ad ile değeri aynı satıra düşmezdi.
 */
function fitBaseline(boxes: Box[], h: number, prior: number): { a: number; b: number } {
  const pts = boxes.map((o) => ({ x: (o.x0 + o.x1) / 2, y: o.y1 }));
  const tol = Math.max(1, h * 0.07);
  const slopes = [prior];
  if (pts.length >= 5 && pts[pts.length - 1].x - pts[0].x > h * 3) {
    const pairs: number[] = [];
    const step = Math.max(1, Math.ceil(pts.length / 24));
    for (let i = 0; i < pts.length; i += step) {
      for (let j = i + 1; j < pts.length; j += step) if (pts[j].x - pts[i].x > h * 1.5) pairs.push((pts[j].y - pts[i].y) / (pts[j].x - pts[i].x));
    }
    pairs.sort((p, q) => p - q);
    // Eğimlerin tümü değil, sıralı dizinin orta bölümünden en çok 40 aday
    const lo = Math.floor(pairs.length * 0.1);
    const hi = Math.ceil(pairs.length * 0.9);
    for (let i = lo; i < hi; i += Math.max(1, Math.ceil((hi - lo) / 40))) if (Math.abs(pairs[i]) < 0.45) slopes.push(pairs[i]);
  }
  let best = { a: prior, b: median(pts.map((p) => p.y - prior * p.x)), score: -1 };
  for (const a of slopes) {
    const off = pts.map((p) => p.y - a * p.x).sort((p, q) => p - q);
    for (let i = 0, j = 0; i < off.length; i++) {
      while (j < off.length && off[j] - off[i] <= tol * 2) j++;
      const score = j - i - Math.min(1.5, Math.abs(a - prior) * 12);
      if (score > best.score + 1e-6) best = { a, b: off[(i + j - 1) >> 1], score };
    }
  }
  // Çoğunluk sarkan harflerdeyse ("Yağ (g)": ğ, parantezler, g) gerçek taban onların biraz üstündedir
  const above = pts.map((p) => best.a * p.x + best.b - p.y).filter((d) => d > h * 0.13 && d < h * 0.34);
  if (above.length >= Math.max(2, pts.length * 0.25)) best.b -= median(above);
  return { a: best.a, b: best.b };
}

/** Harfleri boşluksuz dizilere bağlar: sağındaki en yakın, benzer boyda, dikeyde örtüşen harf. */
function chainChars(boxes: Box[], width: number, height: number): Segment[] {
  const chars = boxes.filter((b) => charLike(b, width, height)).sort((p, q) => p.x0 - q.x0);
  const cell = 48;
  const grid = new Map<number, number[]>();
  const key = (x: number, y: number) => y * 4096 + x;
  chars.forEach((c, i) => {
    for (let y = Math.floor(c.y0 / cell); y <= Math.floor(c.y1 / cell); y++) {
      const k = key(Math.floor(c.x0 / cell), y);
      const list = grid.get(k);
      if (list) list.push(i);
      else grid.set(k, [i]);
    }
  });
  const next = new Int32Array(chars.length).fill(-1);
  const taken = new Uint8Array(chars.length);
  chars.forEach((c, i) => {
    const ch = c.y1 - c.y0;
    const reach = ch * 1.3;
    let best = -1;
    let cost = Infinity;
    for (let gx = Math.floor(c.x0 / cell); gx <= Math.floor((c.x1 + reach) / cell); gx++) {
      for (let gy = Math.floor(c.y0 / cell); gy <= Math.floor(c.y1 / cell); gy++) {
        for (const j of grid.get(key(gx, gy)) ?? []) {
          if (j === i) continue;
          const d = chars[j];
          const dh = d.y1 - d.y0;
          const gap = d.x0 - c.x1;
          if (d.x0 <= c.x0 || gap < -0.35 * Math.min(c.x1 - c.x0, d.x1 - d.x0) || gap > Math.min(reach, dh * 1.6)) continue;
          if (dh > ch * 2.4 || ch > dh * 2.4) continue;
          const overlap = Math.min(c.y1, d.y1) - Math.max(c.y0, d.y0);
          if (overlap < 0.5 * Math.min(ch, dh)) continue;
          const k = Math.max(0, gap) + Math.abs(c.y1 - d.y1) * 0.7;
          if (k < cost) {
            cost = k;
            best = j;
          }
        }
      }
    }
    if (best >= 0 && !taken[best]) {
      next[i] = best;
      taken[best] = 1;
    }
  });
  const segs: Segment[] = [];
  chars.forEach((_, i) => {
    if (taken[i]) return;
    const seg: Box[] = [];
    for (let j = i; j >= 0; j = next[j]) seg.push(chars[j]);
    const h = quantile(seg.map((o) => o.y1 - o.y0), 0.7);
    segs.push({ boxes: seg, x0: seg[0].x0, x1: Math.max(...seg.map((o) => o.x1)), h, ...fitBaseline(seg, h, 0) });
  });
  return segs;
}

/** Satırlara bağlama: boşluklar yerel eğim izlenerek aşılır. charH: sayfadaki tipik harf boyu */
export function findRows(segs: Segment[], charH: number, width: number, rules: Rule[]): { rows: Row[]; extend: Extend } {
  // Eğim alanı: uzun parçalar ve tablo çizgileri. Kısa parçaların (sayılar) eğimi kendinden ölçülemez.
  const isLong = (s: Segment) => s.boxes.length >= 6 && s.x1 - s.x0 > s.h * 4;
  const hints = [
    ...segs.filter(isLong).map((s) => ({ x: (s.x0 + s.x1) / 2, half: (s.x1 - s.x0) / 2, y: s.a * ((s.x0 + s.x1) / 2) + s.b, a: s.a })),
    ...rules.map((r) => ({ x: (r.x0 + r.x1) / 2, half: (r.x1 - r.x0) / 2, y: (r.y0 + r.y1) / 2, a: (r.y1 - r.y0) / (r.x1 - r.x0) })),
  ];
  const slopeAt = (x: number, y: number, h: number): number => {
    let sw = 0;
    let sv = 0;
    for (const s of hints) {
      const dy = (s.y - y) / (h * 2.5);
      if (dy > 8 || dy < -8) continue;
      const dx = Math.max(0, Math.abs(s.x - x) - s.half) / (h * 3);
      const wgt = s.half / (0.3 + dx * dx + dy * dy) ** 2;
      sw += wgt;
      sv += wgt * s.a;
    }
    return sw > 0 ? sv / sw : 0;
  };
  const extend: Extend = (x, y, to, h) => {
    const dir = Math.sign(to - x);
    while (Math.abs(to - x) > 0.5) {
      const d = dir * Math.min(h * 1.5, Math.abs(to - x));
      y += slopeAt(x + d / 2, y - h / 2, h) * d;
      x += d;
    }
    return y;
  };
  for (const s of segs) if (!isLong(s)) Object.assign(s, fitBaseline(s.boxes, s.h, slopeAt((s.x0 + s.x1) / 2, s.boxes[0].y1, s.h)));
  const rows: Row[] = [];
  for (const s of segs.filter((o) => o.h > charH * 0.45 && o.h < charH * 6).sort((p, q) => p.x0 - q.x0)) {
    let best: Row | null = null;
    let cost = Infinity;
    for (const r of rows) {
      const l = r.segments[r.segments.length - 1];
      const gap = s.x0 - l.x1;
      if (gap < -0.3 * s.h || gap > width * 0.6 || s.h > l.h * 1.9 || l.h > s.h * 1.9) continue;
      const lim = 0.5 * Math.min(s.h, l.h);
      const from = l.a * l.x1 + l.b;
      const at = s.a * s.x0 + s.b;
      if (Math.abs(from - at) > gap * 0.5 + lim) continue;
      const d = Math.abs(extend(l.x1, from, s.x0, l.h) - at);
      if (d < lim && d + gap * 0.02 < cost) {
        cost = d + gap * 0.02;
        best = r;
      }
    }
    if (best) best.segments.push(s);
    else rows.push({ segments: [s], h: s.h });
  }
  const top = (r: Row) => r.segments[0].a * r.segments[0].x0 + r.segments[0].b;
  for (const r of rows) r.h = quantile(r.segments.flatMap((s) => s.boxes.map((b) => b.y1 - b.y0)), 0.65);
  return { rows: rows.sort((p, q) => top(p) - top(q)), extend };
}

/** Satırın yazıya benzerliği: gerçek harflerin çoğu taban çizgisine oturur ve boyları birbirine yakındır. */
const rowScore = (r: Row): number => {
  let n = 0;
  let good = 0;
  for (const s of r.segments) {
    for (const b of s.boxes) {
      n++;
      const h = b.y1 - b.y0;
      if (Math.abs(b.y1 - s.a * ((b.x0 + b.x1) / 2) - s.b) < r.h * 0.14 && h > r.h * 0.6 && h < r.h * 1.3) good++;
    }
  }
  return n * (good / n) ** 3;
};

const invert = (g: Gray): Gray => ({ ...g, data: g.data.map((v) => 255 - v) });
const rowBox = (r: Row) => {
  const first = r.segments[0];
  const last = r.segments[r.segments.length - 1];
  const y0 = Math.min(first.a * first.x0 + first.b, last.a * last.x1 + last.b) - r.h;
  const y1 = Math.max(first.a * first.x0 + first.b, last.a * last.x1 + last.b);
  return { x0: first.x0, x1: last.x1, y0, y1 };
};

/**
 * Satır gerçekten bu kutupta mı? Yazının hemen üstü ve altı zemin rengindeyse evet. Harf araları ve harf içi
 * boşluklar ters kutupta "yazı" gibi görünür ama çevreleri de aynı renktedir; onlar burada elenir.
 */
function isText({ data, width: w, height: h }: Gray, labels: Int32Array, r: Row): boolean {
  const ink: number[] = [];
  const paper: number[] = [];
  const around: number[] = [];
  for (const s of r.segments) {
    for (const b of s.boxes) {
      const sx = Math.max(1, (b.x1 - b.x0) >> 3);
      const sy = Math.max(1, (b.y1 - b.y0) >> 3);
      for (let y = b.y0; y < b.y1; y += sy) for (let x = b.x0; x < b.x1; x += sx) (labels[y * w + x] === b.id ? ink : paper).push(data[y * w + x]);
    }
    for (let x = s.x0; x < s.x1; x += 3) {
      const base = s.a * x + s.b;
      for (const y of [base + r.h * 0.32, base + r.h * 0.42, base - r.h * 1.3, base - r.h * 1.42]) {
        const iy = Math.round(y);
        if (iy >= 0 && iy < h) around.push(data[iy * w + x]);
      }
    }
  }
  if (!paper.length || !around.length) return false;
  const i = median(ink);
  const p = median(paper);
  const o = median(around);
  return p - i > 9 && Math.abs(o - p) < Math.abs(o - i) && ink.length < paper.length * 2.2;
}

const LINE_H = 32;
const MARGIN = 24;
const ROW_GAP = 6;
/**
 * Yan yana parçalar arasındaki ek boşluk (satır yüksekliği katı; kırpma payıyla gerçek boşluk +0,6 olur).
 * Gerçek etiketlerde dar boşluk sütunları karıştırdı (92 ana alanda doğru: 0,6 ile 21, 1,2 ile 29). Yalnız
 * sayıların dizildiği ikinci okumada ek boşluk yoktur: altışar dizilen 300 uydurma sayının 20 px aralıkla 299'u,
 * 70 px ile 252'si doğru okundu (on ikişer ve 20 px: 300).
 */
const PIECE_GAP = 1.2;

/** Küçültürken alan ortalaması (virgül kaybolmasın), büyütürken Catmull-Rom */
function sample({ data, width: w, height: h }: Gray, x: number, y: number, scale: number): number {
  if (scale < 0.95) {
    const r = 0.5 / scale;
    let s = 0;
    let n = 0;
    for (let v = Math.max(0, Math.round(y - r)); v <= Math.min(h - 1, Math.round(y + r)); v++) {
      const wy = Math.min(1, y + r + 0.5 - v, v - (y - r) + 0.5);
      if (wy <= 0) continue;
      for (let u = Math.max(0, Math.round(x - r)); u <= Math.min(w - 1, Math.round(x + r)); u++) {
        const wx = Math.min(1, x + r + 0.5 - u, u - (x - r) + 0.5);
        if (wx <= 0) continue;
        s += data[v * w + u] * wx * wy;
        n += wx * wy;
      }
    }
    return n ? s / n : 255;
  }
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  let out = 0;
  for (let j = -1; j <= 2; j++) {
    const row = Math.max(0, Math.min(h - 1, iy + j)) * w;
    let line = 0;
    for (let i = -1; i <= 2; i++) line += data[row + Math.max(0, Math.min(w - 1, ix + i))] * cubic(i - fx);
    out += line * cubic(j - fy);
  }
  return out;
}

const cubic = (t: number): number => {
  const a = Math.abs(t);
  return a < 1 ? 1.5 * a ** 3 - 2.5 * a * a + 1 : a < 2 ? -0.5 * a ** 3 + 2.5 * a * a - 4 * a + 2 : 0;
};

/** Satırları düz, çizgisiz, tek boy yazılı bir sayfaya dizer. */
export function flatten(gray: Gray, labels: Int32Array, boxes: Box[], rows: Row[], extend: Extend, lineH = LINE_H, gap = PIECE_GAP): Page {
  const { data, width: w, height: h } = gray;
  const padTop = Math.round(lineH * 0.55);
  const padBottom = Math.round(lineH * 0.45);
  const rowH = padTop + lineH + padBottom;
  const placed: Page['rows'] = [];
  let pageW = 200;
  rows.forEach((row, i) => {
    const scale = lineH / row.h;
    const spans: { from: number; to: number; x: number }[] = [];
    let x = MARGIN;
    row.segments.forEach((s, j) => {
      const from = s.x0 - row.h * 0.25;
      const to = s.x1 + row.h * 0.35;
      if (j) x += lineH * gap;
      spans.push({ from, to, x: Math.round(x) });
      x += (to - from) * scale;
    });
    pageW = Math.max(pageW, Math.ceil(x) + MARGIN);
    placed.push({ row, top: MARGIN + i * (rowH + ROW_GAP), scale, spans });
  });
  const pageH = MARGIN * 2 + rows.length * (rowH + ROW_GAP);
  const owned = new Uint8Array(boxes.length + 1);
  for (const r of rows) for (const s of r.segments) for (const b of s.boxes) owned[b.id] = 1;
  const out = new Uint8Array(pageW * pageH).fill(255);
  for (const { row, top, scale, spans } of placed) {
    const own = new Set(row.segments.flatMap((g) => g.boxes.map((b) => b.id)));
    // Yazı ve zemin düzeyi harf harf ölçülür: gölge veya parlama satırın bir ucunu silmesin
    const levels = row.segments.flatMap((s) =>
      s.boxes.map((b) => {
        const ink: number[] = [];
        const paper: number[] = [];
        const stepX = Math.max(1, (b.x1 - b.x0) >> 3);
        const stepY = Math.max(1, (b.y1 - b.y0) >> 3);
        for (let y = b.y0; y < b.y1; y += stepY) {
          for (let x = Math.max(0, b.x0 - 3); x < Math.min(w, b.x1 + 3); x += stepX) {
            const lab = labels[y * w + x];
            if (lab === b.id) ink.push(data[y * w + x]);
            else if (lab !== RULE) paper.push(data[y * w + x]);
          }
        }
        return { x: (b.x0 + b.x1) / 2, lo: quantile(ink, 0.3), hi: quantile(paper, 0.45) };
      }),
    );
    const levelAt = (x: number) => {
      let sw = 0;
      let lo = 0;
      let hi = 0;
      for (const l of levels) {
        const k = 1 / (0.3 + ((l.x - x) / (row.h * 1.5)) ** 4);
        sw += k;
        lo += k * l.lo;
        hi += k * l.hi;
      }
      return { lo: lo / sw, gain: 255 / Math.max(12, (hi - lo) / sw) };
    };
    row.segments.forEach((s, j) => {
      const { from, to, x: px } = spans[j];
      const cols = Math.round((to - from) * scale);
      for (let cx = 0; cx < cols; cx++) {
        const sx = from + cx / scale;
        const base = s.a * sx + s.b;
        const { lo, gain } = levelAt(sx);
        for (let cy = 0; cy < rowH; cy++) {
          const sy = base + (cy - padTop - lineH) / scale;
          const ix = Math.floor(sx);
          const iy = Math.floor(sy);
          if (ix < 0 || iy < 0 || ix >= w - 1 || iy >= h - 1) continue;
          const i = iy * w + ix;
          // Tablo çizgisi ve komşu satırın harfi zemin sayılır; satırın kendi harfleri ile sahipsiz küçük şekiller kalır
          let hide = false;
          for (const k of [i, i + 1, i + w, i + w + 1]) {
            const lab = labels[k];
            if (lab === RULE || (lab > 0 && !own.has(lab) && (owned[lab] || !fitsRow(boxes[lab - 1], row.h, base)))) hide = true;
          }
          if (hide) continue;
          const v = sample(gray, sx, sy, scale);
          out[(top + cy) * pageW + px + cx] = Math.max(0, Math.min(255, (v - lo) * gain));
        }
      }
    });
  }
  return { image: { data: out, width: pageW, height: pageH }, rowHeight: rowH, rows: placed, extend, redraw: (some) => flatten(gray, labels, boxes, some, extend, lineH, 0) };
}

/** Virgül, nokta, i noktası, ğ/ş işareti veya zincire girmemiş harf: satır bandının içinde kalıyor mu? */
function fitsRow(b: Box, h: number, base: number): boolean {
  const bh = b.y1 - b.y0;
  const inside = Math.min(b.y1, base + h * 0.45) - Math.max(b.y0, base - h * 1.5);
  return bh < h * 2 && b.x1 - b.x0 < h * 4 && inside > bh * 0.75;
}

/** Koyu ve açık yazı ayrı ayrı aranır; aynı yerde ikisi de çıkarsa yazıya daha çok benzeyen kalır. */
export function buildPages(gray: Gray, lineH = LINE_H): Page[] {
  const { width: w, height: h } = gray;
  const sides = [gray, invert(gray)].map((g) => {
    const bin = binarize(g);
    let { boxes, labels } = components(bin, w, h);
    const charH = median(chainChars(boxes, w, h).filter((c) => c.boxes.length >= 5 && rowScore({ segments: [c], h: c.h }) >= 3).map((c) => c.h)) || Math.max(w, h) / 70;
    const erased = new Uint8Array(w * h);
    const rules = eraseRules(bin, w, h, charH, boxes, labels, erased);
    ({ boxes, labels } = components(bin, w, h));
    for (let i = 0; i < erased.length; i++) if (erased[i]) labels[i] = RULE;
    const { rows, extend } = findRows(chainChars(boxes, w, h), charH, w, rules);
    return { g, boxes, labels, extend, rows: rows.filter((r) => rowScore(r) >= 0.8 && isText(g, labels, r)) };
  });
  const beats = (a: Row, others: Row[]) => {
    const p = rowBox(a);
    const n = rowScore(a);
    return !others.some((o) => {
      const q = rowBox(o);
      const ox = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0);
      const oy = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
      return ox > 0.3 * Math.min(p.x1 - p.x0, q.x1 - q.x0) && oy > 0.4 * Math.min(p.y1 - p.y0, q.y1 - q.y0) && rowScore(o) > n;
    });
  };
  return sides
    .map((s, i) => ({ ...s, rows: s.rows.filter((r) => beats(r, sides[1 - i].rows)) }))
    .filter((s) => s.rows.length > 0)
    .map((s) => flatten(s.g, s.labels, s.boxes, s.rows, s.extend, lineH));
}

/* ---------- Okunan parçaları tabloya dizme ---------- */

export interface Word {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Sayfadaki sözcükleri fotoğraftaki yerlerine geri taşır. */
export function locate(page: Page, words: Word[]): Item[] {
  const step = page.rowHeight + ROW_GAP;
  const out: Item[] = [];
  const bySpan = new Map<string, Word[]>();
  for (const w of words) {
    const r = Math.floor(((w.y0 + w.y1) / 2 - MARGIN) / step);
    const placed = page.rows[r];
    if (!placed) continue;
    let j = 0;
    placed.spans.forEach((s, k) => {
      if ((w.x0 + w.x1) / 2 >= s.x - 6) j = k;
    });
    const k = `${r}:${j}`;
    bySpan.set(k, [...(bySpan.get(k) ?? []), w]);
  }
  for (const [k, list] of bySpan) {
    const [r, j] = k.split(':').map(Number);
    const { row, scale, spans } = page.rows[r];
    const seg = row.segments[j];
    const at = (x: number) => spans[j].from + (x - spans[j].x) / scale;
    list.sort((a, b) => a.x0 - b.x0);
    const x0 = at(list[0].x0);
    const x1 = at(list[list.length - 1].x1);
    out.push({ text: list.map((w) => w.text).join(' '), x0, x1, y0: seg.a * x0 + seg.b, y1: seg.a * x1 + seg.b, h: row.h, segment: seg });
  }
  return out;
}

const isNumeric = (t: string): boolean => {
  const rest = t.toLowerCase().replace(/k[ck]?a?[ck]?a[li1]?(?![a-z])|kj|mcg|mg|gr|ml|[gµ%\s\d.,<>~()*/|'’"-]/g, '');
  return (/\d/.test(t) || /^[oO]\s?g?$/.test(t.trim())) && rest.length <= 1 && !/^\(.*\)$/.test(t.trim());
};

/**
 * Sayı sütunlarını etiket satırlarına eşler. Kıvrık pakette bir sütun bütünüyle yukarı veya aşağı kayar;
 * bu yüzden her sütun için tek bir kayma + eğim aranır, sayılar tek tek en yakın satıra atılmaz.
 */
export function arrange(items: Item[], extend: Extend): string {
  if (!items.length) return '';
  const H = median(items.map((i) => i.h));
  const anchors = items.filter((i) => !isNumeric(i.text) && nutrientOf(i.text)).sort((a, b) => a.y0 - b.y0);
  const placed = new Map<Item, Item>(); // sayı → etiketi
  const used = new Set<Item>(anchors);
  if (anchors.length >= 3) {
    const left = Math.min(...anchors.map((a) => a.x0));
    const top = Math.min(...anchors.map((a) => a.y0)) - H * 3;
    const bottom = Math.max(...anchors.map((a) => a.y1)) + H * 3;
    const nums = items.filter((i) => isNumeric(i.text) && i.x0 > left && i.y0 > top && i.y0 < bottom && !/^\s*1[0oO]{2}\s*(g|gr|ml)/i.test(i.text));
    // Sütunlar: yatayda örtüşen sayılar
    const columns: Item[][] = [];
    for (const n of [...nums].sort((a, b) => a.x0 - b.x0)) {
      const hit = columns.find((c) => c.some((o) => Math.min(o.x1, n.x1) - Math.max(o.x0, n.x0) > 0.4 * Math.min(o.x1 - o.x0, n.x1 - n.x0)));
      if (hit) hit.push(n);
      else columns.push([n]);
    }
    // Adı okunamayan satır da yer tutar; yoksa bütün sütun bir satır kayıp yanlış ada bağlanabilir
    const right = quantile(anchors.map((a) => a.x0), 0.9) + H * 4;
    const ghosts = items.filter((i) => !used.has(i) && !isNumeric(i.text) && i.x0 >= left - H * 3 && i.x0 <= right && i.y0 > top + H * 3 && i.y0 < bottom - H * 3 && !anchors.some((a) => Math.abs(extend(a.x0, a.y0, i.x0, a.h) - i.y0) < H * 0.6));
    for (const col of columns) {
      const x = median(col.map((n) => (n.x0 + n.x1) / 2));
      const targets = [...anchors, ...ghosts].filter((a) => a.x0 < x).map((a) => ({ a, y: extend(a.x1, a.y1, x, a.h) })).sort((p, q) => p.y - q.y);
      if (!targets.length) continue;
      const gaps = targets.slice(1).map((t, i) => t.y - targets[i].y).filter((d) => d > H * 0.7);
      const pitch = gaps.length ? quantile(gaps, 0.4) : H * 1.6;
      const mid = median(targets.map((t) => t.y));
      const ys = col.map((n) => ({ n, y: (n.y0 + n.y1) / 2 }));
      let best = { score: -1, shift: 0, tilt: 0 };
      const reach = col.length >= 3 ? 1.1 : 0.3;
      for (let shift = -reach; shift <= reach + 1e-6; shift += 0.05) {
        for (const tilt of col.length >= 4 ? [-0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12] : [0]) {
          const taken = new Set<number>();
          let score = 0;
          for (const { y } of ys) {
            const yy = y - shift * pitch - tilt * (y - mid);
            let k = 0;
            targets.forEach((t, i) => {
              if (Math.abs(t.y - yy) < Math.abs(targets[k].y - yy)) k = i;
            });
            const d = Math.abs(targets[k].y - yy) / (pitch * 0.5);
            if (d < 1 && !taken.has(k)) {
              taken.add(k);
              score += 1 - d * d;
            }
          }
          score -= Math.abs(shift) * 0.25 * Math.min(ys.length, 6) + Math.abs(tilt) * 4;
          if (score > best.score) best = { score, shift, tilt };
        }
      }
      const owner = new Map<Item, { n: Item; d: number }>();
      for (const { n, y } of ys) {
        const yy = y - best.shift * pitch - best.tilt * (y - mid);
        const t = targets.reduce((p, q) => (Math.abs(q.y - yy) < Math.abs(p.y - yy) ? q : p));
        const d = Math.abs(t.y - yy);
        if (d < pitch * 0.42 && d < (owner.get(t.a)?.d ?? Infinity)) owner.set(t.a, { n, d });
      }
      for (const [a, { n }] of owner) {
        if (!anchors.includes(a)) continue;
        placed.set(n, a);
        used.add(n);
      }
    }
  }
  // Kalanlar: yan yana parçalar tek satır
  const lines: { y: number; items: Item[] }[] = anchors.map((a) => ({ y: a.y0, items: [a, ...items.filter((n) => placed.get(n) === a)] }));
  const rest = items.filter((i) => !used.has(i)).sort((a, b) => a.x0 - b.x0);
  const loose: { y: number; items: Item[] }[] = [];
  for (const i of rest) {
    const line = loose.find((l) => {
      const p = l.items[l.items.length - 1];
      return p.x1 < i.x0 + H * 0.3 && Math.abs(extend(p.x1, p.y1, i.x0, p.h) - i.y0) < H * 0.5;
    });
    if (line) line.items.push(i);
    else loose.push({ y: i.y0, items: [i] });
  }
  const cw = H * 0.55;
  const minX = Math.min(...items.map((i) => i.x0));
  return [...lines, ...loose]
    .sort((a, b) => a.y - b.y)
    .map((l) => {
      let s = '';
      for (const i of l.items.sort((a, b) => a.x0 - b.x0)) {
        // Sütun ortası korunur: başlıkla sayılar aynı hizada kalsın
        const at = Math.round(((i.x0 + i.x1) / 2 - minX) / cw - i.text.length / 2);
        s += ' '.repeat(Math.max(s ? 3 : 0, at - s.length)) + i.text;
      }
      return s;
    })
    .join('\n');
}

/** Tesseract'ın kendi satırlarından parçalar (düzleştirme kullanılmayan ikinci okuma için) */
function lineItems(lines: Word[][]): Item[] {
  const out: Item[] = [];
  for (const line of lines) {
    let cur: Word[] = [];
    const flush = () => {
      if (!cur.length) return;
      const last = cur[cur.length - 1];
      const h = median(cur.map((w) => w.y1 - w.y0));
      out.push({ text: cur.map((w) => w.text).join(' '), x0: cur[0].x0, x1: last.x1, y0: cur[0].y1, y1: last.y1, h });
      cur = [];
    };
    for (const w of [...line].sort((a, b) => a.x0 - b.x0)) {
      const prev = cur[cur.length - 1];
      if (prev && w.x0 - prev.x1 > (w.y1 - w.y0) * 1.2) flush();
      cur.push(w);
    }
    flush();
  }
  return out;
}

/**
 * Tek başına duran kısa hücre: sayı veya bozuk okunmuş sayı ("7,4" → "7 A", "TA"). Enerji hücresi (kJ/kcal)
 * dışarıda kalır; onu zaten kJ/kcal oranı sınar.
 */
const isValueCell = (t: string): boolean => !/k\s?[cj]/i.test(t) && !/^\W*1[0oO]{2}\s?(?:g|gr|ml|9)?\W*$/i.test(t) && (isNumeric(t) || t.replace(/\s/g, '').length <= 5);

/* ---------- Tesseract ---------- */

/** Fotoğrafın işlenen uzun kenarı (piksel) */
const MAX_EDGE = 2000;

type TesseractWorker = import('tesseract.js').Worker;
interface Session {
  worker: Promise<TesseractWorker>;
  fail: (e: Error) => void;
  /** İptal veya worker hatasında reddedilir */
  broken: Promise<never>;
}

let session: Session | null = null;
let report: ((ratio: number) => void) | null = null;

/** Tarama iptal edildi; arayüz bunu hata olarak göstermemeli */
export class OcrCancelled extends Error {
  constructor() {
    super('ocr-cancelled');
    this.name = 'OcrCancelled';
  }
}

/** SIMD deneme modülü: iOS 16.4 öncesi Safari'de yok */
const hasSimd = () =>
  WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));

function open(): Session {
  if (session) return session;
  let fail: (e: Error) => void = () => {};
  const broken = new Promise<never>((_, reject) => {
    fail = reject;
  });
  broken.catch(() => {});
  const worker = (async () => {
    const [{ createWorker }, { version }] = await Promise.all([import('tesseract.js'), import('tesseract.js/package.json')]);
    const dir = new URL(`${import.meta.env.BASE_URL}ocr/${version}`, location.href).href;
    const w = await createWorker('tur', 1, {
      workerPath: `${dir}/worker.min.js`,
      // WASM, worker dosyasının yanından yüklenir; blob worker'da bu yol bulunamaz
      workerBlobURL: false,
      corePath: `${dir}/tesseract-core-${hasSimd() ? 'simd-' : ''}lstm.js`,
      langPath: dir,
      // Önbelleği service worker tutar; ayrıca IndexedDB'ye kopyalanmasın
      cacheMethod: 'none',
      logger: (m) => {
        if (m.status === 'recognizing text') report?.(m.progress);
      },
      errorHandler: (e) => fail(new Error(String(e))),
    });
    await w.setParameters({ tessedit_pageseg_mode: '6' as never, user_defined_dpi: '300' });
    return w;
  })();
  const mine: Session = { worker, fail, broken };
  worker.catch(() => {
    if (session === mine) session = null;
  });
  session = mine;
  return mine;
}

/** Süren taramayı keser (bekleyen çağrı OcrCancelled ile reddedilir) ve belleği boşaltır. */
export function cancelRecognition(): void {
  const s = session;
  session = null;
  report = null;
  if (!s) return;
  s.fail(new OcrCancelled());
  void s.worker.then((w) => w.terminate()).catch(() => {});
}

async function toCanvas(image: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(image);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('ocr-canvas');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function grayOf(canvas: HTMLCanvasElement): Gray {
  const { width, height } = canvas;
  const rgba = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
  const data = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return { data, width, height };
}

function canvasOf({ data, width, height }: Gray): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ocr-canvas');
  const out = ctx.createImageData(width, height);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) {
    out.data[j] = out.data[j + 1] = out.data[j + 2] = data[i];
    out.data[j + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

/**
 * Değer hücrelerini yan yana dizip yeniden okur; okunan hücreler yenisiyle değişmiş parça listesi döner.
 * Tek başına "7,4" Tesseract'a sözcük gibi görünüp "TA" oluyor; komşu sayılar bağlam veriyor. Rakam alfabesi
 * (whitelist) kullanılmaz: boşluk ve virgülleri düşürüyor.
 */
async function readValues(pages: Page[], items: Item[], read: (c: HTMLCanvasElement) => Promise<Word[][]>): Promise<Item[] | null> {
  const fresh = new Map<Segment, Item>();
  for (const page of pages) {
    const mine = new Set(page.rows.flatMap((r) => r.row.segments));
    const cells = items.filter((i) => i.segment && mine.has(i.segment) && isValueCell(i.text));
    if (!cells.length) continue;
    // Satırlar eşit uzunlukta (en çok 12 hücre) ve kesin sayıyla başlar; kısa satırda bağlam kalmıyor
    const sure = (i: Item) => (/\d.*\d/.test(i.text) && isNumeric(i.text) ? 0 : 1);
    const groups: Item[][] = [];
    for (const c of [...cells].sort((p, q) => p.h - q.h)) {
      const last = groups[groups.length - 1];
      if (last && c.h < last[0].h * 1.25) last.push(c);
      else groups.push([c]);
    }
    const lines: Row[] = groups.flatMap((g) => {
      const n = Math.ceil(g.length / 12);
      const sorted = [...g].sort((p, q) => sure(p) - sure(q) || p.y0 - q.y0);
      return Array.from({ length: n }, (_, k) => ({ segments: sorted.filter((_c, i) => i % n === k).map((c) => c.segment!), h: median(g.map((c) => c.h)) }));
    });
    const sheet = page.redraw(lines);
    for (const item of locate(sheet, (await read(canvasOf(sheet.image))).flat())) if (item.segment) fresh.set(item.segment, item);
  }
  if (!fresh.size) return null;
  return items.map((i) => (i.segment && isValueCell(i.text) && fresh.get(i.segment)) || i);
}

/**
 * Fotoğraftaki etiketi metne çevirir. İlk okuma düzleştirilmiş sayfadan yapılır; sonucu enerji dengesiyle
 * doğrulanamazsa fotoğraf bir de olduğu gibi okunur. Okumalar '\f' ile ayrılarak döner; parseLabel karşılaştırır.
 * Hata: OcrCancelled (iptal), diğerleri (açılamayan görsel, indirilemeyen dosya) sıradan Error.
 */
export async function recognizeLabel(image: Blob, onProgress?: (ratio: number) => void): Promise<string> {
  const { worker, broken } = open();
  const guard = <T>(p: Promise<T>): Promise<T> => Promise.race([p, broken]);
  const progress = (from: number, to: number) => {
    report = (r) => onProgress?.(from + (to - from) * Math.max(0, Math.min(1, r)));
    report(0);
  };
  progress(0, 0.1);
  const [w, canvas] = await guard(Promise.all([worker, toCanvas(image)]));
  const read = async (source: HTMLCanvasElement): Promise<Word[][]> => {
    const { data } = await guard(w.recognize(source, {}, { text: false, blocks: true }));
    return (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l) => l.words.map((o) => ({ text: o.text, ...o.bbox })))));
  };
  try {
    const pages = buildPages(grayOf(canvas));
    const items: Item[] = [];
    for (const [i, page] of pages.entries()) {
      progress(0.1 + (0.45 * i) / pages.length, 0.1 + (0.45 * (i + 1)) / pages.length);
      items.push(...locate(page, (await read(canvasOf(page.image))).flat()));
    }
    const main = pages.reduce<Page | null>((a, b) => (a && a.rows.length >= b.rows.length ? a : b), null);
    const texts: string[] = [];
    if (main) {
      texts.push(arrange(items, main.extend));
      // Değerler bir de birbirinin yanında okunur.
      // İki okuma ayrı metin olarak döner, uyuşmayan alanı parseLabel işaretler.
      progress(0.55, 0.65);
      const digits = await readValues(pages, items, read);
      if (digits) texts.push(arrange(digits, main.extend));
      if (parseLabel(texts.join('\f')).verified) return texts.join('\f');
    }
    progress(0.65, 1);
    texts.push(arrange(lineItems(await read(canvas)), (_x, y) => y));
    return texts.join('\f');
  } finally {
    report = null;
    onProgress?.(1);
  }
}

/** Uygulamanın çağırdığı tek işlev: fotoğraf → 100 g değerleri. `signal` iptal edilirse OcrCancelled ile reddedilir. */
export async function scanLabel(image: Blob, options: { onProgress?: (ratio: number) => void; signal?: AbortSignal } = {}): Promise<LabelResult> {
  const { onProgress, signal } = options;
  if (signal?.aborted) throw new OcrCancelled();
  signal?.addEventListener('abort', cancelRecognition, { once: true });
  try {
    return parseLabel(await recognizeLabel(image, onProgress));
  } finally {
    signal?.removeEventListener('abort', cancelRecognition);
  }
}
