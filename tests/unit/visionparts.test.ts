import { describe, expect, it } from 'vitest';
import { MASK, MAX_PARTS, outlineOf, pickParts, QUERIES, type Regions } from '../../src/lib/visionParts';

const ids = ['pilav', 'kuru-fasulye', 'etli-kuru-fasulye', 'cacik', 'simit', 'ayran', 'baklava', 'elma', 'muz', 'nar', 'incir', 'mevsim-salata'];
type Box = [x0: number, y0: number, x1: number, y1: number];

/** Dikdörtgen yiyeceklerden sahne kurar; `names` ad olasılıklarıdır, kalanı "başka" payıdır */
function scene(foods: { box: Box; names: Record<string, number>; obj?: number }[]): Regions {
  const obj = new Float32Array(QUERIES);
  const mask = new Float32Array(QUERIES * MASK * MASK);
  const prob = new Float32Array(QUERIES * ids.length);
  foods.forEach((f, q) => {
    obj[q] = f.obj ?? 0.9;
    for (let r = 0; r < MASK; r++)
      for (let c = 0; c < MASK; c++) {
        const [x, y] = [(c + 0.5) / MASK, (r + 0.5) / MASK];
        mask[q * MASK * MASK + r * MASK + c] = x > f.box[0] && x < f.box[2] && y > f.box[1] && y < f.box[3] ? 0.95 : 0.02;
      }
    for (const [id, p] of Object.entries(f.names)) prob[q * ids.length + ids.indexOf(id)] = p;
  });
  return { obj, mask, prob };
}
const LEFT: Box = [0.05, 0.2, 0.45, 0.8];
const RIGHT: Box = [0.55, 0.2, 0.95, 0.8];

describe('tabaktaki yiyecekleri ayırma', () => {
  it('yan yana iki yiyeceği yeriyle ve sınırıyla bulur', () => {
    const got = pickParts(scene([{ box: LEFT, names: { pilav: 0.9 } }, { box: RIGHT, names: { cacik: 0.95 } }]), ids);
    expect(got.map((p) => [p.id, p.choices])).toEqual([['cacik', undefined], ['pilav', undefined]]);
    expect(got[1].x).toBeCloseTo(0.25, 1);
    expect(got[0].x).toBeCloseTo(0.75, 1);
    expect(got[0].outline).toMatch(/^M[\d L]+Z$/);
  });

  it('emin olmadığında ad iddia etmez, seçenek sorar', () => {
    const [p] = pickParts(scene([{ box: LEFT, names: { elma: 0.4, nar: 0.3, incir: 0.1, muz: 0.05 } }]), ids);
    expect(p).toMatchObject({ id: 'elma', choices: ['elma', 'nar', 'incir'] });
  });

  it('sık karıştırılan yemekte model emin görünse de sorar, en az iki seçenek verir', () => {
    const [p] = pickParts(scene([{ box: LEFT, names: { 'mevsim-salata': 0.97, cacik: 0.01 } }]), ids);
    expect(p).toMatchObject({ id: 'mevsim-salata', choices: ['mevsim-salata', 'cacik'] });
  });

  it('etiket listesi ayırıcının bildiğinden uzunsa adlar kaymaz', () => {
    const s = scene([{ box: LEFT, names: { pilav: 0.9 } }, { box: RIGHT, names: { cacik: 0.95 } }]);
    expect(pickParts(s, [...ids, 'enginar', 'izmir-kofte']).map((p) => p.id)).toEqual(['cacik', 'pilav']);
  });

  it('bilinen yemeklere benzemeyen bölgeyi ve yiyecek olmayanı göstermez', () => {
    expect(pickParts(scene([{ box: LEFT, names: { elma: 0.15, nar: 0.1 } }]), ids)).toEqual([]);
    expect(pickParts(scene([{ box: LEFT, names: { elma: 0.95 }, obj: 0.05 }]), ids)).toEqual([]);
    expect(pickParts(scene([]), ids)).toEqual([]);
  });

  it('fotoğrafta aynı görünen yemeklerin olasılığını toplar ve ikisini birden sunar', () => {
    const [p] = pickParts(scene([{ box: LEFT, names: { 'kuru-fasulye': 0.45, 'etli-kuru-fasulye': 0.45 } }]), ids);
    expect(p).toMatchObject({ id: 'kuru-fasulye', twins: ['etli-kuru-fasulye'] });
    expect(p.choices).toBeUndefined();
  });

  it('aynı yere iki ad, aynı yemeğe iki numara vermez', () => {
    const got = pickParts(scene([{ box: LEFT, names: { pilav: 0.85 } }, { box: [0.06, 0.2, 0.46, 0.8], names: { cacik: 0.9 } }, { box: RIGHT, names: { cacik: 0.82 } }]), ids);
    expect(got.map((p) => p.id)).toEqual(['cacik']);
  });

  it(`en çok ${MAX_PARTS} yiyecek verir`, () => {
    const foods = ids.map((id, i) => ({ box: [(i % 4) / 4, Math.floor(i / 4) / 4, (i % 4) / 4 + 0.2, Math.floor(i / 4) / 4 + 0.2] as Box, names: { [id]: 0.9 } }));
    expect(pickParts(scene(foods), ids)).toHaveLength(MAX_PARTS);
  });

  it('numara, hilal biçimli yiyecekte bile yiyeceğin üstünde kalır', () => {
    const s = scene([{ box: [0.1, 0.1, 0.9, 0.9], names: { muz: 0.9 } }]);
    for (let r = 0; r < MASK; r++) for (let c = 0; c < MASK; c++) if (r > MASK * 0.25 && c > MASK * 0.25) s.mask[r * MASK + c] = 0;
    const [p] = pickParts(s, ids);
    expect(s.mask[Math.floor(p.y * MASK) * MASK + Math.floor(p.x * MASK)]).toBeGreaterThan(0.5);
  });
});

describe('yiyeceğin çevre çizgisi', () => {
  const area = (path: string) =>
    path.split('Z').filter(Boolean).map((loop) => {
      const pts = loop.slice(1).split('L').map((p) => p.split(' ').map(Number));
      return Math.abs(pts.reduce((s, [x, y], i) => s + x * pts[(i + 1) % pts.length][1] - y * pts[(i + 1) % pts.length][0], 0)) / 2 / 1e6;
    });
  const disc = (inside: (x: number, y: number) => boolean) => Float32Array.from({ length: MASK * MASK }, (_, i) => (inside(((i % MASK) + 0.5) / MASK, (Math.floor(i / MASK) + 0.5) / MASK) ? 1 : 0));

  it('dairenin alanını verir', () => {
    const a = area(outlineOf(disc((x, y) => Math.hypot(x - 0.5, y - 0.5) < 0.3)));
    expect(a).toHaveLength(1);
    expect(a[0]).toBeCloseTo(Math.PI * 0.09, 2);
  });
  it('halkada iki çizgi, kenara dayanan yiyecekte kapalı çizgi verir', () => {
    expect(area(outlineOf(disc((x, y) => { const d = Math.hypot(x - 0.5, y - 0.5); return d < 0.4 && d > 0.2; })))).toHaveLength(2);
    const a = area(outlineOf(disc(() => true)));
    expect(a).toHaveLength(1);
    expect(a[0]).toBeGreaterThan(0.98);
  });
  it('kırıntıyı çizmez, boş maskede yol yoktur', () => {
    expect(outlineOf(disc((x, y) => Math.hypot(x - 0.5, y - 0.5) < 0.01))).toBe('');
    expect(outlineOf(disc(() => false))).toBe('');
  });
});
