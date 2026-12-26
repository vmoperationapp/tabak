import { describe, expect, it } from 'vitest';
import { CATALOG, CATALOG_BY_ID } from '../../src/data/catalog';
import { USDA_BY_ID, USDA_FOODS } from '../../src/data/usda';
import { INGREDIENT_BY_ID } from '../../src/data/ingredients';
import { INGREDIENT_FOOD_BY_ID } from '../../src/data/ingredientFoods';
import { RECIPES } from '../../src/data/recipes';
import { fits, foodFit, type Prefs } from '../../src/lib/foodFit';
import { autoPlan, planDates } from '../../src/lib/plan';
import { parseOffProduct } from '../../src/lib/openfoodfacts';
import { recipeToFood } from '../../src/lib/recipes';
import type { DietChoice, Food, MealType } from '../../src/lib/types';

const foods = new Map<string, Food>([...CATALOG_BY_ID, ...USDA_BY_ID]);
const prefs = (o: Partial<Prefs> = {}): Prefs => ({ allergens: [], vegetarian: o.diet === 'vegan' || o.diet === 'vejetaryen', ...o });
const ok = (id: string, o: Partial<Prefs>) => fits(foodFit(foods.get(id)!, prefs(o)));

describe('beslenme biçimi', () => {
  it('her yerleşik yemeğin biçimi yazılıdır ve vejetaryen işaretiyle çelişmez', () => {
    for (const f of [...CATALOG, ...USDA_FOODS]) {
      expect(f.diet, f.id).toBeDefined();
      expect(f.vegetarian, f.id).toBe(f.diet === 'vegan' || f.diet === 'vejetaryen');
      if (f.diet === 'vegan') expect((f.allergens ?? []).filter((a) => ['sut', 'yumurta', 'balik'].includes(a)), f.id).toEqual([]);
      if (f.pork) expect(f.diet, f.id).toBe('et');
    }
  });

  it('adında domuz ürünü geçen her yemek işaretlidir', () => {
    for (const f of USDA_FOODS) if (/pork|bacon|\bham\b|sausage|pepperoni|bratwurst/i.test(f.nameEn ?? '')) expect(f.pork, `${f.id} ${f.nameEn}`).toBe(true);
  });

  it('seçime göre süzer', () => {
    expect([ok('levrek', { diet: 'balik' }), ok('izgara-kofte', { diet: 'balik' }), ok('levrek', { diet: 'vejetaryen' })]).toEqual([true, false, false]);
    expect([ok('menemen', { diet: 'vejetaryen' }), ok('menemen', { diet: 'vegan' }), ok('bal', { diet: 'vegan' }), ok('kisir', { diet: 'vegan' })]).toEqual([true, false, false, true]);
    expect([ok('us-bacon', { noPork: true }), ok('dy-calzone', { noPork: true }), ok('izgara-kofte', { noPork: true })]).toEqual([false, false, true]);
  });

  it('yalnız eski "vejetaryen" işareti olan profil aynı çalışır', () => {
    expect(ok('izgara-kofte', { vegetarian: true })).toBe(false);
    expect(ok('menemen', { vegetarian: true })).toBe(true);
  });

  it('içeriği yazılmamış yemek uygun sayılmaz; domuz eti bilinmiyorsa söylenir ama gizlenmez', () => {
    const mine: Food = { ...foods.get('izgara-kofte')!, id: 'ozel-1', source: 'ozel', diet: undefined, pork: undefined, vegetarian: false };
    expect(fits(foodFit(mine, prefs({ diet: 'vegan' })))).toBe(false);
    expect(fits(foodFit(mine, prefs({ diet: 'balik' })))).toBe(false);
    const f = foodFit(mine, prefs({ noPork: true }));
    expect(fits(f)).toBe(true);
    expect(f.unknown).toMatch(/yazılmamış/);
  });

  it('tarif, en kısıtlayıcı malzemesine göre işaretlenir', () => {
    const make = (...ids: string[]) => recipeToFood('ozel-t', 'T', { servings: 1, items: ids.map((id) => ({ foodId: id, name: id, grams: 100, per100: { kcal: 1, protein: 0, carb: 0, fat: 0 } })) } as never, new Map([...foods, ...INGREDIENT_FOOD_BY_ID]));
    expect(make('malz-domates', 'malz-pirinc').diet).toBe('vegan');
    expect(make('malz-domates', 'malz-tereyagi').diet).toBe('vejetaryen');
    expect(make('malz-levrek', 'malz-tereyagi').diet).toBe('deniz');
    expect(make('malz-levrek', 'malz-kiyma')).toMatchObject({ diet: 'et', pork: false });
    expect(make('malz-domates', 'us-bacon')).toMatchObject({ diet: 'et', pork: true });
    expect(make('malz-domates', 'yok').diet).toBeUndefined();
  });

  it('ev tariflerinin malzemeleri katalogdaki işaretle çelişmez', () => {
    const order = ['vegan', 'vejetaryen', 'deniz', 'et'];
    for (const r of RECIPES) {
      // Malzemenin işareti yoksa hata verir: eksik bilgi "vegan" sayılmasın
      const worst = Math.max(...r.ingredients.map(([id]) => {
        const diet = INGREDIENT_FOOD_BY_ID.get(`malz-${id}`)?.diet;
        expect(diet, `${r.foodId}: ${id}`).toBeDefined();
        return order.indexOf(diet!);
      }));
      expect(order.indexOf(foods.get(r.foodId)!.diet!), `${r.foodId}: ${r.ingredients.map(([id]) => INGREDIENT_BY_ID.get(id)?.name)}`).toBeGreaterThanOrEqual(worst);
    }
  });

  it('barkodlu üründe malzeme etiketlerini okur, listesi olmayanda bilinmiyor bırakır', () => {
    const p = (o: object) => parseOffProduct('8690000000001', { product: { product_name: 'X', nutriments: {}, ...o } })!;
    expect(p({ ingredients_tags: ['en:pork-meat', 'en:salt'] })).toMatchObject({ diet: 'et', pork: true });
    expect(p({ ingredients_tags: ['en:wheat-flour'], ingredients_analysis_tags: ['en:vegan', 'en:vegetarian'] })).toMatchObject({ diet: 'vegan', pork: false });
    expect(p({ ingredients_tags: ['en:sugar', 'en:gelatin'], ingredients_analysis_tags: ['en:non-vegetarian'] }).pork).toBeUndefined();
    expect(p({}).diet).toBeUndefined();
    expect(p({}).pork).toBeUndefined();
  });

  it.each(['balik', 'vejetaryen', 'vegan'] as DietChoice[])('haftalık plan %s seçimine uyar ve üç öğünü de doldurur', (diet) => {
    const types: MealType[] = ['kahvalti', 'ogle', 'aksam'];
    const plan = autoPlan({ ...prefs({ diet, noPork: true }), dates: planDates('2026-12-28'), types, existing: [], pantry: [], foods, random: () => 0.5 });
    expect(plan).toHaveLength(21);
    for (const p of plan) for (const i of p.items) expect(ok(i.foodId, { diet, noPork: true }), i.foodId).toBe(true);
    for (const t of types) expect(new Set(plan.filter((p) => p.type === t).map((p) => p.templateId)).size, `${t} çeşit`).toBeGreaterThanOrEqual(3);
  });
});
