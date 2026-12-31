import { expect, it } from 'vitest';
import { personalGrams } from '../../src/lib/portions';
import type { MealItem } from '../../src/lib/types';

const item = (grams: number) => ({ foodId:'rice', grams, measureLabel:'gram' } as MealItem);
const meals = (...grams:number[]) => grams.map(g=>({items:[item(g)]}));
it('requires three consistent entries from separate meals', () => {
  expect(personalGrams(meals(100,200,350)).size).toBe(0);
  expect(personalGrams([{items:[item(100),item(100),item(100)]}]).size).toBe(0);
  expect(personalGrams(meals(140,150,160)).get('rice')).toBe(150);
  expect(personalGrams(meals(900,150,145,150,155,210)).get('rice')).toBe(150);
});
it('ignores suggested, invalid and non-gram amounts', () => {
  expect(personalGrams([...meals(100,110,NaN),{items:[{...item(105),guess:'small'}]},
    {items:[{...item(105),measureLabel:'adet'}]}]).size).toBe(0);
});
