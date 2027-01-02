import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { INGREDIENT_FOODS, OPEN_INGREDIENTS } from '../../src/data/ingredientFoods';
import { TEMPLATES } from '../../src/data/templates';
import { typicalPortion } from '../../src/data/typical';
import { USDA_BY_ID, USDA_FOODS } from '../../src/data/usda';
import { deleteAllData, packBackup, parseBackup, restoreBackup } from '../../src/lib/backup';
import { db } from '../../src/lib/db';
import { localizeFood } from '../../src/lib/foodLang';
import { foodFit } from '../../src/lib/foodFit';
import { makeItem } from '../../src/lib/portions';
import { recipePool, searchForRecipe } from '../../src/lib/recipes';
import { normalizeTr, searchFoods } from '../../src/lib/search';
import { parseMealText } from '../../src/lib/textParse';
import type { AllergenId, Food } from '../../src/lib/types';
import { VISION_LABELS, VISION_LABELS_ADDED, VISION_LABELS_US, VISION_LABELS_WORLD } from '../../src/data/visionLabels';

const LABELS: Record<string, string> = { ...VISION_LABELS, ...VISION_LABELS_US, ...VISION_LABELS_WORLD, ...VISION_LABELS_ADDED };

const NEW = `dana-salam hindi-salam dana-sosis tavuk-sosis hindi-fume findik-kremasi yumurta-beyazi tost-ekmegi cavdar-ekmegi kiyma tavuk-but ton-baligi alabalik marul kirmizi-biber roka mantar-sote brokoli
  haslanmis-patates haslanmis-misir salatalik-tursusu biber-tursusu haslanmis-nohut haslanmis-mercimek kayisi kivi ananas yer-fistigi kaju kuru-incir kuru-erik kestane cubuk-kraker tuzlu-kraker sutlu-cikolata bitter-cikolata
  cikolatali-gofret sade-kek kakaolu-kek cikolatali-puding cikolatali-dondurma filtre-kahve hazir-kahve sekersiz-kola gazoz yesil-cay bitki-cayi elma-suyu yagsiz-sut kakaolu-sut`.split(/\s+/).map((x) => `us-${x}`);
/** Malzemelerin adı dili açılışta alır; İngilizcesi ek adların ilkidir */
const openEn = OPEN_INGREDIENTS.map((f) => ({ ...f, name: f.aliases![0], aliases: [f.name, ...f.aliases!.slice(1)] }));
const tr = [...CATALOG, ...USDA_FOODS, ...OPEN_INGREDIENTS];
const pools = { tr, en: [...[...CATALOG, ...USDA_FOODS].map((f) => localizeFood(f, 'en')), ...openEn] };
type L = 'tr' | 'en';
const show = (text: string, l: L, list: Food[] = pools[l]) => {
  const r = parseMealText(text, list, l);
  return [r.items.map((x) => x.food.id.replace(/^(us|malz)-/, '')).join(' '), ...r.unknown].join(' ?? ');
};
const check = (l: L, rows: [string, string][]) => it.each(rows)(`${l}: %s`, (text, expected) => expect(show(text, l)).toBe(expected));

describe('50 yeni yiyecek', () => {
  it('hepsi listededir; adıyla yazınca kendisi eklenir, arayınca ilk sırada çıkar', () => {
    expect(NEW).toHaveLength(50);
    const bad: string[] = [];
    for (const l of ['tr', 'en'] as const) {
      for (const id of NEW) {
        const f = pools[l].find((x) => x.id === id);
        if (!f) {
          bad.push(`${id} yok`);
          continue;
        }
        const name = f.name.replace(/\(.*?\)/g, '').trim();
        // "Egg white, cooked": virgülden sonrası ayrıca söylenmez, yalnız yemeğe bakılır
        const comma = name.includes(',');
        const got = parseMealText(name, pools[l], l);
        if (got.items.map((x) => x.food.id).join() !== id || (got.unknown.length && !comma)) bad.push(`${l}: ${name} → ${got.items.map((x) => x.food.id)} ?? ${got.unknown}`);
        const first = searchFoods(name, pools[l])[0]?.id;
        if (first !== id) bad.push(`${l} ara: ${name} → ${first}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it.each([
    ['tuzlu-kraker', ['gluten', 'sut', 'soya'], 'vejetaryen'], ['tost-ekmegi', ['gluten', 'sut', 'soya'], 'vejetaryen'], ['hindi-fume', ['soya', 'sut'], 'et'],
    ['cikolatali-gofret', ['gluten', 'sut', 'yumurta', 'soya', 'sert_kabuklu'], 'vejetaryen'], ['dana-salam', ['soya', 'sut'], 'et'], ['hindi-salam', ['soya', 'sut'], 'et'], ['dana-sosis', ['soya', 'sut'], 'et'],
    ['tavuk-sosis', ['soya', 'sut'], 'et'], ['yer-fistigi', ['yer_fistigi'], 'vegan'], ['kaju', ['sert_kabuklu'], 'vegan'], ['kestane', ['sert_kabuklu'], 'vegan'], ['ton-baligi', ['balik'], 'deniz'], ['alabalik', ['balik'], 'deniz'],
    ['sutlu-cikolata', ['sut', 'soya', 'sert_kabuklu'], 'vejetaryen'], ['findik-kremasi', ['sut', 'soya', 'sert_kabuklu'], 'vejetaryen'], ['filtre-kahve', [], 'vegan'],
  ] as [string, AllergenId[], Food['diet']][])('%s: alerjen, beslenme biçimi ve domuz', (id, allergens, diet) => {
    const f = USDA_BY_ID.get(`us-${id}`)!;
    expect([...(f.allergens ?? [])].sort()).toEqual([...allergens].sort());
    expect([f.diet, f.pork]).toEqual([diet, false]);
    for (const a of allergens) expect(foodFit(f, { allergens: [a], vegetarian: false }).conflicts).toEqual([a]);
  });

  it('var olan benzerleriyle aynı alerjenleri taşır', () => {
    const of = (id: string) => [...(tr.find((f) => f.id === id)!.allergens ?? [])].sort();
    expect(of('us-cikolatali-dondurma')).toEqual(of('us-vanilyali-dondurma'));
    expect(of('us-cavdar-ekmegi')).toEqual(of('beyaz-ekmek'));
    expect(of('us-cavdar-ekmegi')).toEqual(of('tam-bugday-ekmegi'));
  });

  it('hiçbiri domuz içermez, hiçbiri fotoğraf önerisine girmez, başka yemeğin fotoğrafını kullanmaz', () => {
    const photos = new Set(readdirSync('public/yemek').map((f) => f.replace(/\.webp$/, '')));
    for (const id of [...NEW, ...OPEN_INGREDIENTS.map((f) => f.id)]) {
      expect(tr.find((f) => f.id === id)!.pork, id).toBe(false);
      expect(Object.hasOwn(LABELS, id), id).toBe(false);
      expect(photos.has(id), id).toBe(false);
    }
  });

  it('tipik miktarlar', () => {
    const grams = (id: string) => {
      const f = tr.find((x) => x.id === id)!;
      const p = typicalPortion(f);
      return makeItem(f, p.measure, p.quantity).grams;
    };
    const near = (id: string, lo: number, hi: number) => expect(grams(id) >= lo && grams(id) <= hi, `${id} ${grams(id)}`).toBe(true);
    near('us-tost-ekmegi', 40, 70);
    near('us-marul', 20, 80);
    near('us-kayisi', 90, 120);
    near('us-kuru-incir', 20, 40);
    near('us-kuru-erik', 30, 45);
    near('us-kestane', 40, 70);
    near('us-tuzlu-kraker', 15, 25);
    near('us-hindi-salam', 40, 60);
    for (const id of ['malz-maydanoz', 'malz-nane', 'malz-dereotu']) near(id, 1, 10);
    near('malz-cam-fistigi', 5, 15);
    near('malz-krema', 10, 30);
    near('malz-kakao', 3, 10);
    near('malz-sirke', 10, 20);
    near('malz-limon', 20, 50);
  });

  check('tr', [
    ['2 dilim hindi salam', 'hindi-salam'], ['3 kestane', 'kestane'], ['1 dilim çavdar ekmeği', 'cavdar-ekmegi'], ['turşu', 'salatalik-tursusu'], ['mantar', 'mantar-sote'], ['gofret', 'cikolatali-gofret'], ['puding', 'cikolatali-puding'],
    ['nescafe', 'hazir-kahve'], ['ıhlamur', 'bitki-cayi'], ['adaçayı', 'bitki-cayi'], ['sprite', 'gazoz'], ['kraker', 'tuzlu-kraker'], ['alabalık', 'alabalik'], ['ızgara alabalık', 'alabalik'], ['roka', 'roka'], ['2 kivi', 'kivi'], ['ananas', 'ananas'],
    ['kaju', 'kaju'], ['gazoz', 'gazoz'], ['tavuk but', 'tavuk-but'], ['ton balığı', 'ton-baligi'], ['bir avuç yer fıstığı', 'yer-fistigi'], ['yeşil çay', 'yesil-cay'], ['şekersiz kola', 'sekersiz-kola'], ['kayısı', 'kayisi'], ['haşlanmış nohut', 'haslanmis-nohut'],
    ['yumurta beyazı', 'yumurta-beyazi'], ['sütlü çikolata', 'sutlu-cikolata'], ['kakaolu süt', 'kakaolu-sut'], ['kakaolu kek', 'kakaolu-kek'], ['haşlanmış mısır', 'haslanmis-misir'], ['sosis', 'dana-sosis'],
    // Türkçede bunlar değişmez
    ['kahve', 'turk-kahvesi'], ['çay', 'cay'], ['dondurma', 'vanilyali-dondurma'], ['ekmek', 'beyaz-ekmek'],
    // Başka bir yemeğe dönüşmez, yanında başka yemek eklenmez
    ['3 yaprak marul', 'marul'], ['sosisli sandviç', ' ?? sosisli sandviç'], ['5 yaprak roka', 'roka'], ['3 yaprak nane', 'nane'], ['2 yaprak sarma', 'etli-sarma'], ['yaprak döner', 'et-doner ?? yaprak'], ['ton balıklı salata', 'coban-salatasi ?? ton balıklı'], ['közlenmiş biber', 'kirmizi-biber ?? közlenmiş'], ['közlenmiş kırmızı biber', 'kirmizi-biber ?? közlenmiş'],
    ['biber salçası', ' ?? biber salçası'], ['sıcak çikolata', ' ?? sıcak çikolata'], ['soya kıyması', ' ?? soya kıyması'], ['mısır cipsi', ' ?? mısır cipsi'], ['mısır unu', ' ?? mısır unu'], ['domuz salamı', ' ?? domuz salamı'],
    ['ton balığı salatası', ' ?? ton balığı salatası'], ['elma sirkesi', ' ?? elma sirkesi'], ['krema peynir', ' ?? krema peynir'], ['yeşil mercimek salatası', ' ?? yeşil mercimek salatası'],
    // İçindeki ayrıca yenmemiştir, miktarı da tabak dolusu değildir
    ['mantarlı omlet', 'cirpilmis-yumurta ?? mantarlı'], ['kestaneli pilav', 'pirinc-pilavi ?? kestaneli'], ['kırmızı biberli köfte', 'izgara-kofte ?? kırmızı biberli'], ['çikolatalı kruvasan', 'dy-kruvasan ?? çikolatalı'], ['nane limonlu çay', 'cay ?? nane limonlu'],
    ['sucuklu tost', 'sucuk kasarli-tost'], ['şekerli çay', 'seker cay'], ['2 kupa filtre kahve', 'filtre-kahve'],
    ['ton balıklı sandviç', 'ton-sandvic'], ['yeşil mercimek yemeği', 'haslanmis-mercimek ?? yemeği'], ['soslu mısır', 'haslanmis-misir ?? soslu'], ['domates soslu makarna', 'domatesli-makarna'], ['peynirli sandviç', ' ?? peynirli sandviç'],
  ]);
  check('en', [
    ['coffee', 'filtre-kahve'], ['green tea', 'yesil-cay'], ['tea', 'cay'], ['turkish coffee', 'turk-kahvesi'], ['coffee with milk', 'filtre-kahve sut'], ['2 mugs of coffee', 'filtre-kahve'], ['ground turkey', 'hindi ?? ground'], ['ground beef', 'kiyma'], ['apricot jam', ' ?? apricot jam'], ['cashew chicken', 'tavuk-izgara ?? cashew'], ['corn on the cob', 'haslanmis-misir'], ['orange soda', 'gazoz'], ['2 slices of deli turkey', 'hindi-fume'], ['milk chocolate cake', ' ?? milk chocolate cake'], ['black coffee', 'filtre-kahve'], ['instant coffee', 'hazir-kahve'],
    ['milk chocolate', 'sutlu-cikolata'], ['chocolate milk', 'kakaolu-sut'], ['tuna salad', ' ?? tuna salad'], ['tuna salad sandwich', 'ton-sandvic'], ['3 lettuce leaves', 'marul'], ['hot dog', 'dana-sosis'], ['pineapple', 'ananas'], ['5 prunes', 'kuru-erik'],
    ['arugula', 'roka'], ['6 crackers', 'tuzlu-kraker'], ['diet coke', 'sekersiz-kola'], ['sugar free coke', 'sekersiz-kola'], ['dark chocolate', 'bitter-cikolata'], ['roasted red pepper', 'kirmizi-biber ?? roasted'],
  ]);
});

describe('öğün listesine açılan malzemeler', () => {
  it('12 malzeme aramada görünür; dolmalık biber ve öteki malzemeler görünmez', () => {
    expect(OPEN_INGREDIENTS.map((f) => f.id.replace('malz-', '')).sort()).toEqual(['biber', 'cam-fistigi', 'dereotu', 'kakao', 'krema', 'limon', 'maydanoz', 'nane', 'sarimsak', 'sirke', 'sogan', 'taze-sogan']);
    for (const l of ['tr', 'en'] as const) for (const f of pools[l].filter((x) => x.id.startsWith('malz-'))) expect(searchFoods(f.name, pools[l])[0].id, f.name).toBe(f.id);
    expect(searchFoods('biber', tr).map((f) => f.id)).toContain('malz-biber');
  });

  check('tr', [
    ['1 limon', 'limon'], ['limon', 'limon'], ['yeşil biber', 'biber'], ['2 sivri biber', 'biber'], ['1 kuru soğan', 'sogan'], ['yarım soğan', 'sogan'], ['2 taze soğan', 'taze-sogan'], ['2 diş sarımsak', 'sarimsak'], ['maydanoz', 'maydanoz'], ['bir tutam nane', 'nane'],
    ['1 yemek kaşığı sirke', 'sirke'], ['1 yemek kaşığı krema', 'krema'], ['dereotu', 'dereotu'], ['çam fıstığı', 'cam-fistigi'], ['menemen, soğan ve ekmek', 'menemen sogan beyaz-ekmek'],
    ['limonlu çay', 'cay ?? limonlu'], ['soğanlı köfte', 'izgara-kofte ?? soğanlı'], ['sarımsaklı yoğurt', 'yogurt ?? sarımsaklı'], ['naneli limonata', 'limonata ?? naneli'], ['biberli ekmek', 'beyaz-ekmek ?? biberli'], ['maydanozlu omlet', 'cirpilmis-yumurta ?? maydanozlu'],
    ['kremalı çorba', 'mercimek-corbasi ?? kremalı'], ['limon suyu', ' ?? limon suyu'], ['soğan halkası', 'sogan-halkasi'], ['biber dolması', 'dolma-biber'], ['biber turşusu', 'biber-tursusu'], ['limonlu kek', 'sade-kek ?? limonlu'], ['nane çayı', ' ?? nane çayı'],
    // Hangisi olduğu belli değil ya da baharattır
    ['biber', ' ?? biber'], ['tuz ve biber', ' ?? tuz ?? biber'], ['yeşil biber kızartması', ' ?? yeşil biber kızartması'], ['közlenmiş yeşil biber', 'biber ?? közlenmiş'], ['kabak', ' ?? kabak'],
  ]);
  check('en', [
    ['1 lemon', 'limon'], ['green pepper', 'biber'], ['half an onion', 'sogan'], ['2 cloves of garlic', 'sarimsak'], ['parsley', 'maydanoz'], ['pine nuts', 'cam-fistigi'], ['tea with lemon', 'cay limon'], ['1 tbsp vinegar', 'sirke'],
    ['lemon tea', 'cay ?? lemon'], ['garlic bread', ' ?? garlic bread'], ['onion soup', 'dy-sogan-corbasi'], ['onion rings', 'sogan-halkasi'], ['lemon juice', ' ?? lemon juice'], ['salt and pepper', ' ?? salt ?? pepper'], ['garlic chicken', 'tavuk-izgara ?? garlic'],
    ['mint tea', 'cay ?? mint'], ['cream', ' ?? cream'],
  ]);

  it('"Ne yesem" ve haftalık plan bunları önermez', () => {
    expect(TEMPLATES.flatMap((t) => t.items.map((i) => i.foodId)).filter((id) => id.startsWith('malz-') || NEW.includes(id))).toEqual([]);
  });

  it('tarif düzenleyicide iki kez görünmez ve orada bütün malzemeler durur', () => {
    const pool = recipePool(tr, undefined);
    expect(new Set(pool.map((f) => f.id)).size).toBe(pool.length);
    expect(pool.filter((f) => f.id.startsWith('malz-'))).toEqual(INGREDIENT_FOODS);
    for (const q of ['soğan', 'limon', 'maydanoz', 'biber', 'krema']) {
      const found = searchForRecipe(q, pool);
      expect(found.map((f) => f.name).filter((n, i, all) => all.indexOf(n) !== i), q).toEqual([]);
      expect(found[0].id, q).toMatch(/^malz-/);
    }
    expect(show('2 yeşil biber, 1 soğan, 1 limon', 'tr', pool)).toBe('biber sogan limon');
  });
});

describe('daha önce USDA listesinden kaydedilmiş aynı yiyecek', () => {
  beforeEach(deleteAllData);
  it('kişinin kaydı ve öğünü aynen kalır, yedekten de döner', async () => {
    const fdcId = (JSON.parse(readFileSync('src/data/usda.json', 'utf8')) as { foods: { id: string; fdcId: number }[] }).foods.find((f) => f.id === 'us-kivi')!.fdcId;
    const old: Food = { id: `fdc-${fdcId}`, name: 'Kiwi fruit, raw', category: 'ana_yemek', per100: { kcal: 58, protein: 1, carb: 11.3, fat: 0.4 }, measures: [{ label: 'kivi', grams: 75 }], vegetarian: false, allergensPartial: true, source: 'usda', createdAt: 1, updatedAt: 1 };
    await db.foods.add(old);
    await db.meals.add({ id: 'm1', date: '2026-12-01', time: '10:00', type: 'ara', items: [makeItem(old, 0, 2)], createdAt: 1, updatedAt: 1 });
    const before = [await db.foods.toArray(), await db.meals.toArray()];
    const packed = await packBackup({ personal: true, photos: false });
    if (!packed.ok) throw new Error(packed.errors.join());
    await deleteAllData();
    const read = parseBackup(packed.json);
    if (!read.ok) throw new Error(read.errors.join());
    await restoreBackup(read.backup);
    expect([await db.foods.toArray(), await db.meals.toArray()]).toEqual(before);
    // İkisi listede yan yana durur, yazınca tek kalem eklenir
    const r = parseMealText('1 kivi', [old, ...tr], 'tr');
    expect(r.items).toHaveLength(1);
    expect(normalizeTr(r.items[0].food.name)).toMatch(/^ki[vw]i/);
  });
});
