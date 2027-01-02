import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MealFitNote } from '../../src/components/FitNote';
import { CATALOG, CATALOG_BY_ID } from '../../src/data/catalog';
import fndds from '../../src/data/fndds.json';
import { INGREDIENT_FOOD_BY_ID, INGREDIENT_FOODS } from '../../src/data/ingredientFoods';
import { askCount, typicalPortion } from '../../src/data/typical';
import { USDA_BY_ID, USDA_FOODS } from '../../src/data/usda';
import { createBackup, deleteAllData, parseBackup, restoreBackup } from '../../src/lib/backup';
import { amountPer100, amountText, per100Amount, switchAmount, type Amount, type Basis } from '../../src/lib/basis';
import { db, getSetting, setSetting } from '../../src/lib/db';
import { localizeFood } from '../../src/lib/foodLang';
import { adoptUnits, getUnits } from '../../src/lib/format';
import { mergeBackup, previewMerge, readExtra } from '../../src/lib/move';
import { makeItem } from '../../src/lib/portions';
import { recipeToFood, searchForRecipe } from '../../src/lib/recipes';
import { addMeal, addShopping, deleteCustomFood, refreshRecipes, replacePlanShopping, saveBarcodeFood, saveCustomFood, updateMeal } from '../../src/lib/repo';
import { normalizeTr } from '../../src/lib/search';
import { parseMealText } from '../../src/lib/textParse';
import type { Food, Profile, ShoppingItem } from '../../src/lib/types';
import { EN } from '../../src/locales/en';

// Tüm veriler sentetiktir.
beforeEach(deleteAllData);

const pack = async () => {
  const r = parseBackup(JSON.stringify(await createBackup({ personal: true, photos: false, appVersion: 't' })));
  if (!r.ok) throw new Error(r.errors.join());
  return r.backup;
};

describe('H-08: tariften eklenen alışveriş payı', () => {
  const line = (key: string, grams: number) => ({ id: `plan:${key}`, name: key, grams, aisle: 'diger' });
  const row = async (key: string) => {
    const r = await db.shopping.get(`plan:${key}`);
    return r && [r.grams, r.done];
  };
  it('plan aktarılınca toplanır, yeniden aktarılınca şişmez, plandan düşünce kalır', async () => {
    await addShopping([line('fasulye', 220), line('sogan', 100)]);
    await replacePlanShopping([line('fasulye', 55), line('pirinc', 80)]);
    expect([await row('fasulye'), await row('sogan'), await row('pirinc')]).toEqual([[275, false], [100, false], [80, false]]);
    await replacePlanShopping([line('fasulye', 55), line('pirinc', 80)]);
    expect(await row('fasulye')).toEqual([275, false]);
    await addShopping([line('fasulye', 220), line('pirinc', 40)]);
    expect([await row('fasulye'), await row('pirinc')]).toEqual([[495, false], [120, false]]);
    await replacePlanShopping([line('fasulye', 30)]);
    expect([await row('fasulye'), await row('sogan'), await row('pirinc')]).toEqual([[470, false], [100, false], [40, false]]);
    await replacePlanShopping([]);
    expect([await row('fasulye'), await row('sogan'), await row('pirinc')]).toEqual([[440, false], [100, false], [40, false]]);
    expect(await db.shopping.count()).toBe(3);
  });
  it('"alındı" miktar artmadıkça kalır', async () => {
    await addShopping([line('un', 200)]);
    await replacePlanShopping([line('un', 100), line('sut', 50)]);
    await db.shopping.toCollection().modify({ done: true });
    await replacePlanShopping([line('un', 100), line('sut', 50)]);
    expect([await row('un'), await row('sut')]).toEqual([[300, true], [50, true]]);
    await replacePlanShopping([line('sut', 60)]);
    expect([await row('un'), await row('sut')]).toEqual([[200, true], [60, false]]);
    // Tarifin unu alınmıştı, yeniden istenmez; planın yeni gereken unu yazılır
    await replacePlanShopping([line('un', 101)]);
    expect([await row('un'), await row('sut')]).toEqual([[101, false], undefined]);
    // Alınmış satıra tarif eklenince yalnız yeni gereken yazılır
    await db.shopping.update('plan:un', { done: true });
    await addShopping([line('un', 70)]);
    expect(await row('un')).toEqual([70, false]);
  });
  it('alınmış plan payı, sonra tarif eklenince yeniden istenmez (N-09)', async () => {
    const plan = [line('fasulye', 55), line('sogan', 25)];
    const both = async () => [await row('fasulye'), await row('sogan')];
    const bought = () => db.shopping.toCollection().modify({ done: true });
    await replacePlanShopping(plan);
    await bought();
    await addShopping([line('fasulye', 220), line('sogan', 100)]);
    for (let i = 0; i < 2; i++) {
      await replacePlanShopping(plan);
      expect(await both()).toEqual([[220, false], [100, false]]);
    }
    // Plan küçülünce de istenmez; büyüyünce tamamı istenir (müdür kararı)
    await replacePlanShopping([line('fasulye', 40), line('sogan', 30)]);
    expect(await both()).toEqual([[220, false], [130, false]]);
    await replacePlanShopping(plan);
    expect(await both()).toEqual([[220, false], [125, false]]);
    // Hepsi alınır: aynı plan yine istemez, ikinci tarif yalnız kendi payını ister
    await bought();
    await replacePlanShopping(plan);
    expect((await both()).map((r) => r![1])).toEqual([true, true]);
    await addShopping([line('fasulye', 10)]);
    await replacePlanShopping(plan);
    expect(await row('fasulye')).toEqual([10, false]);
    // Plandan düşen malzeme sonra yeniden planlanırsa istenir
    await replacePlanShopping([]);
    await replacePlanShopping(plan);
    expect(await row('fasulye')).toEqual([65, false]);
  });
  it('alınmış plan payı yedekten ve taşımadan sonra da bilinir', async () => {
    await replacePlanShopping([line('un', 55)]);
    await db.shopping.toCollection().modify({ done: true });
    await addShopping([line('un', 200)]);
    const b = await pack();
    for (const load of [() => restoreBackup(b), () => mergeBackup(b)]) {
      await deleteAllData();
      await load();
      await replacePlanShopping([line('un', 55)]);
      expect(await row('un')).toEqual([200, false]);
    }
  });
  it('eski kayıt: tariften gelmiş satır plan aktarılınca ezilmez', async () => {
    const old = (key: string, source: ShoppingItem['source'], grams?: number): ShoppingItem => ({ id: key, name: key, grams, aisle: 'diger', source, done: false, createdAt: 5 });
    await db.shopping.bulkAdd([old('plan:un', 'manual', 200), old('plan:sut', 'plan', 50), old('elle', 'manual')]);
    await replacePlanShopping([line('un', 30), line('sut', 70)]);
    expect([await row('un'), await row('sut')]).toEqual([[230, false], [70, false]]);
    await replacePlanShopping([]);
    expect((await db.shopping.toArray()).map((r) => [r.id, r.grams, r.createdAt]).sort()).toEqual([['elle', undefined, 5], ['plan:un', 200, 5]]);
  });
  it('yedekte ve taşımada korunur', async () => {
    await addShopping([line('un', 200)]);
    await replacePlanShopping([line('un', 100)]);
    const b = await pack();
    for (const load of [() => restoreBackup(b), () => mergeBackup(b)]) {
      await deleteAllData();
      await load();
      await replacePlanShopping([line('un', 10)]);
      expect(await row('un')).toEqual([210, false]);
    }
  });
});

const food = (id: string, o: Partial<Food> = {}): Food => ({
  id, name: id, category: 'ana_yemek', per100: { kcal: 100, protein: 5, carb: 10, fat: 4 }, measures: [{ label: 'porsiyon', grams: 200 }], vegetarian: false, source: 'ozel', ...o,
});

describe('H-09: öğünün içindeki yemeklerin uyarısı', () => {
  const profile = (o: Partial<Profile>) => ({ allergens: [], vegetarian: false, ...o }) as unknown as Profile;
  const note = (list: Food[], p: Profile, known = list) =>
    renderToStaticMarkup(createElement(MealFitNote, { items: list.map((f) => makeItem(f, 0, 1)), foods: new Map(known.map((f) => [f.id, f])), profile: p })).split('</span>').map((x) => x.replace(/<[^>]+>/g, '')).filter(Boolean);
  it('bütün uymayanlar ve bilgisi eksik olan yazılır, uyanda hiçbir şey yazılmaz', () => {
    const a = food('a', { allergens: ['sut'], diet: 'vegan' });
    const b = food('b', { allergens: ['yumurta', 'sut'], diet: 'vegan' });
    const c = food('c', { diet: 'et', allergens: [] });
    const d = food('d', { diet: 'vegan' });
    const p = profile({ allergens: ['sut', 'yumurta'] });
    expect(note([a, b], p)).toEqual(['İçerir ya da içerebilir: Süt, Yumurta']);
    expect(note([a, d], p)).toEqual(['İçerir ya da içerebilir: Süt', 'Alerjen bilgisi yok']);
    expect(note([a, c], profile({ diet: 'vegan' }))).toEqual(['Et veya et suyu içerir ya da içerebilir']);
    expect(note([a, b, c, d], profile({}))).toEqual([]);
    // Bilgisi eksik yemeğin beslenme biçimi uyarısı, etli yemeğinkinin arkasında kaybolmaz
    const e = food('e', { diet: undefined, vegetarian: false });
    const vegan = profile({ diet: 'vegan', allergens: ['sut'] });
    expect(note([c, e], vegan)).toEqual(['Et veya et suyu içerir ya da içerebilir', 'Vegan olduğu işaretlenmemiş. Alerjen bilgisi yok']);
    expect(note([e], vegan)).toEqual(['Vegan olduğu işaretlenmemiş', 'Alerjen bilgisi yok']);
  });
  it('bilinen alerjen, daha önce gelen yemeğin beslenme biçimi uyarısının arkasında kaybolmaz (N-01)', () => {
    const menemen = CATALOG_BY_ID.get('menemen')!;
    const bar = food('ozel-bar', { name: 'Fıstıklı Bar', allergens: ['yer_fistigi'], diet: 'vegan' });
    const wafer = food('ozel-gofret', { name: 'Bilgisiz Gofret', allergens: undefined, diet: undefined });
    const p = profile({ diet: 'vegan', allergens: ['yer_fistigi'] });
    expect(note([menemen, bar], p)).toEqual(['İçerir ya da içerebilir: Yer fıstığı, Hayvansal ürün']);
    expect(note([wafer, bar], p)[0]).toBe('İçerir ya da içerebilir: Yer fıstığı');
  });
  it('uyarı yemeklerin sırasına bağlı değildir; en kısıtlayıcı bilinen çelişki yazılır (N-11)', () => {
    const info = { allergens: [] };
    const all = [
      food('et', { ...info, diet: 'et', pork: false }), food('domuz', { ...info, diet: 'et', pork: true }), food('balik', { ...info, diet: 'deniz' }), food('yogurt', { allergens: ['sut'], diet: 'vejetaryen' }),
      food('ekmek', { ...info, diet: 'vegan' }), food('borek', { ...info }), food('eski', { ...info, vegetarian: true }), food('gofret'), food('etli-gofret', { diet: 'et' }), food('sutlu-gofret', { allergens: ['sut'], allergensPartial: true, diet: 'vegan' }),
    ];
    const MEAT = 'Et veya et suyu içerir ya da içerebilir';
    for (const diet of ['balik', 'vejetaryen', 'vegan', undefined] as const)
      for (const [allergens, noPork] of [[[], false], [['sut'], true]] as [Profile['allergens'], boolean][]) {
        const p = profile({ diet, allergens, noPork });
        for (const [i, a] of all.entries()) for (const [j, b] of all.slice(i).entries()) {
          const lines = note([a, b], p);
          expect(note([b, a], p), `${a.id} + ${b.id}`).toEqual(lines);
          const c = all[i % 2 ? 5 : 7];
          // Üçlülerin dörtte biri: bütün takımda süre sınırını aşıyordu
          if (j % 4 === 1) expect(note([c, b, a], p), `${a.id} + ${b.id} + ${c.id}`).toEqual(note([a, c, b], p));
          // Et ve domuz biliniyorsa yazılır, alerjen onları gizlemez; domuz eti, eti de anlatır
          const pork = noPork && (a.pork || b.pork);
          if (pork || (diet && (a.diet === 'et' || b.diet === 'et'))) expect(lines[0], `${a.id} + ${b.id}`).toMatch(pork ? /Domuz eti/ : /Et veya et suyu/);
          // Bilinmeyen alerjen hiçbir uyarının arkasında kaybolmaz
          if (allergens.length && [a, b].some((f) => f.allergens === undefined)) expect(lines.join(), `${a.id} + ${b.id}`).toMatch(/Alerjen bilgisi yok|Öteki alerjenler bilinmiyor/);
        }
      }
    const [meat, , fish, yogurt, , unmarked] = all;
    const first = (list: Food[], diet: Profile['diet']) => note(list, profile({ diet }))[0];
    expect(first([unmarked, meat], 'vejetaryen')).toBe(MEAT);
    expect(first([yogurt, meat], 'vegan')).toBe(MEAT);
    expect(first([fish, meat], 'vejetaryen')).toBe(MEAT);
    expect(first([unmarked, fish], 'vejetaryen')).toBe('Balık veya deniz ürünü içerir');
  });
  it('silinmiş yemeğin alerjeni "yok" sayılmaz', () => {
    expect(note([food('a', { allergens: [] })], profile({ allergens: ['sut'] }), [])).toEqual(['Alerjen bilgisi yok']);
  });
});

/** Tarif düzenleyicinin yaptığı gibi: cihazdaki yemeklerle hesaplar, kaydeder */
async function saveRecipe(id: string, items: string[], foods: Food[] = []) {
  const own = await db.foods.toArray();
  const byId = new Map([...INGREDIENT_FOOD_BY_ID, ...USDA_BY_ID, ...CATALOG_BY_ID, ...own.map((f) => [f.id, f] as const), ...foods.map((f) => [f.id, f] as const)]);
  const prev = own.find((f) => f.id === id);
  const list = items.map((x) => prev?.recipe?.items.find((i) => i.foodId === x) ?? { ...makeItem(byId.get(x)!, 'gram', 100), uid: x });
  return saveCustomFood(recipeToFood(id, id, { items: list, servings: 2 }, byId, prev));
}
const fit = async (id: string) => {
  const f = (await db.foods.get(id))!;
  return [[...(f.allergens ?? [])].sort().join(), !!f.allergensPartial, f.diet, f.pork];
};
const { source: _s, createdAt: _c, updatedAt: _u, ...sauce } = food('sos', { allergens: [], diet: 'vegan', pork: false });

describe('H-10: malzemenin bilgisi değişince tarifinki de değişir', () => {
  it('iç içe tarifler, aynı anda; besin değeri, tarih ve öğün değişmez', async () => {
    await saveCustomFood(sauce);
    await saveRecipe('patates', ['sos', 'malz-patates']);
    await saveRecipe('menu', ['patates', 'malz-un']);
    const meal = await addMeal({ date: '2026-12-01', time: '12:00', type: 'ogle', items: [makeItem((await db.foods.get('menu'))!, 0, 1)] });
    await db.foods.toCollection().modify({ updatedAt: 7, createdAt: 7 });
    const before = await db.foods.bulkGet(['patates', 'menu']);
    expect([await fit('patates'), await fit('menu')]).toEqual([['', false, 'vegan', false], ['gluten', false, 'vegan', false]]);

    await saveCustomFood({ ...sauce, allergens: ['yer_fistigi', 'sut'], diet: 'et', pork: true });
    expect([await fit('patates'), await fit('menu')]).toEqual([['sut,yer_fistigi', false, 'et', true], ['gluten,sut,yer_fistigi', false, 'et', true]]);
    const after = await db.foods.bulkGet(['patates', 'menu']);
    for (const [i, f] of after.entries()) expect({ ...f, allergens: 0, diet: 0, pork: 0, vegetarian: 0 }).toEqual({ ...before[i], allergens: 0, diet: 0, pork: 0, vegetarian: 0 });
    expect(after.map((f) => f!.vegetarian)).toEqual([false, false]);
    expect((await db.meals.toArray())[0]).toMatchObject({ id: meal.id, items: meal.items });

    // Alerjen kaldırılınca tarif de temizlenir; bilinmeyen alerjen "yok" sayılmaz
    await saveCustomFood(sauce);
    expect([await fit('patates'), await fit('menu')]).toEqual([['', false, 'vegan', false], ['gluten', false, 'vegan', false]]);
    await db.foods.delete('sos');
    await saveCustomFood({ id: 'sos', name: 'sos', category: 'ana_yemek', per100: sauce.per100, measures: [], vegetarian: false });
    expect(await fit('menu')).toEqual(['gluten', true, undefined, undefined]);
  });
  it('barkodlu ürün yenilenince ve tarif içinde tarif düzenlenince', async () => {
    const product = { name: 'Ezme', category: 'yag_sos' as const, per100: sauce.per100, measures: [], vegetarian: true, diet: 'vejetaryen' as const, barcode: '8690000000001' };
    await saveBarcodeFood({ ...product, allergens: [] });
    await saveRecipe('tost', ['off-8690000000001', 'malz-domates']);
    await saveRecipe('tabak', ['tost']);
    await saveBarcodeFood({ ...product, allergens: ['sert_kabuklu'] });
    expect([await fit('tost'), await fit('tabak')]).toEqual([['sert_kabuklu', false, 'vejetaryen', false], ['sert_kabuklu', false, 'vejetaryen', false]]);
    await saveRecipe('tost', ['malz-domates', 'malz-un']);
    expect(await fit('tabak')).toEqual(['gluten', false, 'vegan', false]);
  });
  it('birbirini içeren tarifler takılmaz, kaldırılan alerjen geri gelmez', async () => {
    await saveCustomFood({ ...sauce, allergens: ['susam'] });
    await saveRecipe('a', ['sos', 'malz-domates']);
    await saveRecipe('b', ['a', 'malz-un']);
    await saveRecipe('a', ['sos', 'b']);
    expect([await fit('a'), await fit('b')]).toEqual([['gluten,susam', false, 'vegan', false], ['gluten,susam', false, 'vegan', false]]);
    await saveCustomFood(sauce);
    expect([await fit('a'), await fit('b')]).toEqual([['gluten', false, 'vegan', false], ['gluten', false, 'vegan', false]]);
  });
  it('domuz eti bilgisi eksik malzeme tarifte "yok" olmaz', async () => {
    await saveRecipe('menu', ['fdc-1', 'malz-domates'], [food('fdc-1', { diet: 'et', allergens: [] })]);
    expect((await db.foods.get('menu'))!.pork).toBeUndefined();
    await saveCustomFood({ ...sauce, id: 'fdc-1', diet: 'et', pork: undefined });
    expect(await fit('menu')).toEqual(['', false, 'et', undefined]);
  });
  it('eski, tutarsız yedek ve taşıma da düzelir; taşıma yazdığını yanlış saymaz', async () => {
    await saveCustomFood(sauce);
    await saveRecipe('patates', ['sos', 'malz-patates']);
    // 1.9.0: malzeme değişmiş, tarif eski kalmış
    await db.foods.update('sos', { allergens: ['yer_fistigi'] });
    const stale = await pack();
    expect(await fit('patates')).toEqual(['', false, 'vegan', false]);
    await refreshRecipes();
    expect(await fit('patates')).toEqual(['yer_fistigi', false, 'vegan', false]);
    await deleteAllData();
    await restoreBackup(stale);
    expect(await fit('patates')).toEqual(['yer_fistigi', false, 'vegan', false]);
    await deleteAllData();
    expect((await mergeBackup(stale)).wrong).toBe(0);
    expect(await fit('patates')).toEqual(['yer_fistigi', false, 'vegan', false]);
    expect(await mergeBackup(stale)).toMatchObject({ added: 0, removed: 0, wrong: 0 });
    // Yalnız hesaplanan bilgisi farklı tarif "iki yerde farklı" sayılmaz
    await db.settings.clear();
    expect((await previewMerge(stale)).differs).toBe(0);
  });
  it('paylaşılan özel yemekler birleşince buradaki tarif yenilenir', async () => {
    await saveCustomFood({ ...sauce, allergens: ['sut'] });
    const b = parseBackup(JSON.stringify(await createBackup({ personal: false, photos: false, appVersion: 't' })));
    if (!b.ok) throw new Error(b.errors.join());
    await saveCustomFood(sauce);
    await saveRecipe('patates', ['sos', 'malz-patates']);
    await db.foods.update('sos', { updatedAt: 1 });
    await restoreBackup(b.backup);
    expect(await fit('patates')).toEqual(['sut', false, 'vegan', false]);
  });
});

describe('H-11: silinmiş malzemenin bilgisi tarifte kalır', () => {
  it('tarif düzenlenince alerjen ve tercih korunur, liste eksik sayılır; malzeme çıkınca temizlenir', async () => {
    await saveCustomFood({ ...sauce, allergens: ['yer_fistigi'], diet: 'vejetaryen' });
    await saveRecipe('ezme', ['sos', 'malz-un']);
    await deleteCustomFood('sos');
    expect(await fit('ezme')).toEqual(['gluten,yer_fistigi', true, 'vejetaryen', false]);
    await saveRecipe('ezme', ['sos', 'malz-un']);
    await saveRecipe('ezme', ['sos', 'malz-un', 'malz-yogurt']);
    expect(await fit('ezme')).toEqual(['gluten,sut,yer_fistigi', true, 'vejetaryen', false]);
    await saveRecipe('ezme', ['sos', 'malz-kiyma']);
    expect(await fit('ezme')).toEqual(['gluten,sut,yer_fistigi', true, 'et', false]);
    await saveRecipe('ezme', ['malz-un', 'malz-domates']);
    expect(await fit('ezme')).toEqual(['gluten', false, 'vegan', false]);
  });
  it('tarifte hiç görülmemiş eksik malzeme için bir şey uydurulmaz; yemek geri gelince bilgi tamamlanır', async () => {
    await saveRecipe('ezme', ['yok', 'malz-un'], [food('yok')]);
    expect(await fit('ezme')).toEqual(['gluten', true, undefined, undefined]);
    await saveCustomFood({ ...sauce, id: 'yok' });
    expect(await fit('ezme')).toEqual(['gluten', false, 'vegan', false]);
  });
});

describe('H-12: ölçü ve 100 g arasında geçiş', () => {
  const typed = (text: string, basis: Basis): Amount => ({ text, basis });
  const go = (a: Amount, grams: number, ...steps: Basis[]) => steps.reduce((x, b) => switchAmount(x, b, grams), a);
  it('kayıtlı ve elle yazılan değer çevrilir, git-gel kaydırmaz', () => {
    const stored = per100Amount(12.34);
    expect(go(stored, 250, 'portion').text).toBe('30,9');
    const back = go(stored, 333, 'portion', 'per100', 'portion', 'per100');
    expect(back.text).toBe('12,3');
    expect(amountPer100(back, 333)).toBeCloseTo(12.34, 9);
    const mine = go(typed('250', 'portion'), 333, 'per100');
    expect(mine.text).toBe('75,1');
    expect(go(mine, 333, 'portion').text).toBe('250');
    expect(go(typed('', 'portion'), 250, 'per100')).toEqual(typed('', 'per100'));
    expect(go(typed('abc', 'portion'), 250, 'per100').text).toBe('abc');
  });
  it('gram yokken elle yazılan yeni birimin sayılır, kayıtlı değer gram gelince görünür', () => {
    expect(amountPer100(go(typed('250', 'portion'), NaN, 'per100'), 30)).toBe(250);
    const waiting = go(per100Amount(100), NaN, 'portion');
    expect([amountText(waiting, 'portion', NaN), amountText(waiting, 'portion', 250)]).toEqual(['', '250']);
    expect(amountPer100(waiting, 250)).toBe(100);
    expect(amountText(go(waiting, 250, 'per100'), 'per100', 250)).toBe('100');
  });
  it('ölçünün gramı sonradan değişirse yazan sayı yeni ölçünündür', () => {
    const a = go(per100Amount(100), 250, 'portion');
    expect([amountText(a, 'portion', 300), amountPer100(a, 500)]).toEqual(['250', 50]);
  });
});

describe('H-13: ölçünün adı ile gramı çelişmez', () => {
  const list = [...CATALOG_BY_ID.values(), ...USDA_BY_ID.values()];
  const sets: [string, Food[]][] = [
    ['tr', list],
    ['en', list.map((f) => localizeFood(f, 'en'))],
    ['tr malzeme', INGREDIENT_FOODS],
    ['en malzeme', INGREDIENT_FOODS.map((f) => ({ ...f, measures: f.measures.map((m) => ({ ...m, label: EN[m.label] as string })) }))],
  ];
  /** Ölçünün hacmi: kaşık adları da birer hacimdir */
  const SPOON_ML: [RegExp, number][] = [[/^(tatlı kaşığı|dessert spoon)/, 10], [/^(çay kaşığı|teaspoon)/, 5], [/^(yemek kaşığı|tablespoon)/, 15]];
  it.each(sets)('%s', (_, foods) => {
    for (const f of foods) {
      expect(new Set(f.measures.map((m) => m.label)).size, f.id).toBe(f.measures.length);
      for (const { label, grams } of f.measures) {
        const g = /([\d.,]+) g\b/.exec(label)?.[1];
        if (g) expect(Math.round(grams), `${f.id}: ${label}`).toBe(Math.round(Number(g.replace(',', '.'))));
        const written = Number(/(\d+) ml\b/.exec(label)?.[1] ?? 0);
        const ml = written || (SPOON_ML.find(([re]) => re.test(label))?.[1] ?? 0);
        // Cips ile bal arasındaki yoğunluklar; hacmi yazmayan kaşık tepeleme olabilir (meze)
        if (ml) expect(grams / ml, `${f.id}: ${label} ${grams} g`).toSatisfy((d: number) => d >= 0.08 && d <= (!written ? 2 : f.category === 'icecek' ? 1.1 : 1.5));
      }
      const spoon = (re: RegExp) => f.measures.find((m) => re.test(m.label))?.grams;
      const [tea, dessert, table] = [spoon(/^(çay kaşığı|teaspoon)/), spoon(/^(tatlı kaşığı|dessert spoon)/), spoon(/^(yemek kaşığı|tablespoon)/)];
      for (const [a, b] of [[tea, dessert], [dessert, table], [tea, table]]) if (a && b) expect(a, f.id).toBeLessThan(b);
    }
  });
  it('USDA tam listesinde gramı yazan ölçü o gramdadır', () => {
    for (const row of fndds.foods as unknown as [number, string, ...unknown[]][])
      for (const [en, grams, tr] of row[7] as [string, number, string?][])
        for (const label of [en, tr]) {
          const g = /\(([\d.,]+) g\)$/.exec(label ?? '')?.[1];
          if (g) expect(Math.abs(grams - Number(g)), `${row[1]}: ${label}`).toBeLessThanOrEqual(1);
        }
  });
  it.each([
    ['en', '1 teaspoon honey', 'bal', 7], ['en', '2 tsp jam', 'recel', 14], ['en', '1 tea spoon honey', 'bal', 7], ['en', '1 dessert spoon honey', 'bal', 10], ['en', '1 table spoon honey', 'bal', 20], ['en', '2 spoonfuls of honey', 'bal', 20],
    ['en', '1 teaspoon butter', 'tereyagi', 5], ['en', '1 tsp sugar', 'seker', 4], ['en', '1 teaspoon olive oil', 'zeytinyagi', 5], ['en', 'honey', 'bal', 10],
    ['tr', '1 çay kaşığı bal', 'bal', 7], ['tr', '1 tatlı kaşığı bal', 'bal', 10], ['tr', '1 yemek kaşığı reçel', 'recel', 20], ['tr', 'bal', 'bal', 10], ['tr', '1 tatlı kaşığı tereyağı', 'tereyagi', 5],
  ] as const)('%s: %s', (lang, text, id, grams) => {
    const r = parseMealText(text, lang === 'en' ? sets[1][1] : list, lang);
    expect([r.items.map((x) => [x.food.id, x.item.grams]), r.unknown]).toEqual([[[id, grams]], []]);
  });
});

describe('H-15 ve H-16: yedek, hatırlatıcıları ve süzgeci de taşır', () => {
  const reminders = { meals: { ogle: '12:45' }, water: ['10:00', '15:30'] };
  /** Kapatılan öğünün alanı `undefined` kalır (Reminders.tsx) */
  const saved = { ...reminders, meals: { ...reminders.meals, kahvalti: undefined } };
  it('geri yüklenince gelir, karşılama ekranı çıkmaz, "yedek alma zamanı" denmez', async () => {
    await setSetting('reminders', saved);
    await setSetting('hideUnfit', true);
    const b = { ...(await pack()), exportedAt: '2026-01-05T10:00:00.000Z' };
    expect(b.version).toBe(4);
    await deleteAllData();
    const before = Date.now();
    await restoreBackup(b);
    expect(await getSetting('reminders', null)).toEqual(reminders);
    expect(await getSetting('hideUnfit', null)).toBe(true);
    expect(await getSetting('onboarded', false)).toBe(true);
    // Son yedeğin tarihi dosyanınkidir; cihazdakiler o dosyada olduğu için hatırlatma geri yükleme anından sayılır
    expect(await getSetting('lastBackupAt', null)).toBe(Date.parse(b.exportedAt));
    expect(await getSetting('restoredAt', 0)).toBeGreaterThanOrEqual(before);
  });
  it('eski yedekte yoksa cihazdaki kalır; bozuk tercih kayıtları durdurmaz; özel yemek dosyasına girmez', async () => {
    const old = await pack();
    expect(old.data.settings).toEqual({});
    await setSetting('reminders', reminders);
    await setSetting('hideUnfit', true);
    const { settings: _, ...data } = old.data;
    await restoreBackup({ ...old, data });
    expect([await getSetting('reminders', null), await getSetting('hideUnfit', null)]).toEqual([reminders, true]);
    const r = parseBackup(JSON.stringify({ ...old, data: { ...data, settings: { reminders: { meals: { ogle: 'bozuk' } }, hideUnfit: false } } }));
    expect(r.ok && r.backup.data.settings).toEqual({ hideUnfit: false });
    expect((await createBackup({ personal: false, photos: false })).data.settings).toBeUndefined();
  });
  it('dosyayla taşımada da gelir, buradaki seçimi ezmez', async () => {
    await setSetting('reminders', reminders);
    await setSetting('hideUnfit', true);
    const b = await pack();
    await deleteAllData();
    await setSetting('hideUnfit', false);
    await mergeBackup(b);
    expect([await getSetting('reminders', null), await getSetting('hideUnfit', null)]).toEqual([reminders, false]);
  });
  it('telefon uygulamasında bildirimler yeniden kurulur', async () => {
    const { scheduleSaved } = await import('../../src/lib/native');
    await scheduleSaved(reminders);
    expect(fake.schedule.mock.calls[0][0].notifications.map((n: { schedule: { on: object } }) => n.schedule.on)).toEqual([{ hour: 10, minute: 0 }, { hour: 12, minute: 45 }, { hour: 15, minute: 30 }]);
  });
});
const fake = vi.hoisted(() => ({ schedule: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: vi.fn().mockResolvedValue({ display: 'granted' }), getPending: vi.fn().mockResolvedValue({ notifications: [] }),
    createChannel: vi.fn().mockResolvedValue(undefined), cancel: vi.fn(), schedule: fake.schedule,
  },
}));

describe('Ş-08: taşımadaki tercihler', () => {
  afterEach(() => vi.unstubAllGlobals());
  const local = (o: Record<string, string>) => vi.stubGlobal('localStorage', { getItem: (k: string) => o[k] ?? null, setItem: () => {} });
  it('birim seçimi gider; kapatılmış hatırlatıcı ya da bozuk tercih ötekileri düşürmez', async () => {
    local({ 'tabak-birim': 'us', 'tabak-tema': 'dark', 'tabak-dil': 'en' });
    await setSetting('reminders', { meals: { kahvalti: undefined, ogle: '12:45' }, water: [] });
    const extra = await readExtra();
    expect(extra).toEqual({ units: 'us', theme: 'dark', lang: 'en', reminders: { meals: { ogle: '12:45' }, water: [] }, vision: false });
    // 1.9.0 boş alanı kabul etmiyordu
    expect(Object.keys(extra.reminders!.meals)).toEqual(['ogle']);
    local({ 'tabak-birim': 'arşın', 'tabak-tema': 'dark' });
    await setSetting('reminders', 'bozuk');
    expect(await readExtra()).toEqual({ theme: 'dark', vision: false });
  });
});

describe('Ş-08: gelen birim', () => {
  const store: Record<string, string> = {};
  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) });
  });
  afterEach(() => vi.unstubAllGlobals());
  it('burada seçilmemişse alınır, seçilmişse buradaki kalır; Türkçede kg kalır', () => {
    adoptUnits('us');
    expect([store['tabak-birim'], getUnits()]).toEqual(['us', 'metric']);
    adoptUnits('metric');
    expect(store['tabak-birim']).toBe('us');
  });
});

describe('Ş-06: başka sekmede silinmiş öğün', () => {
  it('kaydedilince yeni kimlikle eklenir', async () => {
    const input = { date: '2026-12-01', time: '12:00', type: 'ogle' as const, items: [makeItem(CATALOG_BY_ID.get('menemen')!, 0, 1)], note: 'yazdığım' };
    const meal = await addMeal(input);
    expect((await updateMeal(meal.id, { ...input, note: 'yeni' })).id).toBe(meal.id);
    await db.meals.delete(meal.id);
    const again = await updateMeal(meal.id, input);
    // Öbür sekmedeki "Geri al" eski kimliği geri yazar; bunu ezmesin
    expect(again.id).not.toBe(meal.id);
    expect(await db.meals.toArray()).toEqual([expect.objectContaining({ id: again.id, ...input })]);
  });
});

describe('H-18: tarif düzenleyicide malzeme araması', () => {
  const pool = [...INGREDIENT_FOODS, ...CATALOG, ...USDA_FOODS];
  const ids = (q: string, foods = pool) => searchForRecipe(q, foods).map((f) => f.id);
  it.each([
    ['soğan', 'malz-sogan'], ['kıyma', 'malz-kiyma'], ['biber', /^malz-.*biber$/], ['mercimek', 'malz-kirmizi-mercimek'], ['tavuk', /^malz-tavuk/],
    ['nohut', 'malz-nohut'], ['domates', 'malz-domates'], ['yağ', 'malz-aycicek-yagi'], ['onion', 'malz-sogan'], ['tomato', 'malz-domates'], ['courgette', 'malz-kabak'], ['zucchini', 'malz-kabak'],
  ])('%s → %s', (q, first) => {
    expect(ids(q)[0]).toMatch(first);
  });
  it('malzemeyle ilgisi olmayan aramada yemek başta kalır', () => {
    expect([ids('ekmek')[0], ids('pilav')[0], ids('çorba')[0], ids('mercimek çorbası')[0]]).toEqual(['beyaz-ekmek', 'pirinc-pilavi', 'mercimek-corbasi', 'mercimek-corbasi']);
  });
  it('aynı yiyecek iki kez yazmaz; değeri farklı olan kalır', () => {
    for (const q of INGREDIENT_FOODS.map((f) => f.name)) {
      const names = searchForRecipe(q, pool).map((f) => normalizeTr(f.name));
      expect(names, q).toEqual([...new Set(names)]);
    }
    expect(ids('domates')).not.toContain('domates');
    expect(ids('nohut')).toContain('nohut');
    // Kendi yemeğinin adı malzemeyle aynıysa ikisi de kalır
    const mine = { ...food('ozel-domates', { name: 'Domates' }), source: 'ozel' as const };
    expect(ids('domates', [...pool, mine])).toEqual(expect.arrayContaining(['ozel-domates', 'malz-domates']));
  });
});

describe('Ş-09: adet sorusu', () => {
  it('ölçü adına değil yemeğe bağlıdır; iki dilde aynıdır', () => {
    const asked = (list: Food[]) => list.filter(askCount).map((f) => f.id);
    const all = [...CATALOG, ...USDA_FOODS];
    const en = all.map((f) => localizeFood(f, 'en'));
    expect(asked(en)).toEqual(asked(all));
    expect(asked(all)).toEqual(expect.arrayContaining(['sarma', 'us-sushi', 'us-nugget', 'dy-krep', 'mandalina', 'dy-lahana-sarmasi']));
    for (const id of ['baklava', 'humus', 'us-bacon', 'tavuk-doner-durum', 'us-cirpilmis-yumurta']) expect(asked(all)).not.toContain(id);
  });
  it('sorulan her yemeğin ilk ölçüsü bir adettir ve tipik miktarı birden çoktur', () => {
    for (const f of [...CATALOG, ...USDA_FOODS].filter(askCount)) {
      expect(f.measures[0]?.label, f.id).toMatch(/^(adet|parça|orta boy|büyük boy)/);
      const p = typicalPortion(f);
      expect(p.measure === 0 && (p.quantity > 1 || f.id === 'us-sushi'), f.id).toBe(true);
    }
  });
});
