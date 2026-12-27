import { describe, expect, it } from 'vitest';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { mealTypeForTime, suggestMeals, type SuggestionInput } from '../../src/lib/suggestions';

const base = (over: Partial<SuggestionInput> = {}): SuggestionInput => ({
  now: new Date(2026, 10, 30, 13, 0),
  targets: { kcal: 2000, protein: 90, carb: 240, fat: 67 },
  hasMacroTargets: true,
  consumed: { kcal: 500, protein: 20, carb: 60, fat: 20 },
  vegetarian: false,
  allergens: [],
  pantry: [],
  foods: CATALOG_BY_ID,
  ...over,
});

describe('öğün saati', () => {
  it.each([
    [8, 'kahvalti'],
    [13, 'ogle'],
    [16, 'ara'],
    [19, 'aksam'],
    [23, 'ara'],
  ] as const)('%i:00 → %s', (h, t) => {
    expect(mealTypeForTime(new Date(2026, 10, 30, h, 0))).toBe(t);
  });
});

describe('öğün önerileri', () => {
  it('2–3 öneri verir ve her birinin porsiyonu ve değeri vardır', () => {
    const r = suggestMeals(base());
    expect(r.mode).toBe('fit');
    expect(r.suggestions.length).toBeGreaterThanOrEqual(2);
    expect(r.suggestions.length).toBeLessThanOrEqual(3);
    for (const s of r.suggestions) {
      expect(s.items.length).toBeGreaterThan(0);
      expect(s.nutrients.kcal).toBeGreaterThan(0);
      expect(s.template.mealTypes).toContain('ogle');
    }
  });

  it('öneriler kalan enerjiye göre ölçeklenir', () => {
    const r = suggestMeals(base());
    // öğle payı: 1500 × 0,45 = 675
    expect(r.budget).toBeCloseTo(675, 0);
    for (const s of r.suggestions) expect(s.nutrients.kcal).toBeLessThan(1100);
  });

  it('bildirilen alerjenleri içeren önerileri çıkarır', () => {
    const r = suggestMeals(base({ allergens: ['gluten', 'sut'] }));
    for (const s of r.suggestions) {
      for (const it of s.items) {
        const f = CATALOG_BY_ID.get(it.foodId)!;
        expect(f.allergens ?? []).not.toContain('gluten');
        expect(f.allergens ?? []).not.toContain('sut');
      }
    }
  });

  it('vejetaryen tercihte et ve balık önermez', () => {
    const r = suggestMeals(base({ vegetarian: true, now: new Date(2026, 10, 30, 19, 0) }));
    expect(r.suggestions.length).toBeGreaterThan(0);
    for (const s of r.suggestions) for (const it of s.items) expect(CATALOG_BY_ID.get(it.foodId)!.vegetarian).toBe(true);
  });

  it('evdeki malzemeyle eşleşen öneriyi öne alır', () => {
    const r = suggestMeals(base({ pantry: ['mercimek'] }));
    expect(r.suggestions[0].pantryMatches).toContain('mercimek');
  });

  it('hedef aşıldığında yalnız hafif seçenek sunar, telafi veya öğün atlama önermez', () => {
    const r = suggestMeals(base({ consumed: { kcal: 2300, protein: 100, carb: 250, fat: 90 }, eaten: ['ogle'] }));
    expect(r.mode).toBe('light');
    expect(r.mealType).toBe('ara');
    for (const s of r.suggestions) expect(s.nutrients.kcal).toBeLessThan(350);
  });

  it('hedef yoksa ölçeklemeden tipik porsiyon önerir', () => {
    const r = suggestMeals(base({ targets: undefined, hasMacroTargets: false }));
    expect(r.mode).toBe('no-target');
    expect(r.budget).toBeUndefined();
    for (const s of r.suggestions) expect(s.scale).toBe(1);
  });
});
