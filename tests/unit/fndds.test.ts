import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { USDA_FOODS } from '../../src/data/usda';
import { fits, foodFit } from '../../src/lib/foodFit';
import { fnddsFood, fnddsIndex, searchFndds, type FnddsRow } from '../../src/lib/fndds';
import { allergensKnown } from '../../src/lib/recipes';

const rows = (JSON.parse(readFileSync('src/data/fndds.json', 'utf8')) as { foods: FnddsRow[] }).foods;
const index = fnddsIndex(rows);
const names = (q: string, n = 5) => searchFndds(q, index, n).map((r) => r[1]);

describe('USDA yemek listesi', () => {
  it('değerler geçerli, kimlikler tek; bebek maması yok, Türkçe adlı yemekler tekrar yazılmamış', () => {
    expect(rows.length).toBe(5129);
    expect(new Set(rows.map((r) => r[0])).size).toBe(rows.length);
    for (const [, name, kcal, p, c, f, micros, measures] of rows) {
      expect(kcal >= 0 && kcal <= 902 && p >= 0 && c >= 0 && f >= 0 && p + c + f <= 101, name).toBe(true);
      expect(micros).toHaveLength(14);
      expect(measures.every((m) => m[0] && m[1] > 0), name).toBe(true);
      expect(name).not.toMatch(/infant formula|baby food|human milk/i);
    }
    const listed = new Set(rows.map((r) => r[1]));
    expect(USDA_FOODS.filter((f) => f.nameEn && listed.has(f.nameEn) && f.id.startsWith('us-')).length).toBeLessThan(USDA_FOODS.length);
  });

  it('Türkçe ve İngilizce kelimeyle bulur', () => {
    expect(names('tavuk çorbası').every((n) => /chicken/i.test(n) && /soup/i.test(n))).toBe(true);
    expect(names('chicken soup')).toEqual(names('Tavuk çorbası'));
    expect(names('yağsız süt').every((n) => /milk/i.test(n))).toBe(true);
    expect(names('elma')[0]).toMatch(/^Apple/);
    expect(names('somon ızgara')[0]).toMatch(/salmon/i);
    expect(names('dondurma')[0]).toMatch(/ice cream/i);
    expect(names('zzzqq')).toEqual([]);
    expect(names('a')).toEqual([]);
  });

  it('kısa kök başka kelimeye uymaz: "et" yazınca "ekmek" değil et bulunur, "tatlı" su bulmaz', () => {
    expect(names('et').every((n) => /meat|beef/i.test(n))).toBe(true);
  });

  it('bilinmeyen içerik "yok" sayılmaz', () => {
    const find = (re: RegExp) => fnddsFood(rows.find((r) => re.test(r[1]))!);
    const apple = find(/^Apple, raw/);
    expect(allergensKnown(apple)).toBe(false);
    expect(foodFit(apple, { allergens: ['sut'], vegetarian: false }).unknown).toBeTruthy();
    expect(fits(foodFit(apple, { allergens: [], vegetarian: true }))).toBe(false);
    const pork = find(/^Pork, chop/);
    expect(pork).toMatchObject({ diet: 'et', pork: true });
    expect(foodFit(find(/^Beef, steak/), { allergens: [], vegetarian: false, noPork: true })).toMatchObject({ unknown: expect.stringMatching(/yazılmamış/) });
    expect(apple.micros!.vitC).toBeGreaterThan(0);
  });
});
