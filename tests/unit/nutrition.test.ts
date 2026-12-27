import { describe, expect, it } from 'vitest';
import { bmrMifflin, computeTargets, macroSplit, KCAL_FLOOR } from '../../src/lib/nutrition';
import type { Profile } from '../../src/lib/types';

const base: Profile = {
  id: 'me',
  age: 35,
  sex: 'female',
  heightCm: 165,
  weightKg: 70,
  activity: 'light',
  goal: 'maintain',
  pace: 0.5,
  eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false },
  targetsMode: 'auto',
  water: { goalMl: 2000, source: 'self' },
  vegetarian: false,
  allergens: [],
  pantry: [],
  createdAt: 0,
  updatedAt: 0,
};

describe('Mifflin–St Jeor', () => {
  it('kadın için yayımlanmış denklemi uygular', () => {
    // 10*70 + 6.25*165 - 5*35 - 161
    expect(bmrMifflin(base)).toBeCloseTo(1395.25, 2);
  });
  it('erkek için +5 sabitini kullanır', () => {
    expect(bmrMifflin({ ...base, sex: 'male', weightKg: 80, heightCm: 180, age: 30 })).toBeCloseTo(800 + 1125 - 150 + 5, 2);
  });
  it('cinsiyet belirtilmezse iki sabitin ortalamasını (-78) kullanır', () => {
    expect(bmrMifflin({ ...base, sex: 'unspecified' })).toBeCloseTo(1395.25 + 161 - 78, 2);
  });
});

describe('hedefler', () => {
  it('koruma hedefi = BMH × aktivite katsayısı (10 kcal yuvarlama)', () => {
    const r = computeTargets(base);
    expect(r.mode).toBe('auto');
    expect(r.targets!.kcal).toBe(Math.round((1395.25 * 1.375) / 10) * 10);
    expect(r.details!.appliedDeficit).toBe(0);
  });

  it('0,5 kg/hafta için ~550 kcal açık uygular', () => {
    const r = computeTargets({ ...base, goal: 'lose', weightKg: 90, activity: 'moderate' });
    const tdee = r.details!.tdee;
    expect(r.details!.appliedDeficit).toBeCloseTo(550, 0);
    expect(r.targets!.kcal).toBe(Math.round((tdee - 550) / 10) * 10);
  });

  it('0,25 kg/hafta için ~275 kcal açık uygular', () => {
    const r = computeTargets({ ...base, goal: 'lose', pace: 0.25, weightKg: 90, activity: 'moderate' });
    expect(r.details!.appliedDeficit).toBeCloseTo(275, 0);
  });

  it('açık toplam harcamanın %25 sınırını geçmez', () => {
    const r = computeTargets({ ...base, goal: 'lose', pace: 0.5, weightKg: 60, heightCm: 158, activity: 'sedentary', sex: 'male', age: 60 });
    expect(r.details!.appliedDeficit).toBeLessThanOrEqual(r.details!.tdee * 0.25 + 0.001);
  });

  it('açık uygulanınca hedef kadınlarda 1200 kcal altına inmez', () => {
    // BMH 1189, TEH ≈ 1427; 550 açık 1200 altına indireceği için açık küçültülür
    const r = computeTargets({ ...base, goal: 'lose', weightKg: 60, heightCm: 160, age: 50, activity: 'sedentary' });
    expect(r.targets!.kcal).toBe(KCAL_FLOOR.female);
    expect(r.details!.appliedDeficit).toBeLessThan(r.details!.requestedDeficit);
    expect(r.notes.join(' ')).toMatch(/alt sınır/);
  });

  it('harcama zaten alt sınırın altındaysa açık uygulanmaz', () => {
    const r = computeTargets({ ...base, goal: 'lose', weightKg: 52, heightCm: 152, age: 70, activity: 'sedentary' });
    expect(r.details!.appliedDeficit).toBe(0);
    // Harcama 1.150 kcal; hedef yine de alt sınırda durur
    expect(r.details!.tdee).toBeLessThan(KCAL_FLOOR.female);
    expect(r.targets!.kcal).toBe(KCAL_FLOOR.female);
    expect(r.notes.join(' ')).toMatch(/uzmanına danışın/);
  });

  it('VKİ 18,5 altındaysa zayıflama hedefi üretmez', () => {
    const r = computeTargets({ ...base, goal: 'lose', weightKg: 48, heightCm: 170 });
    expect(r.details!.goal).toBe('maintain');
    expect(r.details!.appliedDeficit).toBe(0);
  });

  it.each([
    ['18 yaş altı', { age: 16 }],
    ['hamilelik/emzirme', { eligibility: { ...base.eligibility, pregnantOrBreastfeeding: true } }],
    ['yeme bozukluğu öyküsü', { eligibility: { ...base.eligibility, eatingDisorderHistory: true } }],
    ['özel tıbbi beslenme', { eligibility: { ...base.eligibility, medicalDiet: true } }],
  ])('%s bildirildiğinde otomatik hedef ve açık üretmez', (_n, patch) => {
    const r = computeTargets({ ...base, goal: 'lose', ...patch } as Profile);
    expect(r.mode).toBe('none');
    expect(r.targets).toBeUndefined();
    expect(r.details).toBeUndefined();
    expect(r.blocked.length).toBe(1);
  });

  it('uzmanın verdiği elle girilen hedef her durumda kullanılabilir', () => {
    const r = computeTargets({ ...base, age: 16, targetsMode: 'manual', manual: { kcal: 2100, protein: 70, carb: 280, fat: 70 } });
    expect(r.mode).toBe('manual');
    expect(r.targets).toEqual({ kcal: 2100, protein: 70, carb: 280, fat: 70 });
    expect(r.hasMacroTargets).toBe(true);
  });

  it('elle girilen hedefte makro yoksa makro hedefi göstermez', () => {
    const r = computeTargets({ ...base, targetsMode: 'manual', manual: { kcal: 1800 } });
    expect(r.hasMacroTargets).toBe(false);
  });
});

describe('makro dağılımı', () => {
  it('enerjiyi korur ve kabul edilen aralıklarda kalır', () => {
    for (const [kcal, kg] of [
      [1500, 60],
      [2000, 80],
      [2600, 120],
      [1300, 45],
    ] as const) {
      const s = macroSplit(kcal, kg, 'lose');
      const total = s.protein * 4 + s.carb * 4 + s.fat * 9;
      expect(Math.abs(total - kcal)).toBeLessThan(15);
      expect((s.protein * 4) / kcal).toBeGreaterThanOrEqual(0.149);
      expect((s.protein * 4) / kcal).toBeLessThanOrEqual(0.301);
      expect((s.fat * 9) / kcal).toBeCloseTo(0.3, 1);
      expect((s.carb * 4) / kcal).toBeGreaterThanOrEqual(0.39);
    }
  });
});
