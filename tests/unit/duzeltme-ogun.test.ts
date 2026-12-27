import { describe, expect, it } from 'vitest';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { INGREDIENT_FOOD_BY_ID } from '../../src/data/ingredientFoods';
import { fits, foodFit, type Prefs } from '../../src/lib/foodFit';
import { asGuess, foodFromItem, guessBase, kcalRange, makeItem, MAX_GRAMS, nudge, portionError, renamedFood, resizeGuess } from '../../src/lib/portions';
import { yieldLooksWrong } from '../../src/lib/recipes';
import type { Food } from '../../src/lib/types';

const food = (id: string) => CATALOG_BY_ID.get(id)!;
const renamed = (id: string, name: string): Food => ({ ...renamedFood(food(id), name, 'x'), source: 'ozel' });
const vegan: Prefs = { allergens: [], vegetarian: true, diet: 'vegan' };
const milk: Prefs = { allergens: ['sut'], vegetarian: false };

describe('bilinmeyen yemek bilgisi uydurulmaz', () => {
  it('kayıttan üretilen yemek vejetaryen sayılmaz, alerjeni bilinmiyor görünür', () => {
    const f = foodFromItem(makeItem(food('kuru-fasulye'), 0, 1));
    expect(fits(foodFit(f, vegan))).toBe(false);
    expect(foodFit(f, milk).unknown).toBeTruthy();
  });

  it('adı değişen yemek eskisinin alerjen, diyet ve domuz bilgisini taşımaz; değerleri aynı kalır', () => {
    const f = renamed('ayran', 'Anne kompostosu');
    expect(f).toMatchObject({ id: 'x', name: 'Anne kompostosu', vegetarian: false, per100: food('ayran').per100 });
    for (const k of ['allergens', 'diet', 'pork', 'note', 'aliases', 'nameEn'] as const) expect(f[k], k).toBeUndefined();
    expect(foodFit(f, milk).unknown).toBeTruthy();
  });

  it('yalnız yazımı düzeltilen yemek bilgisini korur', () => {
    const f = renamed('ayran', 'AYRAN');
    expect(foodFit(f, milk).conflicts).toEqual(['sut']);
    expect(f.name).toBe('AYRAN');
  });
});

describe('az, orta, bol', () => {
  const beans = asGuess(makeItem(food('kuru-fasulye'), 0, 1)); // 220 g

  it('artı ile araya girilse de "Bol" hep tipik porsiyonun bir buçuk katıdır', () => {
    const base = guessBase(beans);
    let item = resizeGuess(beans, 'large');
    for (let i = 0; i < 4; i++) item = resizeGuess(nudge(item, 1), 'large', base);
    expect(item.grams).toBe(330);
    expect(item.guess).toBe('large');
    expect(guessBase(resizeGuess(beans, 'small'))).toEqual(base);
  });

  it('iki ucu aynı çıkan aralık gösterilmez', () => {
    expect(kcalRange([asGuess(makeItem(food('cay'), 0, 1))])).toBeNull();
    expect(kcalRange([beans])).toEqual([120, 330]);
  });
});

describe('miktar sınırı', () => {
  it('geçersiz ve sınır dışı miktar açıklanır', () => {
    for (const q of [NaN, 0, -1]) expect(portionError(q, 50), String(q)).toBeTruthy();
    expect(portionError(0.01, 3)).toBeTruthy(); // 0 g'a yuvarlanır
    expect(portionError(1000, 50)).toContain('10.000');
    expect(portionError(200, 50)).toBeUndefined();
    expect(portionError(1.5, 250)).toBeUndefined();
  });

  it('artı düğmesi sınırı geçmez', () => {
    expect(nudge(makeItem(food('kuru-fasulye'), 'gram', MAX_GRAMS), 1).grams).toBe(MAX_GRAMS);
    const cola = makeItem(food('kola'), 0, 30); // 9.900 g
    expect(nudge(cola, 1).grams).toBeLessThanOrEqual(MAX_GRAMS);
  });
});

it('tarifte pişmiş ağırlık 100 g için olamayacak bir enerji veriyorsa sorulur', () => {
  const oil = INGREDIENT_FOOD_BY_ID.get('malz-zeytinyagi')!;
  const items = [makeItem(oil, 'gram', 100)];
  expect(yieldLooksWrong(items, 50)).toBe(true);
  expect(yieldLooksWrong(items, 100)).toBe(false);
});
