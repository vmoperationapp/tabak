import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { CATALOG, CATALOG_BY_ID } from '../../src/data/catalog';
import { USDA_BY_ID, USDA_FOODS } from '../../src/data/usda';
import { foodFit, type Prefs } from '../../src/lib/foodFit';
import { parseOffProduct } from '../../src/lib/openfoodfacts';
import { allergensKnown } from '../../src/lib/recipes';
import type { AllergenId, Food } from '../../src/lib/types';

const foods = new Map<string, Food>([...CATALOG_BY_ID, ...USDA_BY_ID]);
const prefs = (o: Partial<Prefs> = {}): Prefs => ({ allergens: [], vegetarian: false, ...o });

describe('katalogdaki alerjenler', () => {
  // build-micros.mjs içindeki varsayılan karışımlar: USDA SR Legacy malzeme numarası → alerjen. Listede olmayan numara testi durdurur.
  const BY_NDB: Record<AllergenId, number[]> = {
    gluten: [20481, 20466, 20012, 20420, 18338],
    sut: [1001, 1019, 1026, 1035, 1116, 1174, 1211],
    yumurta: [1123, 4025],
    sert_kabuklu: [12147, 12155],
    susam: [12023, 12166],
    balik: [15001, 15046],
    yer_fistigi: [],
    soya: [],
  };
  const NONE = new Set([
    2045, 2047, 2065, 4053, 4506, 5062, 5091, 5096, 7022, 9032, 9085, 9152, 9298, 11124, 11172, 11205, 11209, 11215, 11246, 11252, 11282, 11297, 11304, 11333, 11352, 11457, 11477, 11529, 11546, 11674, 11821, 11935, 11975,
    15164, 16032, 16049, 16056, 17011, 17013, 17224, 18375, 19335, 20020, 20027, 20444, 23557, 23562, 23567, 23572, 23577,
  ]);
  const source = readFileSync('scripts/build-micros.mjs', 'utf8');
  const MIXES = new Function(`return ${/const MIXES = (\{[\s\S]*?\n\});/.exec(source)![1]}`)() as Record<string, [ndb: number, grams: number][]>;

  it('varsayılan karışımdaki her malzemenin alerjeni yemekte işaretlidir', () => {
    expect(Object.keys(MIXES).length).toBeGreaterThan(60);
    const missing: string[] = [];
    for (const [id, parts] of Object.entries(MIXES)) for (const [ndb] of parts) {
      const found = (Object.keys(BY_NDB) as AllergenId[]).filter((a) => BY_NDB[a].includes(ndb));
      expect(found.length > 0 || NONE.has(ndb), `${id}: ${ndb} numaralı malzemenin alerjeni yazılmamış`).toBe(true);
      for (const a of found) if (!CATALOG_BY_ID.get(id)!.allergens?.includes(a)) missing.push(`${id}: ${a}`);
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  it.each([
    ['et-doner', 'sut'], ['et-doner-durum', 'sut'], ['tavuk-doner-durum', 'sut'], ['kiymali-pide', 'sut'], ['sucuklu-yumurta', 'sut'], ['midye-dolma', 'sert_kabuklu'],
    ['tavuklu-pilav', 'gluten'], ['kumpir', 'gluten'], ['cig-kofte', 'sert_kabuklu'], ['cig-kofte-durum', 'sert_kabuklu'], ['lokum', 'sert_kabuklu'], ['muhallebi', 'gluten'],
    ['us-sezar-salata', 'balik'], ['us-hamburger', 'susam'], ['us-cheeseburger', 'susam'], ['us-tavuk-burger', 'susam'], ['us-tavuk-burger', 'sut'],
  ] as const)('tarifte sık görülen alerjen işaretlidir: %s, %s', (id, a) => {
    expect(foods.get(id)!.allergens).toContain(a);
    expect(foodFit(foods.get(id)!, prefs({ allergens: [a] })).conflicts).toEqual([a]);
  });

  it('gömülü USDA dosyası, onu üreten betikteki alerjenlerle aynıdır', () => {
    const script = readFileSync('scripts/build-usda.mjs', 'utf8');
    const picks = new Function(`const G='gluten',S='sut',Y='yumurta',SOY='soya',CUP=0,TBSP=0,SANDWICH=0,SHELL=0; return ${/const PICKS = (\[[\s\S]*?\n\]);/.exec(script)![1]}`)() as [unknown, string, string, string, string, unknown, { a?: AllergenId[] }?][];
    expect(picks).toHaveLength(USDA_FOODS.length);
    for (const [, id, , , , , o] of picks) expect(USDA_BY_ID.get(id)!.allergens ?? [], id).toEqual(o?.a ?? []);
  });
});

describe('barkodlu ürünün alerjeni ve domuz bilgisi', () => {
  const p = (o: object) => parseOffProduct('8690000000001', { product: { product_name: 'X', nutriments: {}, ...o } })!;
  const asFood = (o: object): Food => ({ ...p(o), id: 'off-1', source: 'off', category: 'ana_yemek', per100: { kcal: 1, protein: 0, carb: 0, fat: 0 }, measures: [] });

  it('"eser miktarda" yazan alerjen de uyarır', () => {
    const f = asFood({ allergens_tags: ['en:milk'], traces_tags: ['en:nuts', 'en:milk'] });
    expect(f.allergens).toEqual(['sut', 'sert_kabuklu']);
    expect(allergensKnown(f)).toBe(true);
    expect(foodFit(f, prefs({ allergens: ['sert_kabuklu'] })).conflicts).toEqual(['sert_kabuklu']);
  });

  it('tanınmayan alerjen varsa bilgi eksik sayılır', () => {
    for (const tags of [['en:crustaceans'], ['en:milk', 'en:molluscs'], ['tr:bilinmeyen']]) {
      const f = asFood({ allergens_tags: tags });
      expect(allergensKnown(f), String(tags)).toBe(false);
      expect(foodFit(f, prefs({ allergens: ['susam'] })).unknown, String(tags)).toBeTruthy();
    }
  });

  it('yalnız eser miktarlar biliniyorsa öteki alerjenler "yok" sayılmaz', () => {
    const f = asFood({ traces_tags: ['en:nuts'] });
    expect(f.allergens).toEqual(['sert_kabuklu']);
    expect(foodFit(f, prefs({ allergens: ['sut'] })).unknown).toBeTruthy();
    expect(p({ allergens_tags: ['en:none'] }).allergens).toBeUndefined();
  });

  it.each(['en:pork-lardons', 'fr:lardons', 'en:pepperoni', 'en:mortadella', 'en:pancetta', 'de:schweinefleisch', 'tr:domuz-eti'])('%s domuzdur', (x) => {
    expect(p({ ingredients_tags: ['en:wheat-flour', x] })).toMatchObject({ diet: 'et', pork: true });
  });

  it.each(['en:salami', 'en:sausage', 'en:e471', 'en:e472e', 'en:mono-and-diglycerides-of-fatty-acids', 'en:gelatin'])('%s kaynağı belirsizdir, "domuz yok" denmez', (x) => {
    expect(p({ ingredients_tags: ['en:wheat-flour', x] }).pork).toBeUndefined();
    expect(foodFit(asFood({ ingredients_tags: ['en:wheat-flour', x] }), prefs({ noPork: true })).unknown).toMatch(/Domuz/);
  });

  it('bitkisel olduğu yazılan üründe E471 domuz şüphesi doğurmaz; serrano biberi domuz değildir', () => {
    expect(p({ ingredients_tags: ['en:e471'], ingredients_analysis_tags: ['en:vegan', 'en:vegetarian'] })).toMatchObject({ diet: 'vegan', pork: false });
    expect(p({ ingredients_tags: ['en:serrano-pepper'] }).pork).toBe(false);
  });
});

describe('100 g sınırı', () => {
  it('900 kcal üstü şüphelidir', () => {
    const n = (kcal: number) => parseOffProduct('1', { product: { product_name: 'X', nutriments: { 'energy-kcal_100g': kcal, proteins_100g: 0, carbohydrates_100g: 0, fat_100g: 100 } } })!;
    expect([n(900).suspect, n(910).suspect]).toEqual([false, true]);
  });
});
