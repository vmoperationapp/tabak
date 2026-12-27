import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { USDA_FOODS } from '../../src/data/usda';
import { fmtKg, heightFields, heightFromFields, kgFromUnit, kgInUnit } from '../../src/lib/format';
import { computeTargets, KCAL_FLOOR, looksWrong } from '../../src/lib/nutrition';
import { autoPlan, planDates } from '../../src/lib/plan';
import { mealNutrients } from '../../src/lib/portions';
import { suggestMeals, type SuggestionInput } from '../../src/lib/suggestions';
import type { MealType, Profile, Sex } from '../../src/lib/types';
import { weightsFromCsv } from '../../src/lib/weightImport';

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: 'me', age: 35, sex: 'female', heightCm: 165, weightKg: 70, activity: 'light', goal: 'maintain', pace: 0.5,
  eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false },
  targetsMode: 'auto', water: { goalMl: 2000, source: 'self' }, vegetarian: false, allergens: [], pantry: [], createdAt: 0, updatedAt: 0, ...over,
});
const foods = new Map([...CATALOG, ...USDA_FOODS].map((f) => [f.id, f]));

describe('otomatik hedefin alt sınırı', () => {
  it('hiçbir yetişkin profilinde, korumada ya da kilo vermede, alt sınırın altına inmez', () => {
    const low: string[] = [];
    for (const sex of ['female', 'male', 'unspecified'] as Sex[])
      for (const goal of ['maintain', 'lose'] as const)
        for (const pace of [0.25, 0.5] as const)
          for (let age = 18; age <= 120; age += 6)
            for (let heightCm = 100; heightCm <= 200; heightCm += 10)
              for (let weightKg = 25; weightKg <= 145; weightKg += 10) {
                const r = computeTargets(profile({ sex, goal, pace, age, heightCm, weightKg, activity: 'sedentary' }));
                if (r.targets!.kcal < KCAL_FLOOR[sex]) low.push(`${sex} ${goal} ${age}y ${heightCm}cm ${weightKg}kg → ${r.targets!.kcal}`);
              }
    expect(low).toEqual([]);
  });

  it('korumada sınırda durunca tek cümleyle söyler; makrolar yeni hedefe göre hesaplanır', () => {
    const r = computeTargets(profile({ age: 85, heightCm: 150, weightKg: 45, activity: 'sedentary' }));
    expect(r.targets!.kcal).toBe(1200);
    expect(r.notes).toEqual(['Hedef, günlük 1.200 kcal alt sınırında tutuldu.']);
    expect(r.targets!.protein * 4 + r.targets!.carb * 4 + r.targets!.fat * 9).toBeGreaterThan(1180);
  });

  it('kilo vermek isteyip sınırda kalana uzman önerilir', () => {
    const r = computeTargets(profile({ goal: 'lose', age: 80, heightCm: 152, weightKg: 50, activity: 'sedentary' }));
    expect(r.targets!.kcal).toBe(1200);
    expect(r.details!.appliedDeficit).toBe(0);
    expect(r.notes).toHaveLength(1);
    expect(r.notes[0]).toMatch(/sağlık uzmanına danışın/);
  });

  it.each(['maintain', 'lose'] as const)('VKİ 18,5’in altındaysa %s hedefinde de not vardır, açık yoktur', (goal) => {
    const r = computeTargets(profile({ goal, heightCm: 170, weightKg: 48 }));
    expect(r.details!.appliedDeficit).toBe(0);
    expect(r.notes.join(' ')).toMatch(/18,5’in altında/);
    expect(r.notes.join(' ')).toMatch(/sağlık uzmanına danışın/);
  });

  it('sıradan profilde not yoktur', () => expect(computeTargets(profile()).notes).toEqual([]));

  it('elle hedefte not yalnız riskli profilde vardır', () => {
    const manual = { targetsMode: 'manual' as const, manual: { kcal: 1200 } };
    expect(computeTargets(profile(manual)).notes).toEqual([]);
    const risky = computeTargets(profile({ ...manual, eligibility: { pregnantOrBreastfeeding: true, eatingDisorderHistory: false, medicalDiet: false } }));
    expect(risky.targets!.kcal).toBe(1200);
    expect(risky.notes.join(' ')).toMatch(/uzman/);
  });
});

describe('olası olmayan boy ve kilo', () => {
  it.each([
    [70, 165, false], [170, 170, true], [150, 160, true], [48, 170, false], [25, 180, true], [110, 175, false], [18, 110, false],
  ])('%i kg, %i cm', (kg, cm, wrong) => expect(looksWrong(kg, cm)).toBe(wrong));
});

describe('ABD birimleri', () => {
  it('kilo: girilen değer aynen geri görünür', () => {
    for (let lb = 60; lb < 500; lb += 0.1) {
      const typed = Math.round(lb * 10) / 10;
      expect(Math.round(kgInUnit(kgFromUnit(typed, 'us'), 'us') * 10) / 10).toBe(typed);
    }
    expect(kgFromUnit(72.44, 'metric')).toBe(72.4);
    expect(fmtKg(69.85, 'us')).toMatch(/^154 lb$/);
    expect(fmtKg(69.85)).toMatch(/^69,9 kg$/);
  });
  it('boy: ayak ve inç gidiş dönüşte değişmez', () => {
    for (let ft = 3; ft < 8; ft++) for (let inch = 0; inch < 12; inch++) expect(heightFields(heightFromFields([String(ft), String(inch)], 'us'), 'us')).toEqual([String(ft), String(inch)]);
    expect(heightFields(182.8, 'us')).toEqual(['6', '0']);
    expect(heightFromFields(['5', ''], 'us')).toBeCloseTo(152.4, 5);
    expect(heightFromFields(['', '7'], 'us')).toBeNaN();
    expect(heightFromFields(['5', '14'], 'us')).toBeNaN();
    expect(heightFields(168, 'metric')).toEqual(['168', '']);
  });
});

describe('haftalık planın gün toplamı', () => {
  const days = (types: MealType[], kcalTarget: number) => {
    const dates = planDates('2026-12-28');
    let n = 0;
    const random = () => (n = (n * 16807 + 11) % 2147483647) / 2147483647;
    const plan = autoPlan({ dates, types, existing: [], kcalTarget, vegetarian: false, allergens: [], pantry: [], foods, random });
    return dates.map((d) => plan.filter((p) => p.date === d).reduce((s, p) => s + mealNutrients(p).kcal, 0));
  };
  const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

  it.each([1200, 1500, 1800])('üç ana öğün planlanınca ortalama %i kcal hedefe yakındır', (k) => {
    expect(Math.abs(avg(days(['kahvalti', 'ogle', 'aksam'], k)) / k - 1)).toBeLessThan(0.05);
  });
  it('ara öğün de planlanınca gün hedefi aşmaz', () => {
    expect(avg(days(['kahvalti', 'ogle', 'aksam', 'ara'], 1800)) / 1800).toBeLessThan(1.05);
  });
  it('tek öğün planlayanın payı büyümez', () => {
    expect(avg(days(['ogle'], 1800)) / 1800).toBeCloseTo(0.33, 1);
    expect(avg(days(['ogle'], 1800))).toBeLessThan(1800 * 0.36);
  });
  it('günün öteki öğünleri önceden planlandıysa da tamamlanır', () => {
    const date = '2026-12-28';
    const input = { dates: [date], kcalTarget: 1800, vegetarian: false, allergens: [], pantry: [], foods, random: () => 0.5 };
    const rest = autoPlan({ ...input, types: ['kahvalti', 'ogle'], existing: [] });
    const [alone] = autoPlan({ ...input, types: ['aksam'], existing: [] });
    const [completed] = autoPlan({ ...input, types: ['aksam'], existing: rest });
    expect(mealNutrients(completed).kcal).toBeGreaterThanOrEqual(mealNutrients(alone).kcal);
  });
});

describe('hedef dolduğunda öneri', () => {
  const input = (h: number, over: Partial<SuggestionInput> = {}): SuggestionInput => ({
    now: new Date(2026, 11, 28, h, 10), targets: { kcal: 1800, protein: 80, carb: 220, fat: 60 }, hasMacroTargets: true,
    consumed: { kcal: 1900, protein: 80, carb: 200, fat: 70 }, vegetarian: false, allergens: [], pantry: [], foods, ...over,
  });
  it('yenmemiş akşam yemeğinin yerine atıştırmalık önermez', () => {
    const r = suggestMeals(input(19, { eaten: ['ogle'] }));
    expect(r).toMatchObject({ mode: 'light', mealType: 'aksam' });
    expect(r.suggestions.length).toBeGreaterThan(1);
    for (const s of r.suggestions) {
      expect(s.template.mealTypes).toContain('aksam');
      expect(s.nutrients.kcal).toBeGreaterThanOrEqual(200);
      expect(s.nutrients.kcal).toBeLessThan(450);
    }
  });
  it('o öğün yendiyse ya da öğün saati değilse hafif ara öğün önerir', () => {
    expect(suggestMeals(input(19, { eaten: ['ogle', 'aksam'] })).mealType).toBe('ara');
    expect(suggestMeals(input(16, { eaten: ['ogle'] })).mealType).toBe('ara');
  });
});

describe('kilo dosyası (CSV)', () => {
  const read = (text: string, order?: 'dmy' | 'mdy') => weightsFromCsv(text, { order });
  const kg = (text: string, order?: 'dmy' | 'mdy') => read(text, order).rows.map((r) => [r.date, r.kg]);

  it.each([
    ['başlıkta lb', 'Date,Weight (lb)\n2026-12-10,154.3\n'],
    ['başlıkta lbs', 'Date;Weight lbs\n2026-12-10;154.3\n'],
    ['başlıkta pounds', '"Date","Weight (Pounds)"\n"2026-12-10","154.3"\n'],
    ['hücrede lb', 'Date,Weight\n2026-12-10,154.3 lb\n'],
    ['birim sütunu', 'Date,Weight,Unit\n2026-12-10,154.3,lbs\n'],
    ['üstteki açıklama satırı', '#Version: 6\n#Units: lb\n#date;weight;fat\n2026-12-10T07:00:00;154.3;20\n'],
  ])('%s: libre kiloya çevrilir', (_n, text) => expect(kg(text)).toEqual([['2026-12-10', 70]]));

  it('birim yazmıyorsa kg sayılır; ABD birimi seçiliyse libre', () => {
    expect(kg('Date,Weight\n2026-12-10,80.4\n')).toEqual([['2026-12-10', 80.4]]);
    expect(weightsFromCsv('Date,Weight\n2026-12-10,154.3\n', { unit: 'us' }).rows[0].kg).toBe(69.99);
    expect(weightsFromCsv('Date,Weight (kg)\n2026-12-10,80.4\n', { unit: 'us' }).rows[0].kg).toBe(80.4);
  });

  it('tırnak içindeki ondalık virgül ve ayırıcı bozulmaz', () => {
    expect(kg('Tarih,Kilo\n2026-12-10,"80,4"\n2026-12-11,"80,1"\n')).toEqual([['2026-12-10', 80.4], ['2026-12-11', 80.1]]);
    expect(kg('Tarih,Not,Kilo\n2026-12-10,"kahvaltı; sonra","80,4"\n')).toEqual([['2026-12-10', 80.4]]);
    expect(kg('Tarih,Kilo\n2026-12-10,80,4\n')).toEqual([['2026-12-10', 80.4]]);
  });

  it.each([
    ['yağ kütlesi önde', 'Date,Fat mass (kg),Weight (kg)\n2026-12-10,22.5,80.4\n'],
    ['boy ve hedef önde', 'Tarih;Boy;Hedef kilo;Kilo\n10.12.2026;168;60;80,4\n'],
    ['BMI önde', 'date,bmi,weight\n2026-12-10,27.1,80.4\n'],
    ['kas ve su yüzdesi', 'Tarih;Kas ağırlığı;Vücut suyu;Vücut ağırlığı\n10.12.2026;55;50;80,4\n'],
  ])('%s: doğru sütun okunur', (_n, text) => expect(kg(text)).toEqual([['2026-12-10', 80.4]]));

  it('kilo hücresi boşsa öteki sütundan değer uydurmaz', () => {
    expect(read('Date,Weight (kg),Fat mass (kg)\n2026-12-10,,22.5\n2026-12-11,80,22\n')).toMatchObject({ rows: [{ date: '2026-12-11', kg: 80 }], skipped: 1 });
  });

  it('gün ve ay sırası dosyadan anlaşılıyorsa sormaz', () => {
    expect(read('Date,Weight\n12/25/2026,80\n12/3/2026,81\n')).toEqual({ skipped: 0, rows: [{ date: '2026-12-03', kg: 81 }, { date: '2026-12-25', kg: 80 }] });
    expect(read('Tarih,Kilo\n25/12/2026,80\n3/12/2026,81\n')).toEqual({ skipped: 0, rows: [{ date: '2026-12-03', kg: 81 }, { date: '2026-12-25', kg: 80 }] });
    expect(read('Tarih;Kilo\n03.12.2026;81\n')).toEqual({ skipped: 0, rows: [{ date: '2026-12-03', kg: 81 }] });
  });

  it('anlaşılmıyorsa sorulur ve yanıta göre okunur', () => {
    const text = 'Date,Weight\n3/4/2026,80\n3/5/26,81\n';
    expect(read(text).ambiguous).toBe(true);
    expect(kg(text, 'mdy')).toEqual([['2026-03-04', 80], ['2026-03-05', 81]]);
    expect(kg(text, 'dmy')).toEqual([['2026-04-03', 80], ['2026-05-03', 81]]);
  });

  it('aynı günün son saatli ölçümü kalır, sıra ters olsa da', () => {
    expect(kg('Date,Weight (kg)\n2026-12-10 21:00:00,81\n2026-12-10 07:00:00,80\n')).toEqual([['2026-12-10', 81]]);
  });
});
