/**
 * Okunan yazı parçalarını besin tablosuna dizer: her sayı kendi adının satırına yazılır, sütunların yatay yeri
 * boşluklarla korunur (labelParser bunu kullanır). Kıvrık veya eğik pakette sayı sütunu adlara göre kayar; bu yüzden
 * sayılar en yakın satıra tek tek atılmaz, sütunun tamamı sırası bozulmadan eşlenir.
 */
import { nutrientOf } from './labelParser.ts';
import type { LineWord, Quad } from './ppocr.ts';

export interface ReadLine {
  q: Quad;
  words: LineWord[];
}

/** Okunmuş parça; y0 ve y1 sol ve sağ uçta satırın orta yüksekliği */
export interface Item {
  text: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  h: number;
}

/** Güveni bunun altındaki sayı okunmamış sayılır */
const MIN_CONF = 0.5;

const quantile = (a: number[], q: number): number => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0;
};

/** Yalnız sayı ve birimden oluşan parça mı? */
export const isNumeric = (t: string): boolean => {
  const rest = t.toLowerCase().replace(/k[ck]?a?[ck]?a[li1]?(?![a-z])|kj|k(?=\s*\/)|mcg|mg|gr|ml|[gµμ%\s\d.,<>~()*/|'’"-]/g, '');
  return (/\d/.test(t) || /^[oO]\s?g?$/.test(t.trim())) && rest.length <= 1 && !/^\(.*\)$/.test(t.trim());
};

/** "15,.1" → "15,1" (aynı virgül iki kez yazılmış), "TotalFat" → "Total Fat" (boşluk düşmüş) */
const tidy = (t: string) => t.replace(/(?<=\d)[.,]{2,}(?=\d)/g, ',').replace(/(?<=[a-zçğıöşü]{3})(?=[A-ZÇĞİÖŞÜ][a-zçğıöşü])/g, ' ');

/** Kutunun yazısı; sütun arası kadar geniş boşlukta bölünür */
function itemsOf({ q, words }: ReadLine): Item[] {
  const c = Math.cos(q.angle);
  const s = Math.sin(q.angle);
  // Kutuda bulma modelinin genişletme payı var: harf boyu yüksekliğin yaklaşık yarısı
  const h = q.h * 0.5;
  const at = (f: number) => ({ x: q.cx + (f - 0.5) * q.w * c, y: q.cy + (f - 0.5) * q.w * s });
  const out: Item[] = [];
  let cur: LineWord[] = [];
  const flush = () => {
    if (cur.length) {
      const a = at(cur[0].from);
      const b = at(cur[cur.length - 1].to);
      out.push({ text: tidy(cur.map((w) => w.text).join(' ')), x0: a.x, x1: b.x, y0: a.y, y1: b.y, h });
    }
    cur = [];
  };
  for (const w of words) {
    if (w.conf < MIN_CONF && /\d/.test(w.text)) {
      flush();
      continue;
    }
    const prev = cur[cur.length - 1];
    if (prev && (w.from - prev.to) * q.w > h * 2) flush();
    cur.push(w);
  }
  flush();
  return out;
}

/** (x, y) noktasındaki satır `to` konumunda hangi yükseklikte? */
type Extend = (x: number, y: number, to: number, h: number) => number;

/** Satırların yerel eğimi: yakındaki uzun yazıların ağırlıklı ortalaması */
function slopeField(lines: ReadLine[]): Extend {
  const hints = lines.filter(({ q }) => q.w > q.h * 2.5).map(({ q }) => ({ x: q.cx, y: q.cy, half: (q.w / 2) * Math.cos(q.angle), a: Math.tan(q.angle) }));
  const slopeAt = (x: number, y: number, h: number) => {
    let sw = 0;
    let sv = 0;
    for (const s of hints) {
      const dy = (s.y - y) / (h * 2.5);
      if (Math.abs(dy) > 8) continue;
      const dx = Math.max(0, Math.abs(s.x - x) - s.half) / (h * 3);
      const w = s.half / (0.3 + dx * dx + dy * dy) ** 2;
      sw += w;
      sv += w * s.a;
    }
    return sw > 0 ? sv / sw : 0;
  };
  return (x, y, to, h) => {
    const dir = Math.sign(to - x);
    while (Math.abs(to - x) > 0.5) {
      const d = dir * Math.min(h * 1.5, Math.abs(to - x));
      y += slopeAt(x + d / 2, y, h) * d;
      x += d;
    }
    return y;
  };
}

/**
 * Bir sayı sütununu satırlara eşler. Sıra korunur, kayma komşudan komşuya yavaş değişebilir.
 * Dönen dizi: sayı → satır numarası (−1: eşlenmedi).
 */
export function matchColumn(values: number[], rows: number[], pitch: number): number[] {
  const n = values.length;
  const m = rows.length;
  const best: { cost: number; from: [number, number] | null }[][] = values.map(() => []);
  let end: { cost: number; at: [number, number] | null } = { cost: Infinity, at: null };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < m; i++) {
      const off = (values[j] - rows[i]) / pitch;
      if (Math.abs(off) > (n >= 3 ? 1.4 : 0.45)) {
        best[j][i] = { cost: Infinity, from: null };
        continue;
      }
      let cell = { cost: j * 1.0 + Math.abs(off) * 0.9, from: null as [number, number] | null };
      for (let jj = Math.max(0, j - 4); jj < j; jj++) {
        for (let ii = Math.max(0, i - 8); ii < i; ii++) {
          const prev = best[jj][ii];
          if (!Number.isFinite(prev.cost)) continue;
          const drift = Math.abs(off - (values[jj] - rows[ii]) / pitch);
          if (drift > 0.75) continue;
          const cost = prev.cost + drift * 2.2 + (j - jj - 1) * 1.0 + (i - ii - 1) * 0.08;
          if (cost < cell.cost) cell = { cost, from: [jj, ii] };
        }
      }
      best[j][i] = { cost: cell.cost - 1, from: cell.from };
      const total = best[j][i].cost + (n - 1 - j);
      if (total < end.cost) end = { cost: total, at: [j, i] };
    }
  }
  const out = values.map(() => -1);
  for (let at = end.at; at; at = best[at[0]][at[1]].from) out[at[0]] = at[1];
  return out;
}

/** Okunan satırlar → sütunları korunmuş metin */
export function layoutText(all: ReadLine[]): string {
  const lines = all.filter((l) => l.words.length && l.q.w > l.q.h * 0.4);
  if (!lines.length) return '';
  // Fotoğrafın genel eğimi düzeltilir; sütunlar dikey olsun
  const long = lines.filter(({ q }) => q.w > q.h * 2.5);
  const tilt = quantile((long.length ? long : lines).flatMap(({ q }) => Array.from({ length: Math.min(12, Math.ceil(q.w / q.h)) }, () => q.angle)), 0.5);
  const cs = Math.cos(-tilt);
  const sn = Math.sin(-tilt);
  const flat = lines.map((l) => ({ ...l, q: { ...l.q, cx: l.q.cx * cs - l.q.cy * sn, cy: l.q.cx * sn + l.q.cy * cs, angle: l.q.angle - tilt } }));
  const extend = slopeField(flat);
  const items = flat.flatMap(itemsOf);
  const H = quantile(items.map((i) => i.h), 0.5);

  // Birim sütunu: "(g)" yerine "9" okunmuş hücre değer sanılmasın
  const units = items.filter((i) => /^\W*(g|k[ck]?al|kcl)\W*$/i.test(i.text));
  for (const i of items) if (/^[(\s]*[96][)\s]*$/.test(i.text) && units.some((u) => Math.min(u.x1, i.x1) - Math.max(u.x0, i.x0) > 0 && Math.abs(u.y0 - i.y0) < H * 12)) i.text = '(g)';

  const names = items.filter((i) => !isNumeric(i.text) && nutrientOf(i.text)).sort((a, b) => a.y0 - b.y0);
  const rows = new Map<Item, Item[]>(names.map((a) => [a, [a]]));
  const used = new Set<Item>(names);
  if (names.length >= 2) {
    const left = quantile(names.map((a) => a.x0), 0.2) - H * 4;
    const top = names[0].y0 - H * 5;
    const bottom = names[names.length - 1].y1 + H * 5;
    const nums = items.filter((i) => !used.has(i) && isNumeric(i.text) && i.x0 > left && i.y0 > top && i.y0 < bottom && !/^\W*1[0oO]{2}\s*(g|gr|ml)\W*$/i.test(i.text));
    const columns: Item[][] = [];
    for (const n of [...nums].sort((a, b) => a.y0 - b.y0)) {
      // Sütun yavaşça kayabilir: son sayılarla yatay örtüşmeye bakılır
      const hit = columns
        .map((c) => ({ c, over: Math.max(...c.slice(-3).map((o) => (Math.min(o.x1, n.x1) - Math.max(o.x0, n.x0)) / Math.min(o.x1 - o.x0, n.x1 - n.x0))) }))
        .filter((o) => o.over > 0.3)
        .sort((a, b) => b.over - a.over)[0];
      if (hit) hit.c.push(n);
      else columns.push([n]);
    }
    const mid = (c: Item[]) => quantile(c.map((n) => (n.x0 + n.x1) / 2), 0.5);
    columns.sort((a, b) => mid(a) - mid(b));
    // Adı okunamayan satır da yer tutar; yoksa sütun bir satır kayıp yanlış ada bağlanabilir
    const right = quantile(names.map((a) => a.x0), 0.9) + H * 4;
    // Enerjinin üstünde başlık, tuzun altında açıklama vardır: oraya sayı bağlanmaz
    const from = nutrientOf(names[0].text) === 'kcal' ? names[0].y0 - H * 0.5 : top;
    const to = ['salt', 'sodium'].includes(nutrientOf(names[names.length - 1].text) ?? '') ? names[names.length - 1].y0 + H * 0.5 : bottom;
    for (const g of items) {
      if (used.has(g) || isNumeric(g.text) || g.x0 < left || g.x0 > right || g.y0 < from || g.y0 > to) continue;
      if (![...rows.keys()].some((a) => Math.abs(extend(a.x0, a.y0, g.x0, a.h) - g.y0) < H * 0.8)) rows.set(g, [g]);
    }
    for (const col of columns) {
      // "%5" kolayca "965" veya "45" okunur: sütunda altı ve üstü yüzde olan sayı da yüzdedir
      const ordered = [...col].sort((a, b) => a.y0 - b.y0);
      const pct = ordered.map((n) => /^\s*[94]?%\s?\d/.test(n.text));
      ordered.forEach((n, i) => {
        const above = pct.slice(Math.max(0, i - 2), i).includes(true);
        const below = pct.slice(i + 1, i + 3).includes(true);
        if (!pct[i] && !/\d\s?%/.test(n.text) && ((above && below) || ((above || below) && /^\s*(96|9\d%|4\d%?$)/.test(n.text)))) n.text = `%${n.text.replace(/^\s*(96|[94](?=\d))/, '')}`;
      });
      const targets = [...rows]
        .map(([a, list]) => ({ a, tail: list[list.length - 1] }))
        .filter(({ tail }) => tail.x1 < quantile(col.map((n) => n.x0), 0.5) + H)
        .map(({ a, tail }) => ({ a, tail }));
      if (!targets.length) continue;
      const x = mid(col);
      const ys = targets.map(({ a, tail }) => ({ a, y: extend(tail.x1, tail.y1, x, tail.h) })).sort((p, q) => p.y - q.y);
      const gaps = ys.slice(1).map((t, i) => t.y - ys[i].y).filter((d) => d > H * 0.9);
      const pitch = gaps.length ? quantile(gaps, 0.4) : H * 2;
      const sorted = [...col].sort((a, b) => a.y0 - b.y0);
      matchColumn(sorted.map((n) => extend((n.x0 + n.x1) / 2, (n.y0 + n.y1) / 2, x, n.h)), ys.map((t) => t.y), pitch).forEach((r, k) => {
        if (r < 0) return;
        rows.get(ys[r].a)!.push(sorted[k]);
        used.add(sorted[k]);
      });
    }
  }
  const out = [...rows].map(([a, list]) => ({ y: a.y0, list }));
  for (const a of rows.keys()) used.add(a);
  for (const i of items.filter((o) => !used.has(o)).sort((a, b) => a.x0 - b.x0)) {
    // Kalanlar: yan yana parçalar tek satır; yatayda ve dikeyde en yakın satıra eklenir
    let line: (typeof out)[number] | null = null;
    let cost = Infinity;
    for (const l of out) {
      // Besin satırına yalnız sayı olmayan parça girer (birim, adın devamı); sayılar yukarıda eşlendi
      if (names.includes(l.list[0]) && (isNumeric(i.text) || nutrientOf(i.text))) continue;
      if (l.list.some((o) => Math.min(o.x1, i.x1) - Math.max(o.x0, i.x0) > H * 0.5)) continue;
      const p = l.list.filter((o) => o.x0 <= i.x0).at(-1);
      if (!p) continue;
      const gap = i.x0 - p.x1;
      const dy = Math.abs(extend(p.x1, p.y1, i.x0, p.h) - i.y0);
      const c = Math.max(0, dy - H * 0.3) * 3 + Math.max(0, gap) * 0.2;
      if (dy < H * 0.7 && c < cost) {
        cost = c;
        line = l;
      }
    }
    if (line) line.list = [...line.list, i].sort((a, b) => a.x0 - b.x0);
    else out.push({ y: i.y0, list: [i] });
  }
  const cw = H * 0.55;
  const minX = Math.min(...items.map((i) => i.x0));
  return out
    .sort((a, b) => a.y - b.y)
    .map(({ list }) => {
      let s = '';
      for (const i of list.sort((a, b) => a.x0 - b.x0)) {
        // Sütun ortası korunur: başlıkla sayılar aynı hizada kalsın
        const at = Math.round(((i.x0 + i.x1) / 2 - minX) / cw - i.text.length / 2);
        s += ' '.repeat(Math.max(s ? 3 : 0, at - s.length)) + i.text;
      }
      return s;
    })
    .join('\n');
}
