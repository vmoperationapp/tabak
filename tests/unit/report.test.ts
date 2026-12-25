import { describe, expect, it } from 'vitest';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { csvText, mealsToCsv } from '../../src/lib/csv';
import { itemMicros, microReference, sumMicros } from '../../src/lib/micros';
import { makeItem } from '../../src/lib/portions';
import { buildReport, monthPeriod, shiftPeriod, weekPeriod } from '../../src/lib/report';
import type { Food, Meal, MealItem, MealType } from '../../src/lib/types';

const withGrams = (i: MealItem, grams: number): MealItem => ({ ...i, grams, quantity: grams });
const item = (id: string, grams: number): MealItem => withGrams(makeItem(CATALOG_BY_ID.get(id)!, 0, 1), grams);
const meal = (date: string, type: MealType, items: MealItem[], time = '12:00'): Meal => ({ id: `${date}-${type}`, date, time, type, items, createdAt: 1, updatedAt: 1 });
const per100 = (id: string) => CATALOG_BY_ID.get(id)!.per100.kcal;

describe('rapor dönemi', () => {
  it('hafta pazartesi başlar, pazar biter', () => {
    expect(weekPeriod('2026-12-06')).toMatchObject({ from: '2026-11-30', to: '2026-12-06' });
    expect(weekPeriod('2026-11-30')).toMatchObject({ from: '2026-11-30', to: '2026-12-06' });
  });
  it('ay sonu ve artık yıl doğrudur; önceki/sonraki dönem ayı atlamaz', () => {
    expect(monthPeriod('2028-02-10')).toMatchObject({ from: '2028-02-01', to: '2028-02-29' });
    expect(shiftPeriod(monthPeriod('2026-03-31'), -1)).toMatchObject({ from: '2026-02-01', to: '2026-02-28' });
    expect(shiftPeriod(monthPeriod('2026-12-01'), 1)).toMatchObject({ from: '2027-01-01', to: '2027-01-31' });
  });
});

describe('rapor', () => {
  const period = weekPeriod('2026-12-02');
  const meals = [
    meal('2026-11-30', 'ogle', [item('elma', 200)]),
    meal('2026-12-01', 'ogle', [item('elma', 100), item('muz', 100)]),
    meal('2026-12-02', 'ogle', [item('muz', 1000)]), // bugün: bitmemiş gün
    meal('2026-12-08', 'ogle', [item('muz', 1000)]), // dönem dışı
  ];

  it('ortalama yalnız kayıtlı ve bitmiş günlerden hesaplanır', () => {
    const r = buildReport({ period, today: '2026-12-02', meals, water: [{ id: 'a', date: '2026-12-01', time: '10:00', ml: 1000, createdAt: 1 }, { id: 'b', date: '2026-12-02', time: '10:00', ml: 200, createdAt: 1 }], weights: [] });
    expect(r.countedDays).toBe(2);
    expect(r.avg.kcal).toBeCloseTo((3 * per100('elma') + per100('muz')) / 2, 5);
    expect(r.days).toHaveLength(7);
    expect(r.waterAvg).toBe(1000);
    expect(r.topFoods[0]).toMatchObject({ foodId: 'elma', times: 2 });
    expect(r.byMeal.reduce((s, m) => s + m.share, 0)).toBeCloseTo(1, 5);
    const m = r.macroShare!;
    expect(m.protein + m.carb + m.fat).toBeCloseTo(1, 5);
    expect(r.weight).toBeNull();
  });
  it('tek kayıt bugünse onu gösterir; hiç kayıt yoksa sıfıra bölmez', () => {
    expect(buildReport({ period, today: '2026-12-02', meals: [meals[2]], water: [], weights: [] }).countedDays).toBe(1);
    const empty = buildReport({ period, today: '2026-12-02', meals: [], water: [], weights: [] });
    expect(empty).toMatchObject({ countedDays: 0, macroShare: null, waterAvg: null, topFoods: [] });
    expect(empty.avg.kcal).toBe(0);
  });
});

describe('vitamin ve mineraller', () => {
  it('verisi olmayan yemek 0 sayılmaz, kapsama oranı düşer', () => {
    const known = item('elma', 100);
    const unknownFood: Food = { id: 'ozel-x', name: 'Deneme', category: 'ana_yemek', per100: { kcal: per100('elma'), protein: 0, carb: 13, fat: 0 }, measures: [{ label: 'porsiyon', grams: 100 }], vegetarian: true, source: 'ozel' };
    const r = sumMicros([known, makeItem(unknownFood, 0, 1)]);
    expect(itemMicros(known)?.vitC).toBeGreaterThan(0);
    expect(r.vitC.amount).toBeCloseTo(itemMicros(known)!.vitC!, 5);
    expect(r.vitC.coverage).toBeCloseTo(0.5, 5);
  });
  it('referans değerleri yaş ve cinsiyete göredir, riskli durumda gösterilmez', () => {
    const e = { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false };
    expect(microReference('iron', { age: 30, sex: 'female', eligibility: e })).toBe(16);
    expect(microReference('iron', { age: 55, sex: 'female', eligibility: e })).toBe(11);
    expect(microReference('calcium', { age: 20, sex: 'male', eligibility: e })).toBe(1000);
    expect(microReference('iron', { age: 30, sex: 'female', eligibility: { ...e, pregnantOrBreastfeeding: true } })).toBeUndefined();
    expect(microReference('fiber', { age: 16, sex: 'male', eligibility: e })).toBeUndefined();
    expect(microReference('fiber', null)).toBeUndefined();
  });
});

describe('CSV', () => {
  it('formül gibi başlayan metni etkisizleştirir, ayırıcı ve tırnağı kaçar', () => {
    expect(csvText('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvText('a;b')).toBe('"a;b"');
    expect(csvText('Mercimek çorbası')).toBe('Mercimek çorbası');
  });
  it('her satırda başlıkla aynı sayıda sütun, ondalık virgül ve BOM vardır', () => {
    const csv = mealsToCsv([meal('2026-12-01', 'ogle', [item('elma', 150)]), meal('2026-11-30', 'aksam', [item('muz', 120)])]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(new Set(lines.map((l) => l.split(';').length)).size).toBe(1);
    expect(lines[1].startsWith('2026-11-30;12:00;Akşam;')).toBe(true);
    expect(lines[2]).toContain(';150,0;');
  });
});
