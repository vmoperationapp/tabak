import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/lib/db';
import { createBackup, deleteAllData, parseBackup, restoreBackup } from '../../src/lib/backup';
import { addMeal, addWater, deleteMeal, mealsForDate, saveCustomFood, saveDayNote, saveProfile, saveWeight, updateMeal } from '../../src/lib/repo';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { asGuess, makeItem, dayNutrients, withMeasure } from '../../src/lib/portions';
import type { Profile } from '../../src/lib/types';

// Sentetik test verisi; gerçek kişiye ait değildir.
const profile: Omit<Profile, 'id' | 'createdAt' | 'updatedAt'> = {
  name: 'Deneme Kullanıcı',
  age: 40,
  sex: 'male',
  heightCm: 178,
  weightKg: 84,
  activity: 'moderate',
  goal: 'lose',
  pace: 0.5,
  eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false },
  targetsMode: 'auto',
  water: { goalMl: 2200, source: 'self' },
  vegetarian: false,
  allergens: ['susam'],
  pantry: ['yumurta'],
};

const food = (id: string) => CATALOG_BY_ID.get(id)!;
const jpeg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]).buffer;

async function seed() {
  await saveProfile(profile);
  await db.photos.add({ id: 'p1', data: jpeg(), mime: 'image/jpeg', width: 10, height: 10, createdAt: 1 });
  await addMeal({ date: '2026-11-29', time: '08:10', type: 'kahvalti', items: [asGuess(makeItem(food('simit'), 0, 1))], photoId: 'p1' });
  await addMeal({ date: '2026-11-30', time: '13:00', type: 'ogle', items: [makeItem(food('mercimek-corbasi'), 0, 1)] });
  await addWater('2026-11-30', 200);
  await saveDayNote({ date: '2026-11-30', bloating: 'hafif', text: 'Sentetik not' });
  await saveWeight('2026-11-30', 83.6);
  await saveCustomFood({ id: 'ozel-1', name: 'Deneme böreği', category: 'hamur_isi', per100: { kcal: 250, protein: 8, carb: 25, fat: 13 }, measures: [{ label: 'dilim', grams: 120 }], vegetarian: true });
}

async function counts() {
  return {
    profile: await db.profile.count(),
    meals: await db.meals.count(),
    photos: await db.photos.count(),
    water: await db.water.count(),
    notes: await db.dayNotes.count(),
    weights: await db.weights.count(),
    foods: await db.foods.count(),
  };
}

beforeEach(async () => {
  await deleteAllData();
});

describe('kayıt düzenleme ve gün toplamları', () => {
  it('düzenleme, başka güne taşıma ve silme ilgili günlerin toplamlarını değiştirir', async () => {
    const m = await addMeal({ date: '2026-11-30', time: '12:00', type: 'ogle', items: [makeItem(food('kuru-fasulye'), 0, 1)] });
    await addMeal({ date: '2026-11-30', time: '19:00', type: 'aksam', items: [makeItem(food('cacik'), 0, 1)] });
    const before = dayNutrients(await mealsForDate('2026-11-30')).kcal;
    expect(before).toBeCloseTo(110 * 2.2 + 45 * 2, 5);

    await updateMeal(m.id, { ...m, items: [withMeasure(m.items[0], m.items[0].measureLabel, m.items[0].measureGrams, 2)] });
    expect(dayNutrients(await mealsForDate('2026-11-30')).kcal).toBeCloseTo(110 * 4.4 + 45 * 2, 5);

    const edited = (await db.meals.get(m.id))!;
    await updateMeal(m.id, { ...edited, date: '2026-11-29' });
    expect(dayNutrients(await mealsForDate('2026-11-30')).kcal).toBeCloseTo(45 * 2, 5);
    expect(dayNutrients(await mealsForDate('2026-11-29')).kcal).toBeCloseTo(110 * 4.4, 5);

    await deleteMeal(m.id);
    expect(await mealsForDate('2026-11-29')).toHaveLength(0);
  });

  it('öğün silinince fotoğrafı da silinir', async () => {
    await db.photos.add({ id: 'px', data: jpeg(), mime: 'image/jpeg', width: 1, height: 1, createdAt: 1 });
    const m = await addMeal({ date: '2026-11-30', time: '12:00', type: 'ogle', items: [], photoId: 'px' });
    await deleteMeal(m.id);
    expect(await db.photos.get('px')).toBeUndefined();
  });

  it('kilo kaydı profil kilosunu en son ölçüme göre günceller', async () => {
    await saveProfile(profile);
    await saveWeight('2026-11-28', 84.2);
    await saveWeight('2026-11-30', 83.4);
    await saveWeight('2026-11-29', 83.9);
    expect((await db.profile.get('me'))!.weightKg).toBe(83.4);
  });
});

describe('yedekleme ve geri yükleme', () => {
  it('fotoğraflı tam yedek → tümünü sil → geri yükle aynı verileri getirir', async () => {
    await seed();
    const original = await counts();
    const b = await createBackup({ personal: true, photos: true });
    const text = JSON.stringify(b);

    await deleteAllData();
    expect((await counts()).meals).toBe(0);

    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.summary.personal).toBe(true);
    expect(parsed.summary.photos).toBe(true);
    expect(parsed.summary.counts.photos).toBe(1);
    await restoreBackup(parsed.backup);

    expect(await counts()).toEqual(original);
    const photo = await db.photos.get('p1');
    expect(new Uint8Array(photo!.data)).toEqual(new Uint8Array(jpeg()));
    const meals = await mealsForDate('2026-11-29');
    expect(meals[0].photoId).toBe('p1');
    expect(meals[0].items[0].guess).toBe('typical');
  });

  it('fotoğrafsız yedek fotoğraf ve fotoğraf bağlantısı içermez', async () => {
    await seed();
    const b = await createBackup({ personal: true, photos: false });
    expect(b.contents).toEqual({ personal: true, photos: false });
    expect(b.data.photos).toHaveLength(0);
    expect(b.data.meals.every((m) => !m.photoId)).toBe(true);
    const text = JSON.stringify(b);
    expect(text).not.toContain('data:image');
  });

  it('yalnız özel yemek yedeği kişisel kayıt içermez ve mevcut kayıtlarla birleşir', async () => {
    await seed();
    const b = await createBackup({ personal: false, photos: true });
    expect(b.contents).toEqual({ personal: false, photos: false });
    expect(b.data.profile).toBeUndefined();
    expect(b.data.meals).toHaveLength(0);
    expect(JSON.stringify(b)).not.toContain('Deneme Kullanıcı');

    await db.foods.clear();
    const parsed = parseBackup(JSON.stringify(b));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) await restoreBackup(parsed.backup);
    const c = await counts();
    expect(c.foods).toBe(1);
    expect(c.meals).toBe(2); // kişisel kayıtlara dokunulmadı
  });

  it.each([
    ['bozuk JSON', '{"format":"tabak-yedek", "version": 1, "data": ['],
    ['başka bir dosya', JSON.stringify({ hello: 'world' })],
    ['gelecek sürüm', JSON.stringify({ format: 'tabak-yedek', version: 99, exportedAt: 'x', contents: { personal: true, photos: false }, data: {} })],
  ])('%s reddedilir', (_n, text) => {
    const r = parseBackup(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeGreaterThan(0);
  });

  it('geçersiz alanlar kaydın adıyla Türkçe raporlanır ve mevcut veriler bozulmaz', async () => {
    await seed();
    const before = await counts();
    const b = await createBackup({ personal: true, photos: true });
    const bad = JSON.parse(JSON.stringify(b));
    bad.data.meals[0].date = '2026-02-30';
    bad.data.weights[0].kg = 'seksen';
    const r = parseBackup(JSON.stringify(bad));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.join('\n')).toMatch(/Öğün \(.*\): tarih geçersiz\./);
      expect(r.errors.join('\n')).toMatch(/Kilo kaydı \(30 Kasım 2026.*\): kilo geçersiz\./);
    }
    expect(await counts()).toEqual(before);
  });

  it('eksik fotoğraf referansı reddedilir', async () => {
    await seed();
    const b = await createBackup({ personal: true, photos: true });
    b.data.photos = [];
    const r = parseBackup(JSON.stringify(b));
    expect(r.ok).toBe(false);
  });

  it('geri yükleme sırasında hata olursa işlem geri alınır, mevcut kayıtlar korunur', async () => {
    await seed();
    const before = await counts();
    const b = await createBackup({ personal: true, photos: false });
    // Doğrulamayı geçen ama veritabanına yazarken çakışan veri: aynı kimlikli iki su kaydı
    b.data.water = [b.data.water[0], { ...b.data.water[0] }];
    const r = parseBackup(JSON.stringify(b));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    await expect(restoreBackup(r.backup)).rejects.toBeTruthy();
    expect(await counts()).toEqual(before);
  });

  it('tüm kişisel verileri siler', async () => {
    await seed();
    await deleteAllData();
    expect(await counts()).toEqual({ profile: 0, meals: 0, photos: 0, water: 0, notes: 0, weights: 0, foods: 0 });
  });
});
