import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FitNote } from '../../src/components/FitNote';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { USDA_FOODS } from '../../src/data/usda';
import { fits, foodFit } from '../../src/lib/foodFit';
import { format } from '../../src/lib/i18n';
import { computeTargets } from '../../src/lib/nutrition';
import { describePortion, makeItem, measureName, oneMeasure } from '../../src/lib/portions';
import { buildReport, monthPeriod, weekPeriod } from '../../src/lib/report';
import { suggestMeals } from '../../src/lib/suggestions';
import type { Food, Profile } from '../../src/lib/types';
import { EN } from '../../src/locales/en';

// Tüm veriler sentetiktir.
const foods = new Map<string, Food>([...CATALOG_BY_ID, ...USDA_FOODS.map((f) => [f.id, f] as const)]);
const profile = (o: Partial<Profile>): Profile => ({
  id: 'me', age: 34, sex: 'female', heightCm: 165, weightKg: 68, activity: 'light', goal: 'maintain', pace: 0.25,
  eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false }, targetsMode: 'auto',
  water: { goalMl: 2000, source: 'self' }, vegetarian: false, allergens: [], pantry: [], createdAt: 1, updatedAt: 1, ...o,
});
/** Beslenme biçimi ve alerjeni bilinmeyen yemek */
const plain: Food = { id: 'fdc-1', name: 'Peanut bar', category: 'ana_yemek', per100: { kcal: 400, protein: 10, carb: 40, fat: 20 }, measures: [], vegetarian: false, allergensPartial: true, source: 'usda' };
const note = (food: Food, p: Profile) => renderToStaticMarkup(createElement(FitNote, { food, profile: p })).replace(/<[^>]+>/g, '');

describe('H-02: alerjen bilgisinin eksik olduğu gizlenmez', () => {
  it('beslenme biçimi uyarısıyla birlikte yazılır', () => {
    const vegan = profile({ diet: 'vegan', allergens: ['yer_fistigi'] });
    expect(foodFit(plain, vegan)).toMatchObject({ diet: 'Vegan olduğu işaretlenmemiş', unknown: 'Alerjen bilgisi yok' });
    expect(note(plain, vegan)).toBe('Vegan olduğu işaretlenmemiş. Alerjen bilgisi yok');
    expect(note({ ...plain, diet: 'et' }, vegan)).toBe('Et veya et suyu içerir ya da içerebilir. Alerjen bilgisi yok');
    expect(note({ ...plain, pork: true }, profile({ noPork: true, allergens: ['sut'] }))).toBe('Domuz eti içerir ya da içerebilir. Alerjen bilgisi yok');
    expect(note({ ...plain, diet: 'et' }, profile({ noPork: true, allergens: ['sut'] }))).toBe('Alerjen bilgisi yok. Domuz eti içerip içermediği yazılmamış');
  });
  it('bir alerjeni bulunan üründe ötekilerin bilinmediği de yazılır', () => {
    const milk: Food = { ...plain, allergens: ['sut'] };
    expect(note(milk, profile({ allergens: ['sut', 'yer_fistigi'] }))).toMatch(/^İçerir ya da içerebilir: .+\. Öteki alerjenler bilinmiyor$/);
    expect(note(milk, profile({ allergens: ['sut'] }))).not.toContain('bilinmiyor');
    expect(note({ ...milk, allergensPartial: false }, profile({ allergens: ['sut', 'yer_fistigi'] }))).not.toContain('bilinmiyor');
  });
  it('bilgisi tam yemekte fazladan uyarı yoktur, süzme gevşemez', () => {
    const vegan = profile({ diet: 'vegan', allergens: ['yer_fistigi'] });
    expect(note(foods.get('elma')!, vegan)).toBe('');
    expect(note(foods.get('izgara-kofte')!, vegan)).toBe('Et veya et suyu içerir ya da içerebilir');
    expect(foodFit(plain, profile({ vegetarian: true })).diet).toBe('Vejetaryen olduğu işaretlenmemiş');
    for (const diet of ['balik', 'vejetaryen', 'vegan'] as const) expect(fits(foodFit(plain, profile({ diet })))).toBe(false);
    expect(fits(foodFit(plain, profile({ allergens: ['sut'] })))).toBe(true);
    expect(fits(foodFit({ ...plain, allergens: ['sut'] }, profile({ allergens: ['sut'] })))).toBe(false);
  });
});

describe('H-04: rapor yalnız bitmiş günlerden', () => {
  const today = '2026-12-02';
  const water = (date: string, ml: number) => ({ id: date, date, time: '10:00', ml, createdAt: 1 });
  const weight = (date: string, kg: number) => ({ date, kg, createdAt: 1, updatedAt: 1 });
  const meal = (date: string, id: string) => ({ id: date, date, time: '12:00', type: 'ogle' as const, items: [makeItem(foods.get(id)!, 'gram', 100)], createdAt: 1, updatedAt: 1 });
  it.each([{ ...weekPeriod(today), weighed: 3 }, { ...monthPeriod(today), weighed: 2 }])('$kind: ileri tarihli su, öğün ve kilo katılmaz', ({ weighed, ...period }) => {
    const r = buildReport({
      period, today,
      meals: [meal('2026-12-01', 'elma'), meal('2026-12-04', 'baklava')],
      water: [water('2026-12-01', 1000), water(today, 300), water('2026-12-04', 200), water('2026-12-05', 300)],
      weights: [...['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', today].map((d) => weight(d, 70)), weight('2026-12-04', 90)],
    });
    expect(r).toMatchObject({ waterAvg: 1000, waterDays: 1, countedDays: 1, weightCount: weighed, weight: { first: 70, last: 70 } });
    expect(r.avg.kcal).toBeCloseTo(foods.get('elma')!.per100.kcal, 5);
    expect(r.topFoods.map((f) => f.foodId)).toEqual(['elma']);
    expect(r.byMeal).toHaveLength(1);
    expect(r.days.filter((d) => d.date > today).every((d) => !d.logged && d.water === 0 && d.n.kcal === 0)).toBe(true);
  });
});

describe('H-05: kilo sınırının uçları', () => {
  it.each([20, 24, 351, 400])('%i kg ile hedef hesabı anlamlı kalır', (weightKg) => {
    for (const sex of ['female', 'male', 'unspecified'] as const)
      for (const goal of ['lose', 'maintain'] as const)
        for (const [age, heightCm] of [[18, 250], [34, 165], [120, 100]]) {
          const r = computeTargets(profile({ weightKg, sex, goal, pace: 0.5, age, heightCm, activity: 'light' }));
          const { kcal, protein, carb, fat } = r.targets!;
          expect([kcal, protein, carb, fat].every((n) => Number.isFinite(n) && n > 0), `${sex} ${goal} ${age} ${heightCm}`).toBe(true);
          expect(Math.abs(protein * 4 + carb * 4 + fat * 9 - kcal) / kcal).toBeLessThan(0.05);
          expect(kcal).toBeGreaterThanOrEqual({ female: 1200, male: 1500, unspecified: 1350 }[sex]);
        }
  });
});

describe('H-06: gram bir kez yazılır', () => {
  const m = (label: string, grams: number) => ({ label, grams });
  it('ölçü satırı', () => {
    expect(oneMeasure(m('paket (57 g)', 57))).toBe('1 paket (57 g)');
    expect(oneMeasure(m('kutu (330 ml)', 330))).toBe('1 kutu (330 ml, 330 g)');
    expect(oneMeasure(m('porsiyon (6 adet)', 180))).toBe('1 porsiyon (6 adet, 180 g)');
    expect(oneMeasure(m('kase', 250))).toBe('1 kase (250 g)');
    expect(measureName('teaspoon (5 g)')).toBe('teaspoon');
    expect(measureName('kutu (330 ml)')).toBe('kutu (330 ml)');
  });
  it('kalemin porsiyonu; hiçbir yerleşik yemekte iki kez gram yok', () => {
    const q = (label: string, grams: number, quantity: number) => describePortion({ measureLabel: label, measureGrams: grams, quantity, grams: grams * quantity });
    expect(q('paket (57 g)', 57, 1)).toBe('1 paket (57 g)');
    expect(q('paket (57 g)', 57, 2)).toBe('2 paket (114 g)');
    for (const f of foods.values())
      for (const [i, x] of f.measures.entries())
        for (const s of [oneMeasure(x), describePortion(makeItem(f, i, 1))]) expect(s.match(/\d g\b/g), `${f.id}: ${s}`).toHaveLength(1);
  });
});

describe('Ş-01: yeme bozukluğu öyküsünde öğün küçültülmez', () => {
  const base = { now: new Date(2026, 11, 1, 19, 0), targets: { kcal: 1800, protein: 80, carb: 220, fat: 60 }, pantry: [], allergens: [], vegetarian: false, foods, eaten: [] };
  it('hedef dolsa da hafif seçenek yerine tipik porsiyon gelir', () => {
    for (const kcal of [1500, 1700, 2600]) {
      const r = suggestMeals({ ...base, consumed: { kcal, protein: 40, carb: 100, fat: 40 }, neverLight: true });
      expect(r).toMatchObject({ mode: 'no-target', mealType: 'aksam' });
      expect(r.budget).toBeUndefined();
      expect(r.suggestions.every((s) => s.scale === 1)).toBe(true);
    }
    expect(suggestMeals({ ...base, consumed: { kcal: 900, protein: 40, carb: 100, fat: 40 }, neverLight: true }).mode).toBe('fit');
    expect(suggestMeals({ ...base, consumed: { kcal: 1700, protein: 40, carb: 100, fat: 40 } }).mode).toBe('light');
  });
});

describe('Ş-04: İngilizce tekil ve çoğul', () => {
  const en = (key: string, ...args: (string | number)[]) => format(EN[key], args);
  it('sayı 1 ise tekil', () => {
    expect(en('Günlük enerji grafiği, {0} ile {1} arası. {2} günde kayıt var{3}.', 'a', 'b', 1, '')).toBe('Daily energy chart, a to b. 1 day has entries.');
    expect(en('Günlük enerji grafiği, {0} ile {1} arası. {2} günde kayıt var{3}.', 'a', 'b', 3, '')).toBe('Daily energy chart, a to b. 3 days have entries.');
    expect(en('{0} kalem', 1)).toBe('1 item');
    expect(en('{0} kalem', '21')).toBe('21 items');
    expect(en('{0} kayıt iki yerde farklı; son düzenlenen kalır.', 1)).toBe('1 entry differs in the two places; the one edited last stays.');
  });
  it('sayının ardından çoğul ad düz yazılmaz', () => {
    // Sabit sınırlar ve hep birden büyük sayılar
    const fixed = /up to \{0\}|at least \{0\} (characters|entries in the last)|^\{0\} days$|About \{0\} minutes|photos a month|^Add \{0\} |^Estimated|litres|kilocalories|\{0\} g is/;
    expect(Object.values(EN).filter((v) => /\{\d\} (?:[a-z]+ ){0,2}[a-z]+s\b/.test(v) && !fixed.test(v) && !/\{\d\} (?:is|was|yes)\b/.test(v))).toEqual([]);
  });
});
