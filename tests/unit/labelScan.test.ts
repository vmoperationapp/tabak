import { describe, expect, it } from 'vitest';
import { isNumeric, layoutText, matchColumn, type ReadLine } from '../../src/lib/labelLayout';
import { parseLabel } from '../../src/lib/labelParser';
import { rotate } from '../../src/lib/labelScan';
import { boxesFrom, decodeLine, splitTall, type Pixels, type Quad } from '../../src/lib/ppocr';

// Bütün etiketler ve resimler uydurmadır.
const quad = (cx: number, cy: number, w: number, h: number, angle = 0): Quad => ({ cx, cy, w, h, angle, score: 1 });
/** Sol kenarı x'te, ortası y'de duran okunmuş parça */
const piece = (text: string, x: number, y: number, conf = 0.99): ReadLine => {
  const w = text.length * 12;
  return { q: quad(x + w / 2, y, w, 40), words: [{ text, from: 0, to: 1, conf }] };
};

describe('etiket yerleşimi', () => {
  const names = ['Enerji (kJ/kcal)', 'Yağ (g)', 'Karbonhidrat (g)', 'Lif (g)', 'Protein (g)', 'Tuz (g)'];
  const values = ['2098/501', '24,0', '62,5', '3,1', '7,4', '0,45'];
  const truth = { kcal: 501, fat: 24, carb: 62.5, fiber: 3.1, protein: 7.4, salt: 0.45 };

  it('sayı sütunu adlara göre yarım satır kaymış olsa da sıra bozulmaz', () => {
    for (const drift of [0, 14, -14, 20]) {
      const lines = [piece('Besin Öğeleri', 0, 0), piece('100 g', 400, 0), ...names.map((n, i) => piece(n, 0, 50 + i * 40)), ...values.map((v, i) => piece(v, 400, 50 + i * 40 + drift))];
      expect(parseLabel(layoutText(lines)).per100).toEqual(truth);
    }
  });

  it('okunamayan sayı satırını boş bırakır, alttakileri yukarı kaydırmaz', () => {
    const lines = [piece('Besin Öğeleri', 0, 0), piece('100 g', 400, 0), ...names.map((n, i) => piece(n, 0, 50 + i * 40)), ...values.map((v, i) => piece(v, 400, 50 + i * 40, i === 2 ? 0.2 : 0.99))];
    const r = parseLabel(layoutText(lines));
    expect(r.per100).toEqual({ ...truth, carb: undefined });
    expect(r).toMatchObject({ missing: ['carb'], suspect: true, verified: false });
  });

  it('"%5" yerine "965" okunan yüzdeyi besin değeri sanmaz', () => {
    const pct = ['%25', '%34', '9624', '%12', '9615', '%8'];
    const lines = [piece('Besin Öğeleri', 0, 0), piece('100 g', 250, 0), piece('%RA', 400, 0), ...names.map((n, i) => piece(n, 0, 50 + i * 40)), ...values.map((v, i) => piece(v, 250, 50 + i * 40)), ...pct.map((v, i) => piece(v, 400, 50 + i * 40))];
    const text = layoutText(lines);
    expect(text).toContain('%24');
    expect(parseLabel(text).per100).toEqual(truth);
  });

  it('sütunu satırlara sırayı koruyarak eşler', () => {
    expect(matchColumn([12, 52, 131], [0, 40, 80, 120], 40)).toEqual([0, 1, 3]);
  });

  it('sayı ile yazıyı ayırır', () => {
    for (const t of ['24,0', '2098 / 501', '<0,5 g', '%12', '374 kcal']) expect(isNumeric(t)).toBe(true);
    for (const t of ['Yağ (g)', '(250 ml)', '1 porsiyon', 'B12 vitamini']) expect(isNumeric(t)).toBe(false);
  });
});

describe('yazı bulma ve okuma', () => {
  it('olasılık haritasındaki yazı şeridini kutuya çevirir', () => {
    const [w, h] = [160, 96];
    const map = new Float32Array(w * h);
    for (let y = 40; y < 50; y++) for (let x = 30; x < 110; x++) map[y * w + x] = 0.9;
    const [q, ...rest] = boxesFrom(map, w, h, 2, 2);
    expect(rest).toEqual([]);
    expect(q.cx).toBeCloseTo(140, -1);
    expect(q.cy).toBeCloseTo(90, -1);
    expect(q.w).toBeGreaterThan(160);
    expect(Math.abs(q.angle)).toBeLessThan(0.05);
  });

  it('alt alta sayılardan oluşan tek kutuyu satırlara böler, tek satıra dokunmaz', () => {
    const [w, h] = [600, 300];
    const img: Pixels = { data: new Uint8ClampedArray(w * h * 4).fill(255), width: w, height: h };
    // Sağdaki sütunda 5 satırlık "yazı": 1 px aralıklı dikey çizgiler
    for (let i = 0; i < 5; i++) for (let y = 40 + i * 44; y < 62 + i * 44; y++) for (let x = 460; x < 520; x += 6) for (let k = 0; k < 3; k++) img.data.set([0, 0, 0], (y * w + x + k) * 4);
    const names = [0, 1, 2, 3, 4].map((i) => quad(150, 51 + i * 44, 240, 40));
    const out = splitTall(img, [...names, quad(490, 139, 80, 230)]);
    const column = out.filter((q) => q.cx > 400);
    expect(out.filter((q) => q.cx < 400)).toEqual(names);
    expect(column).toHaveLength(5);
    column.forEach((q, i) => expect(q.cy).toBeCloseTo(51 + i * 44, -1));
  });

  it('CTC çıktısını sözcüklere ayırır; tekrarları birleştirir, boş adımı atlar', () => {
    const chars = ['Y', 'a', 'ğ', '4', '2', ' ', ')', '('];
    const read = (path: string) => {
      const probs = new Float32Array(path.length * (chars.length + 1));
      [...path].forEach((ch, t) => (probs[t * (chars.length + 1) + (ch === '_' ? 0 : chars.indexOf(ch) + 1)] = 0.9));
      return decodeLine(probs, path.length, chars.length + 1, chars).map((x) => x.text);
    };
    expect(read('YYa_ğğ_  _4_2__')).toEqual(['Yağ', '42']);
    expect(read('4_4_2')).toEqual(['442']);
    // Boşluksuz basılmış düz yazı: parantez kapanınca yeni sözcük başlar
    expect(read('(_4_)_Y_a_ğ')).toEqual(['(4)', 'Yağ']);
  });

  it('çeyrek dönüşler birbirini götürür', () => {
    const img: Pixels = { data: Uint8ClampedArray.from({ length: 3 * 2 * 4 }, (_, i) => i), width: 3, height: 2 };
    const once = rotate(img, 1);
    expect([once.width, once.height]).toEqual([2, 3]);
    expect([...once.data.slice(0, 4)]).toEqual([...img.data.slice(12, 16)]);
    expect([...rotate(once, 3).data]).toEqual([...img.data]);
    expect([...rotate(rotate(img, 2), 2).data]).toEqual([...img.data]);
  });
});
