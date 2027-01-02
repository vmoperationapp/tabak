import { describe, expect, it } from 'vitest';
import { MASK, MAX_PARTS, nameParts, outlineOf, pickParts, QUERIES, type Part, type Regions } from '../../src/lib/visionParts';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { USDA_BY_ID } from '../../src/data/usda';
import { VISION_LABELS, VISION_LABELS_ADDED, VISION_LABELS_US, VISION_LABELS_WORLD } from '../../src/data/visionLabels';
import { LIQUID } from '../../src/data/visionTwins';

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

describe('ayırıcı ile yakın planın ortak adı', () => {
  const all = [...ids, 'enginar'];
  /** Ayırıcının olasılıkları (yalnız `ids`) ve yakın planın benzerlikleri (bütün adlar); yazılmayan ad 0 */
  const prob = (p: Record<string, number>) => Float32Array.from(ids, (id) => p[id] ?? 0);
  const near = (p: Record<string, number>) => Float32Array.from(all, (id) => p[id] ?? 0);
  const part = (x: number): Part => ({ id: 'pilav', choices: ['pilav', 'nar'], x, y: 0.5, outline: `M${x}` });
  const sure = { p: prob({ cacik: 0.95 }), c: near({ cacik: 0.2 }) };
  const name = (...r: { p: Float32Array; c: Float32Array | null }[]) => nameParts(r.map((_, i) => part(i / 10)), r.map((v) => v.p), r.map((v) => v.c), all);

  it('ikisi aynı adı söylüyorsa, tek başına emin olmasa da sormadan yazar', () => {
    const got = name(sure, { p: prob({ elma: 0.5, nar: 0.2 }), c: near({ elma: 0.16, nar: 0.06 }) });
    expect(got.map((p) => [p.id, p.choices, p.x])).toEqual([['cacik', undefined, 0], ['elma', undefined, 0.1]]);
    expect(got[1].outline).toBe('M0.1');
  });
  it('iki bilgi bir adda birleşmiyorsa en yakın adları seçenek olarak sorar', () => {
    const got = name(sure, { p: prob({ elma: 0.4, pilav: 0.3, nar: 0.2 }), c: near({ nar: 0.16, pilav: 0.13, elma: 0.12 }) })[1];
    expect(got.choices!.slice(0, 3).sort()).toEqual(['elma', 'nar', 'pilav']);
    expect(got.choices).toHaveLength(4);
    expect(got.id).toBe(got.choices![0]);
  });
  it('ayırıcının bilmediği yeni yemeği yakın plan bulabilir', () => {
    expect(name(sure, { p: prob({}), c: near({ enginar: 0.22 }) })[1]).toMatchObject({ id: 'enginar' });
  });
  it('hiçbir ada benzemeyen bölgeyi sormaz; geriye tek bölge kalacaksa bırakır', () => {
    const vague = { p: prob({}), c: near({}) };
    expect(name(sure, { p: prob({ elma: 0.9 }), c: near({ elma: 0.2 }) }, vague).map((p) => p.id)).toEqual(['cacik', 'elma']);
    expect(name(sure, vague)).toHaveLength(2);
  });
  it('aynı yemeği iki kez adıyla yazmaz: az emin olunan sorulur', () => {
    const got = name({ p: prob({ cacik: 0.7 }), c: near({ cacik: 0.16 }) }, sure);
    expect(got.map((p) => [p.x, !!p.choices])).toEqual([[0.1, false], [0, true]]);
    expect(got[1].choices).not.toContain('cacik');
  });
  it('başka yerde adı yazılan yemek seçeneklerden çıkınca yerine sıradaki gelir: hep dört seçenek kalır', () => {
    const got = name(sure, { p: prob({ cacik: 0.3, elma: 0.25, pilav: 0.2, nar: 0.15 }), c: near({ cacik: 0.12, elma: 0.12, pilav: 0.12, nar: 0.12, enginar: 0.1 }) })[1];
    expect(got.choices).toHaveLength(4);
    expect(got.choices).not.toContain('cacik');
    expect(got.id).toBe(got.choices![0]);
  });
  it('ayırıcının ve yakın planın kendi ilk adı, birleşik puanda geride kalsa da seçenekler arasındadır', () => {
    const got = name(sure, { p: prob({ nar: 0.3, elma: 0.22, pilav: 0.22, 'kuru-fasulye': 0.22 }), c: near({ nar: 0, elma: 0.1, pilav: 0.1, 'kuru-fasulye': 0.1, enginar: 0.2 }) })[1];
    expect(got.choices).toHaveLength(4);
    expect(got.choices).toEqual(expect.arrayContaining(['nar', 'enginar']));
  });
  it('sık karıştırılan yemeği emin görünse de sorar', () => {
    expect(name(sure, { p: prob({ 'mevsim-salata': 0.97 }), c: near({ 'mevsim-salata': 0.2 }) }).find((p) => p.x === 0.1)?.choices?.[0]).toBe('mevsim-salata');
  });
  it('aynı görünen yemeklerin payı toplanır, ikisi birden sunulur', () => {
    const got = name(sure, { p: prob({ 'kuru-fasulye': 0.45, 'etli-kuru-fasulye': 0.45 }), c: near({ 'kuru-fasulye': 0.15, 'etli-kuru-fasulye': 0.15 }) })[1];
    expect(got).toMatchObject({ id: 'kuru-fasulye', twins: ['etli-kuru-fasulye'] });
    expect(got.choices).toBeUndefined();
  });
  it('yakın plan çıkarılamadıysa ayırıcının kararı kalır', () => {
    expect(name(sure, { p: prob({ elma: 0.5 }), c: null }).find((p) => p.x === 0.1)).toEqual(part(0.1));
  });
  it('bölgelerin olasılığını pickParts verir', () => {
    const probs: Float32Array[] = [];
    pickParts(scene([{ box: LEFT, names: { pilav: 0.9 } }, { box: RIGHT, names: { cacik: 0.95 } }]), all, [], probs);
    expect(probs.map((p) => [p.length, p.indexOf(Math.max(...p))])).toEqual([[ids.length, 3], [ids.length, 0]]);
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

describe('yemeğin içindeki parça', () => {
  // Kişinin iPhone'undaki tepsi: çorbanın üstündeki biber ve nane ayrı yemek diye soruldu
  const names = ['mercimek-corbasi', 'yumurta-haslama', 'domates', 'pilav', 'cacik'];
  const box = (x0: number, y0: number, x1: number, y1: number) =>
    Float32Array.from({ length: MASK * MASK }, (_, i) => ((i % MASK) >= x0 && (i % MASK) < x1 && Math.floor(i / MASK) >= y0 && Math.floor(i / MASK) < y1 ? 0.9 : 0.1));
  const at = (id: string): Part => ({ id, x: 0.5, y: 0.5 });
  const probs = (o: Record<string, number>) => Float32Array.from(names, (n) => o[n] ?? 0);
  const near = (o: Record<string, number>) => Float32Array.from(names, (n) => o[n] ?? 0.05);
  const soup = { p: probs({ 'mercimek-corbasi': 0.9 }), s: near({ 'mercimek-corbasi': 0.4 }) };
  const unsure = { p: probs({ 'yumurta-haslama': 0.3, domates: 0.3 }), s: near({ 'yumurta-haslama': 0.2, domates: 0.2 }) };
  const rice = { p: probs({ pilav: 0.9 }), s: near({ pilav: 0.4 }) };
  const run = (parts: { id: string; p: Float32Array; s: Float32Array; m: Float32Array }[]) =>
    nameParts(parts.map((x) => at(x.id)), parts.map((x) => x.p), parts.map((x) => x.s), names, parts.map((x) => x.m)).map((x) => [x.id, !!x.choices]);

  it('emin olunmayan parça daha büyük bir yemeğin içindeyse sorulmaz', () => {
    expect(run([{ id: 'mercimek-corbasi', ...soup, m: box(5, 5, 35, 35) }, { id: 'yumurta-haslama', ...unsure, m: box(18, 8, 28, 20) }, { id: 'pilav', ...rice, m: box(38, 5, 54, 30) }]))
      .toEqual([['mercimek-corbasi', false], ['pilav', false]]);
  });
  it('çorba değilse sorulur: pilavın üstündeki tavuk ayrı yemektir', () => {
    expect(run([{ id: 'pilav', ...rice, m: box(5, 5, 35, 35) }, { id: 'yumurta-haslama', ...unsure, m: box(18, 8, 28, 20) }, { id: 'mercimek-corbasi', ...soup, m: box(38, 5, 54, 30) }]).map((x) => x[1]).sort())
      .toEqual([false, false, true]);
  });
  it('çorba ve içecek listesi, modelin tanıdığı yemeklerin türüyle aynıdır', () => {
    const known = Object.keys({ ...VISION_LABELS, ...VISION_LABELS_US, ...VISION_LABELS_WORLD, ...VISION_LABELS_ADDED });
    const wet = known.filter((id) => ['corba', 'icecek'].includes((CATALOG_BY_ID.get(id) ?? USDA_BY_ID.get(id))!.category));
    expect([...LIQUID].sort()).toEqual(wet.sort());
  });
  it('içindeki yiyeceğin adından eminse kalır: pilavın üstündeki yemek kaybolmaz', () => {
    expect(run([{ id: 'mercimek-corbasi', ...soup, m: box(18, 8, 28, 20) }, { id: 'pilav', ...rice, m: box(5, 5, 35, 35) }])).toEqual([['mercimek-corbasi', false], ['pilav', false]]);
  });
  it('yalnız kenarından değen ya da yanında duran parça yine sorulur', () => {
    expect(run([{ id: 'mercimek-corbasi', ...soup, m: box(5, 5, 35, 35) }, { id: 'yumurta-haslama', ...unsure, m: box(30, 8, 46, 20) }]).map((x) => x[1])).toEqual([false, true]);
  });
});
