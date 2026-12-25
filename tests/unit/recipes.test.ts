import { describe, expect, it } from 'vitest';
import { CATALOG, CATALOG_BY_ID } from '../../src/data/catalog';
import { INGREDIENT_FOODS } from '../../src/data/ingredientFoods';
import { INGREDIENT_BY_ID, INGREDIENTS } from '../../src/data/ingredients';
import { MICROS_BY_FOOD } from '../../src/data/micros';
import { RECIPES } from '../../src/data/recipes';
import { USDA_FOODS } from '../../src/data/usda';
import { fits, foodFit } from '../../src/lib/foodFit';
import { autoPlan, planDates, shoppingFromItems } from '../../src/lib/plan';
import { itemNutrients, makeItem, sumNutrients } from '../../src/lib/portions';
import { rankRecipes, recipeToFood, yieldLooksWrong } from '../../src/lib/recipes';
import { MICRO_KEYS, type Food, type MealItem } from '../../src/lib/types';

const foods = new Map<string, Food>([...CATALOG, ...USDA_FOODS, ...INGREDIENT_FOODS].map((f) => [f.id, f]));
const withGrams = (i: MealItem, grams: number): MealItem => ({ ...i, grams, quantity: grams });
const item = (id: string, grams: number): MealItem => withGrams(makeItem(foods.get(id)!, 0, 1), grams);

describe('hazır tarifler', () => {
  it.each(RECIPES.map((r) => [r.foodId, r] as const))('%s: malzemeler tanımlı, enerji katalogla en çok %%15 ayrışır', (_, r) => {
    const food = CATALOG_BY_ID.get(r.foodId)!;
    expect(food).toBeTruthy();
    for (const [id, g] of r.ingredients) {
      expect(INGREDIENT_BY_ID.has(id), id).toBe(true);
      expect(g).toBeGreaterThan(0);
    }
    expect(r.steps.tr.length).toBeGreaterThan(0);
    expect(r.steps.en).toHaveLength(r.steps.tr.length);
    const n = sumNutrients(r.ingredients.map(([id, g]) => itemNutrients(item(`malz-${id}`, g))));
    const per100 = (n.kcal * 100) / r.yieldGrams;
    expect(Math.abs(per100 / food.per100.kcal - 1), `${Math.round(per100)} / ${food.per100.kcal}`).toBeLessThan(0.15);
  });
  it('tarifteki alerjenler katalog kaydında da işaretlidir', () => {
    for (const r of RECIPES) {
      const listed = CATALOG_BY_ID.get(r.foodId)!.allergens ?? [];
      for (const [id] of r.ingredients) for (const a of foods.get(`malz-${id}`)!.allergens ?? []) expect(listed, `${r.foodId} ← ${id}`).toContain(a);
      if (CATALOG_BY_ID.get(r.foodId)!.vegetarian) expect(r.ingredients.every(([id]) => foods.get(`malz-${id}`)!.vegetarian), r.foodId).toBe(true);
    }
  });
  it('mikro besinler tanınan anahtarlardır ve negatif değildir', () => {
    expect(MICROS_BY_FOOD.size).toBeGreaterThan(100);
    for (const [id, m] of MICROS_BY_FOOD) for (const [k, v] of Object.entries(m)) {
      expect(MICRO_KEYS, id).toContain(k);
      expect(v, `${id} ${k}`).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('kişisel tarif', () => {
  const items = [item('malz-pirinc', 200), item('malz-tereyagi', 30)];
  it('100 g değerleri pişmiş ağırlığa göre hesaplanır, toplam enerji değişmez', () => {
    const f = { ...recipeToFood('ozel-t', 'Pilavım', { items, servings: 4, yieldGrams: 600 }, foods), source: 'ozel' as const };
    expect((f.per100.kcal * 600) / 100).toBeCloseTo(sumNutrients(items.map(itemNutrients)).kcal, -1);
    expect(f.measures[0].grams).toBe(150);
    expect(f.allergens).toContain('sut');
    expect(f.allergensPartial).toBeUndefined();
    expect(f.micros).toBeTruthy();
  });
  it('alerjeni bilinmeyen malzeme varsa tarifin alerjen bilgisi eksik sayılır', () => {
    const own: Food = { id: 'ozel-sos', name: 'Sos', category: 'yag_sos', per100: { kcal: 100, protein: 0, carb: 10, fat: 5 }, measures: [{ label: 'g', grams: 1 }], vegetarian: true, source: 'ozel' };
    const all = new Map([...foods, [own.id, own]]);
    const f = recipeToFood('ozel-t', 'Soslu', { items: [...items, withGrams(makeItem(own, 0, 1), 50)], servings: 2 }, all);
    expect(f.allergensPartial).toBe(true);
    expect(foodFit({ ...f, source: 'ozel' }, { allergens: ['susam'], vegetarian: false }).unknown).toBe(true);
    // Bilinmeyen malzeme %5'ten çok olduğu için mikro değer uydurulmaz
    expect(f.micros).toBeUndefined();
  });
  it('olanaksız pişmiş ağırlığı yakalar', () => {
    expect(yieldLooksWrong(items, 600)).toBe(false);
    expect(yieldLooksWrong(items, 20)).toBe(true);
    expect(yieldLooksWrong(items, 5000)).toBe(true);
  });
  it('evdeki malzemeye uyan tarif öne gelir', () => {
    const entries = ['menemen', 'karniyarik', 'cacik'].map((id) => ({ food: foods.get(id)!, names: id === 'karniyarik' ? ['Patlıcan'] : [] }));
    expect(rankRecipes({ entries, pantry: ['patlican'] })[0]).toMatchObject({ food: { id: 'karniyarik' }, pantryMatches: ['patlican'] });
  });
});

describe('tercihe uygunluk', () => {
  it('alerjen çakışmasını ve vejetaryen uyumsuzluğunu bildirir, bilinmeyeni gizlemez', () => {
    const p = { allergens: ['sut' as const], vegetarian: true };
    expect(foodFit(foods.get('beyaz-peynir')!, p).conflicts).toEqual(['sut']);
    expect(foodFit(foods.get('izgara-kofte')!, p).notVegetarian).toBe(true);
    const off: Food = { ...foods.get('elma')!, id: 'off-1', source: 'off', allergens: undefined };
    const f = foodFit(off, p);
    expect(f.unknown).toBe(true);
    expect(fits(f)).toBe(true);
  });
});

describe('haftalık plan', () => {
  const base = { dates: planDates('2026-12-28'), types: ['kahvalti', 'ogle', 'aksam'] as const, existing: [], vegetarian: false, allergens: [], pantry: [], foods, random: () => 0.5 };
  it('7 gün × 3 öğünü doldurur; aynı ana yemek art arda günlerde gelmez', () => {
    const plan = autoPlan({ ...base, types: [...base.types], kcalTarget: 2000 });
    expect(plan).toHaveLength(21);
    for (const type of base.types) {
      const mains = plan.filter((p) => p.type === type).map((p) => p.items[0].foodId);
      for (let i = 1; i < mains.length; i++) expect(mains[i], `${type} ${i}`).not.toBe(mains[i - 1]);
    }
  });
  it('alerjen ve vejetaryen tercihine uyar', () => {
    const plan = autoPlan({ ...base, types: [...base.types], vegetarian: true, allergens: ['susam'] });
    expect(plan.length).toBeGreaterThan(0);
    for (const p of plan) for (const i of p.items) {
      const f = foods.get(i.foodId)!;
      expect(f.vegetarian, f.id).toBe(true);
      expect(f.allergens ?? [], f.id).not.toContain('susam');
    }
  });
  it('dolu öğüne dokunmaz', () => {
    const existing = [{ date: '2026-12-28', type: 'ogle' as const, items: [item('manti', 250)] }];
    expect(autoPlan({ ...base, types: ['ogle'], existing }).some((p) => p.date === '2026-12-28')).toBe(false);
  });
});

describe('alışveriş listesi', () => {
  it('tarifi olan yemeği malzemeye çevirir, kişi sayısıyla çarpar, aynı malzemeyi birleştirir', () => {
    const r = RECIPES.find((x) => x.foodId === 'menemen')!;
    const one = shoppingFromItems([item('menemen', r.yieldGrams)], foods);
    const [id, g] = r.ingredients[0];
    expect(one.find((l) => l.id === `plan:${id}`)!.grams).toBeCloseTo(g, 0);
    expect(shoppingFromItems([item('menemen', r.yieldGrams)], foods, 3).find((l) => l.id === `plan:${id}`)!.grams).toBeCloseTo(g * 3, 0);
    const twice = shoppingFromItems([item('menemen', r.yieldGrams), item('menemen', r.yieldGrams)], foods);
    expect(twice).toHaveLength(one.length);
  });
  it('kendi tarifi de malzemelerine açılır; çay ve kahve yazılmaz', () => {
    const own: Food = { ...recipeToFood('ozel-t', 'Pilavım', { items: [item('malz-pirinc', 200), item('malz-tereyagi', 30)], servings: 4, yieldGrams: 600 }, foods), source: 'ozel' };
    const all = new Map([...foods, [own.id, own]]);
    const lines = shoppingFromItems([withGrams(makeItem(own, 0, 1), 300), item('cay', 200)], all);
    expect(lines.map((l) => [l.id, l.grams])).toEqual([['plan:pirinc', 100], ['plan:tereyagi', 15]]);
  });
  it('malzeme kimlikleri benzersizdir', () => expect(new Set(INGREDIENTS.map((i) => i.id)).size).toBe(INGREDIENTS.length));
});
