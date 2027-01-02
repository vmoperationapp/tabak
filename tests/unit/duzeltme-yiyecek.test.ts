import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG, CATALOG_BY_ID } from '../../src/data/catalog';
import { INGREDIENT_FOODS } from '../../src/data/ingredientFoods';
import { USDA_BY_ID, USDA_FOODS } from '../../src/data/usda';
import { foodFit, type Prefs } from '../../src/lib/foodFit';
import { localizeFood } from '../../src/lib/foodLang';
import { parseOffProduct } from '../../src/lib/openfoodfacts';
import { allergensKnown } from '../../src/lib/recipes';
import { searchFoods } from '../../src/lib/search';
import { parseMealText } from '../../src/lib/textParse';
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
    2045, 2047, 2065, 4053, 4506, 5062, 5091, 5096, 7022, 9032, 9085, 9152, 9298, 11008, 11124, 11172, 11205, 11209, 11215, 11246, 11252, 11282, 11297, 11304, 11305, 11333, 11352, 11457, 11477, 11529, 11546, 11674, 11821, 11935, 11975,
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

describe('yazarak ekleme: miktar, ölçü ve anlaşılamayan', () => {
  const tr = [...CATALOG, ...USDA_FOODS];
  const en = tr.map((f) => localizeFood(f, 'en'));
  const show = (text: string, list: Food[], lang: 'tr' | 'en') => {
    const r = parseMealText(text, list, lang);
    return [r.items.map((x) => `${x.food.id}:${x.item.grams}${x.assumed ? '*' : ''}`).join(' '), ...r.unknown].join(' ?? ');
  };

  // `*` miktarın tahmin olduğunu, `??` sonrası kullanıcıya "Anlaşılamayan" diye gösterileni belirtir
  it.each([
    // Denetimde yanlış çözülenler
    ['yumurta 2 tane', 'yumurta-haslama:100'], ['tavuk 200 gram', 'tavuk-izgara:200'], ['süt 2 bardak', 'sut:400'], ['ekmek 3 dilim', 'beyaz-ekmek:90'], ['elma 2', 'elma:360'],
    ['bol salata', 'coban-salatasi:300*'], ['az ekmek', 'beyaz-ekmek:15*'], ['pilavı az yedim', 'pirinc-pilavi:75*'], ['çok yedim pilav', 'pirinc-pilavi:225*'],
    ['yarım ekmek döner', 'beyaz-ekmek:100* et-doner:120*'], ['yarım ekmek arası köfte', 'kofte-ekmek:280'], ['2-3 köfte', 'izgara-kofte:75'], ['3 4 zeytin', 'siyah-zeytin:14'],
    ['şekerli çay', 'seker:3* cay:100*'], ['az şekerli çay', 'seker:1.5* cay:100*'], ['2 şekerli çay', 'seker:6 cay:100*'], ['sade kahve', 'turk-kahvesi:65*'], ['kıymalı ıspanak', 'ispanak-yemegi:200* ?? kıymalı'],
    ['su içtim', ''], ['2 bardak su', ''], ['gözleme bir tane, ayran bir bardak', 'gozleme:200 ayran:200'],
    // Yeni zor cümleler
    ['yumurta 2 tane ekmek 3 dilim', 'yumurta-haslama:100 beyaz-ekmek:90'], ['pilav, 2 porsiyon', 'pirinc-pilavi:300'], ['2 yumurta peynir 3 dilim', 'yumurta-haslama:100 beyaz-peynir:75'],
    ['yirmi beş zeytin', 'siyah-zeytin:100'], ['yüz elli gram tavuk', 'tavuk-izgara:150'], ['iki yüz gram yoğurt', 'yogurt:200'], ['1.500 g karpuz', 'karpuz:1500'], ['2½ dilim ekmek', 'beyaz-ekmek:75'],
    ['1 bardak şekerli çay', 'seker:3* cay:100'], ['1 dilim peynirli ekmek', 'beyaz-peynir:30* beyaz-ekmek:30'], ['200 kcal baklava', 'baklava:80* ?? 200 kcal'], ['2 yumurta 3', 'yumurta-haslama:100 ?? 3'],
    ['annem yumurta yedi', 'yumurta-haslama:50* ?? annem'], ['elma 2, 3 ceviz', 'elma:360 ceviz:15'], ['ekmek (2 dilim), muz: 1', 'beyaz-ekmek:60 muz:120'], ['bir bardak soğuk su ve simit', 'simit:110*'],
    ['yarım porsiyon pilav az salata', 'pirinc-pilavi:75 coban-salatasi:100*'], ['3 zürafa', ' ?? 3 zürafa'], ['ince dilim ekmek', 'beyaz-ekmek:30'], ['1 maden suyu, 1 bira', 'maden-suyu:200 bira:330'], ['köfte 5 adet, su 2 bardak', 'izgara-kofte:150'], ['köfte, su, 2 bardak', 'izgara-kofte:180*'],
  ])('%s', (text, expected) => expect(show(text, tr, 'tr')).toBe(expected));

  it.each([
    ['one and a half slices of bread', 'beyaz-ekmek:45'], ['half a bagel and coffee', 'us-bagel:52.5 us-filtre-kahve:240*'], ['3 oz chicken', 'tavuk-izgara:85'], ['8 fl oz milk', 'sut:237'], ['rice, 2 cups', 'pirinc-pilavi:300*'],
    ['a glass of water', ''], ['water', ''], ['eggs x2', 'yumurta-haslama:100'], ['a little rice', 'pirinc-pilavi:75*'], ['steak, 200 grams', 'us-biftek:200'], ['2 egs, slice chese', 'yumurta-haslama:100 beyaz-peynir:25'],
    ['1 1/2 cups of milk', 'sut:300'], ['handful of almonds', 'us-badem:30*'], ['1/2 avocado', 'us-avokado:75*'], ['butter on toast', 'tereyagi:5* beyaz-ekmek:30*'], ['a couple of eggs', 'yumurta-haslama:100'], ['2 to 3 eggs', 'yumurta-haslama:125'],
    ['a dozen olives', 'siyah-zeytin:48'], ['1 lb steak', 'us-biftek:454'], ['lots of salad', 'coban-salatasi:300*'], ['black coffee and 1 apple', 'us-filtre-kahve:240* elma:180'], ['cold water, 1 banana', 'muz:120'], ['beer 2 cans', 'bira:660'],
  ])('%s', (text, expected) => expect(show(text, en, 'en')).toBe(expected));

  it('tarifte de miktar yemekten sonra yazılabilir, su atlanır', () => {
    const pool = [...INGREDIENT_FOODS, ...tr];
    expect(show('un 2 su bardağı\nyumurta 3 adet\nsüt 200 ml\n1 su bardağı su', pool, 'tr')).toBe('malz-un:212 malz-yumurta:150 malz-sut:200');
    expect(show('göz kararı tuz, 3 bardak sıcak su', pool, 'tr')).toBe('malz-tuz:6*');
  });
});

describe('arama: yaygın adlar ve yazım hatası', () => {
  const list = [...CATALOG, ...USDA_FOODS];
  it.each([
    ['yumrta', 'yumurta-haslama'], ['egs', 'yumurta-haslama'], ['muzz', 'muz'], ['mlk', 'sut'], ['coke', 'kola'], ['soda', 'maden-suyu'], ['beer', 'bira'], ['bira', 'bira'], ['wine', 'kirmizi-sarap'], ['şarap', 'kirmizi-sarap'], ['toast', 'beyaz-ekmek'],
    ['water', 'maden-suyu'], ['su', 'maden-suyu'], ['crisps', 'us-patates-cipsi'], ['courgette', 'mucver'], ['kefir', 'kefir'], ['havuç', 'havuc'], ['bisküvi', 'biskuvi'], ['hurma', 'hurma'], ['ciğer', 'dana-cigeri'], ['maden suyu', 'maden-suyu'],
    ['limonata', 'limonata'], ['karnabahar', 'karnabahar'], ['bamya', 'bamya'], ['mısır gevreği', 'misir-gevregi'], ['cereal', 'misir-gevregi'], ['kuru üzüm', 'kuru-uzum'], ['pirzola', 'kuzu-pirzola'],
  ])('%s → %s', (q, id) => expect(searchFoods(q, list, 25)[0]?.id).toBe(id));

  it('su karpuz ya da sucuk getirmez; patlıcanın İngilizce adları aynı sonucu verir', () => {
    expect(searchFoods('su', list).map((f) => f.id)).toEqual(expect.not.arrayContaining(['sucuk', 'sutlac']));
    expect(searchFoods('water', list).map((f) => f.id)).not.toContain('karpuz');
    expect(searchFoods('aubergine', list).length).toBeGreaterThan(0);
    expect(searchFoods('aubergine', list)).toEqual(searchFoods('eggplant', list));
  });
});
