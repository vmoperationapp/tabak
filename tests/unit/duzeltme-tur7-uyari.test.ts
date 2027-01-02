import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FitNote, MealFitNote } from '../../src/components/FitNote';
import { ALLERGEN_LABELS, CATALOG } from '../../src/data/catalog';
import { INGREDIENT_FOODS } from '../../src/data/ingredientFoods';
import { RECIPES } from '../../src/data/recipes';
import { USDA_FOODS } from '../../src/data/usda';
import { fnddsFood, type FnddsRow } from '../../src/lib/fndds';
import { makeItem } from '../../src/lib/portions';
import { recipeToFood, staleRecipes } from '../../src/lib/recipes';
import { normalizeTr, searchFoods } from '../../src/lib/search';
import { parseMealText } from '../../src/lib/textParse';
import type { AllergenId, Food, Profile } from '../../src/lib/types';

// Tüm veriler sentetiktir.
const LISTED = [...CATALOG, ...INGREDIENT_FOODS, ...USDA_FOODS];
const ROWS = (JSON.parse(readFileSync('src/data/fndds.json', 'utf8')) as { foods: FnddsRow[] }).foods;
const profile = (o: Partial<Profile>) => ({ allergens: [], vegetarian: false, ...o }) as unknown as Profile;
const plain = (html: string) => html.replace(/<\/span>/g, ' | ').replace(/<[^>]+>/g, '');
const note = (food: Food, p: Profile) => plain(renderToStaticMarkup(createElement(FitNote, { food, profile: p })));
const mealNote = (list: Food[], p: Profile) => plain(renderToStaticMarkup(createElement(MealFitNote, { items: list.map((f) => makeItem(f, 0, 1)), foods: new Map(list.map((f) => [f.id, f])), profile: p })));
const ALL = Object.keys(ALLERGEN_LABELS) as AllergenId[];

/** Kişinin bilmesi gereken her şey, uygulamadan bağımsız: [aranan, olmaması gereken] */
function expected(f: Food, p: Profile): { must: RegExp[]; mustNot: RegExp[] } {
  const must: RegExp[] = [];
  const mustNot: RegExp[] = [];
  const hit = (f.allergens ?? []).filter((a) => p.allergens.includes(a));
  for (const a of hit) must.push(new RegExp(`: .*${ALLERGEN_LABELS[a]}`));
  // Yerleşik yemekte alerjen yazılmamışsa yoktur
  if (p.allergens.length > hit.length && f.allergensPartial) must.push(/Alerjen bilgisi yok|Öteki alerjenler bilinmiyor/);
  const pork = !!p.noPork && !!f.pork;
  if (pork) must.push(/domuz eti(?! içerip)/i);
  if (p.diet && f.diet === 'et' && !pork) must.push(/et veya et suyu/i);
  if (pork) mustNot.push(/et veya et suyu/i);
  if (p.noPork && f.pork === undefined && f.diet === 'et') must.push(/Domuz eti içerip içermediği yazılmamış/);
  if (f.diet === 'deniz' && (p.diet === 'vejetaryen' || p.diet === 'vegan')) must.push(/balık/i);
  if (f.diet === 'vejetaryen' && p.diet === 'vegan') must.push(/süt|yumurta|bal|hayvansal/i);
  return { must, mustNot };
}
/** Aynı bilgi iki kez yazılmaz */
const twice = (text: string) => [/domuz eti/gi, /balık/gi, /süt|hayvansal/gi].filter((re) => (text.match(re)?.length ?? 0) > 1);

function profilesFor(f: Food): Profile[] {
  const own = f.allergens?.[0];
  const other = ALL.find((a) => !f.allergens?.includes(a))!;
  const allergens: AllergenId[][] = [[], [other], ALL, ...(own ? [[own], [own, other]] : [])];
  return ([undefined, 'balik', 'vejetaryen', 'vegan'] as const).flatMap((diet) => [false, true].flatMap((noPork) => allergens.map((a) => profile({ diet, noPork, allergens: a }))));
}

describe('N-22: bilinen her çelişki yazılır', () => {
  const check = (foods: Food[], text: (f: Food, p: Profile) => string) => {
    const bad: string[] = [];
    let n = 0;
    for (const f of foods)
      for (const p of profilesFor(f)) {
        n++;
        const s = text(f, p);
        const { must, mustNot } = expected(f, p);
        if (must.some((re) => !re.test(s)) || mustNot.some((re) => re.test(s)) || twice(s).length || (!must.length && s))
          bad.push(`${f.name} [${p.diet ?? '-'}${p.noPork ? ', domuz yemez' : ''}, ${p.allergens.join('+') || '-'}]: ${s}`);
      }
    return { n, count: bad.length, some: bad.filter((_, i) => i % Math.ceil(bad.length / 8) === 0) };
  };
  it('yerleşik bütün yemeklerde, dört beslenme biçimi, domuz ve alerjenin her birleşiminde', () => {
    const r = check(LISTED, note);
    expect(r.n).toBeGreaterThan(14000);
    expect({ ...r, n: 0 }).toEqual({ n: 0, count: 0, some: [] });
  }, 30_000);
  it('öğünün tek satırlık uyarısında da', () => {
    const water = LISTED.find((f) => f.id === 'elma')!;
    const foods = LISTED.filter((f) => f.pork || f.diet === 'et');
    expect(foods.length).toBeGreaterThan(100);
    expect(check(foods, (f, p) => mealNote([water, f], p))).toMatchObject({ count: 0, some: [] });
  });
  it('USDA tam listesinin bütün etli kayıtlarında', () => {
    const meat = ROWS.filter((r) => (r[8] & 3) === 1).map(fnddsFood);
    expect(meat.length).toBeGreaterThan(1500);
    expect(check(meat, note)).toMatchObject({ count: 0, some: [] });
  }, 30_000);

  it('örnekler: kısa, tek satır, tekrar yok', () => {
    const by = (id: string) => LISTED.find((f) => f.id === id)!;
    const ham = LISTED.find((f) => f.pork && f.allergens?.includes('sut'))!;
    expect(note(ham, profile({ noPork: true, allergens: ['sut'] }))).toBe('İçerir ya da içerebilir: Süt, Domuz eti | ');
    expect(note(ham, profile({ diet: 'vejetaryen', allergens: ['sut'] }))).toBe('İçerir ya da içerebilir: Süt, Et veya et suyu | ');
    expect(note(ham, profile({ diet: 'vejetaryen', noPork: true }))).toBe('Domuz eti içerir ya da içerebilir | ');
    expect(note(by('beyaz-peynir'), profile({ diet: 'vegan', allergens: ['sut'] }))).toBe('İçerir ya da içerebilir: Süt | ');
    expect(note(by('hamsi'), profile({ diet: 'vejetaryen', allergens: ['balik'] }))).toBe('İçerir ya da içerebilir: Balık | ');
    expect(mealNote([by('beyaz-peynir'), by('tahin')], profile({ diet: 'vegan', allergens: ['susam'] }))).toBe('İçerir ya da içerebilir: Susam, Hayvansal ürün | ');
  });
  it('beslenme biçimi işaretlenmemiş yemekte bu da alerjenin arkasında kaybolmaz', () => {
    const f = { ...LISTED[0], id: 'x', allergens: ['sut'], allergensPartial: true, diet: undefined, pork: undefined, vegetarian: false } as Food;
    const p = profile({ diet: 'vejetaryen', allergens: ['sut', 'susam'] });
    expect(note(f, p)).toBe('İçerir ya da içerebilir: Süt. Vejetaryen olduğu işaretlenmemiş. Öteki alerjenler bilinmiyor | ');
    expect(mealNote([f], p)).toBe('İçerir ya da içerebilir: Süt | Vejetaryen olduğu işaretlenmemiş. Öteki alerjenler bilinmiyor | ');
  });
});

describe('N-23: domuz yağıyla yapılan fasulye ezmesi', () => {
  it('gömülü Burrito ve Enchilada, tam listede aynı malzemeli kayıtlar domuz işaretlidir', () => {
    expect(['us-burrito', 'us-enchilada'].map((id) => USDA_FOODS.find((f) => f.id === id)).map((f) => [f?.diet, f?.pork])).toEqual([['et', true], ['et', true]]);
    const beans = ROWS.filter((r) => /^(taco|burrito|nachos|gordita|chimichanga)\b.*\bwith beans\b|^enchilada, (beef|chicken|no meat)$|^refried beans$/i.test(r[1]) && !/fast food/i.test(r[1])).map(fnddsFood);
    expect(beans.length).toBeGreaterThan(20);
    expect(beans.filter((f) => !f.pork || f.diet !== 'et').map((f) => f.name)).toEqual([]);
  });
  it('işaret yemeği yazarak eklemeden ve aramanın başından düşürmez', () => {
    for (const [q, id] of [['burrito', 'us-burrito'], ['2 enchilada', 'us-enchilada']]) expect(parseMealText(q, LISTED, 'tr').items.map((x) => x.food.id)).toEqual([id]);
    for (const [q, id] of [['burrito', 'us-burrito'], ['enchilada', 'us-enchilada']]) expect(searchFoods(q, LISTED, 3)[0]?.id).toBe(id);
  });
  it('domuz yemeyen kişi uyarıyı görür', () => expect(note(USDA_FOODS.find((f) => f.id === 'us-burrito')!, profile({ noPork: true }))).toBe('Domuz eti içerir ya da içerebilir | '));
});

describe('N-24: vegan olmayan malzemeler', () => {
  const food = (id: string) => LISTED.find((f) => f.id === id)!;
  const vegan = profile({ diet: 'vegan' });
  it('bal her iki listede de vegan değildir; tarif düzenleyicide uyarı çıkar', () => {
    expect([food('malz-bal').diet, food('bal').diet]).toEqual(['vejetaryen', 'vejetaryen']);
    expect(note(food('malz-bal'), vegan)).toBe('Süt, yumurta veya bal içerir ya da içerebilir | ');
  });
  it('ballı tarif vegan olmaz', () => {
    const byId = new Map(LISTED.map((f) => [f.id, f]));
    const items = ['malz-bal', 'malz-un', 'malz-ceviz'].map((id) => makeItem(byId.get(id)!, 'gram', 100));
    expect(recipeToFood('t', 'Ballı cevizli', { items, servings: 2 }, byId)).toMatchObject({ diet: 'vejetaryen' });
    // Önceden "vegan" diye kaydedilmiş olan, açılışta düzelir
    const saved = { ...LISTED[0], id: 'eski', diet: 'vegan', vegetarian: true, allergens: ['gluten', 'sert_kabuklu'], pork: false, source: 'ozel', recipe: { items, servings: 2 } } as Food;
    expect(staleRecipes([saved]).map((f) => [f.id, f.diet])).toEqual([['eski', 'vejetaryen']]);
  });
  it('ev tarifinin malzemeleri, yemeğin kendi işaretinden daha kısıtlayıcı değildir', () => {
    const rank = ['et', 'deniz', 'vejetaryen', 'vegan'];
    const worst = (ids: string[]) => Math.min(...ids.map((id) => rank.indexOf(food(`malz-${id}`).diet!)));
    expect(RECIPES.filter((r) => worst(r.ingredients.map(([id]) => id)) < rank.indexOf(food(r.foodId).diet!)).map((r) => r.foodId)).toEqual([]);
  });
  it('adında hayvansal ürün geçen hiçbir yerleşik yemek vegan işaretli değildir', () => {
    const animal = /\b(bal|balli|sut\w*|yogur\w*|ayran|kefir|peynir\w*|kasar\w*|tereya\w*|krema\w*|kaymak\w*|yumurta\w*|jelatin\w*|balmumu|mayonez\w*|honey|milk|yogh?urt|cheese|butter|cream|whey|eggs?|gelatin|beeswax|mayonnaise)\b/;
    const fine = /peanut butter/;
    const names = (f: Food) => [f.name, f.nameEn ?? '', ...(f.aliases ?? [])].map(normalizeTr);
    expect(LISTED.filter((f) => f.diet === 'vegan' && names(f).some((n) => animal.test(n) && !fine.test(n))).map((f) => f.name)).toEqual([]);
    expect(LISTED.filter((f) => f.diet === 'vegan' && (f.allergens ?? []).some((a) => a === 'sut' || a === 'yumurta' || a === 'balik')).map((f) => f.name)).toEqual([]);
  });
});
