import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { createBackup, deleteAllData, packBackup, parseBackup, restoreBackup, type Backup } from '../../src/lib/backup';
import { db, getSetting } from '../../src/lib/db';
import { changedSince, mergeBackup, previewMerge, sameProfile } from '../../src/lib/move';
import { makeItem } from '../../src/lib/portions';
import { addWater, deleteMeal, deleteWeight, saveCustomFood, savePlan, saveProfile, saveWeight } from '../../src/lib/repo';
import type { Food, Meal, Profile } from '../../src/lib/types';

// Sentetik kayıtlar: taşıma yinelenince, düzeltince ve silince hiçbir şey sessizce kaybolmaz ya da geri gelmez
const T = 1_790_000_000_000;
const jpeg = (n: number) => new Uint8Array([255, 216, n, 7, 128]).buffer;
const meal = (id: string, extra: Partial<Meal> = {}): Meal => ({ id, date: '2026-12-20', time: '12:30', type: 'ogle', items: [makeItem(CATALOG[0], 0, 1)], createdAt: T, updatedAt: T, ...extra });
const person: Profile = {
  id: 'me', name: 'Deneme', age: 40, sex: 'female', heightCm: 165, weightKg: 68, activity: 'light', goal: 'maintain', pace: 0.25,
  eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false },
  targetsMode: 'auto', water: { goalMl: 2000, source: 'self' }, vegetarian: false, allergens: ['sut'], pantry: ['yumurta'], createdAt: T, updatedAt: T,
};
const pack = async (photos = true): Promise<Backup> => {
  const r = parseBackup(JSON.stringify(await createBackup({ personal: true, photos })));
  if (!r.ok) throw new Error(r.errors.join());
  return r.backup;
};
/** Eski adresteki kayıtları kurar, verir ve yeni adres gibi boş bir cihaz bırakır */
async function fromOld(fill: () => Promise<unknown>, photos = true): Promise<Backup> {
  await deleteAllData();
  await fill();
  const b = await pack(photos);
  await deleteAllData();
  return b;
}
const base = async () => {
  await db.profile.put(person);
  await db.meals.bulkAdd([meal('a', { photoId: 'f' }), meal('b')]);
  await db.photos.add({ id: 'f', data: jpeg(1), mime: 'image/jpeg', width: 4, height: 3, createdAt: T });
  await db.weights.add({ date: '2026-12-20', kg: 68, createdAt: T, updatedAt: T });
};

beforeEach(async () => {
  await deleteAllData();
});

describe('taşımayı yinelemek', () => {
  it('kilo yazmak profilin düzenlenme anını yükseltmez, profildeki kiloyu eşitler', async () => {
    await db.profile.put(person);
    await saveWeight('2026-12-21', 66.5);
    expect(await db.profile.get('me')).toMatchObject({ weightKg: 66.5, updatedAt: T });
    await deleteWeight('2026-12-21');
    expect((await db.profile.get('me'))?.updatedAt).toBe(T);
  });

  it('yeni adreste silinen geri gelmez; istenirse gelir', async () => {
    const b = await fromOld(base);
    await mergeBackup(b);
    await deleteMeal('a');
    const again = await mergeBackup(b);
    expect(again).toMatchObject({ added: 0, removed: 1, wrong: 0 });
    expect(await db.meals.get('a')).toBeUndefined();
    expect(await db.photos.count()).toBe(0);
    const back = await mergeBackup(b, {}, { revive: true });
    expect(back).toMatchObject({ added: 2, removed: 0, written: { meals: 1, photos: 1 } });
    expect((await db.meals.get('a'))?.photoId).toBe('f');
  });

  it('silindikten sonra eski adreste düzeltilen ve ilk kez gelen kayıt eklenir', async () => {
    const b = await fromOld(base);
    await mergeBackup(b);
    await deleteMeal('b');
    const later = structuredClone(b);
    later.data.meals.find((m) => m.id === 'b')!.note = 'sonradan yazıldı';
    later.data.water.push({ id: 'w', date: '2026-12-22', time: '10:00', ml: 200, createdAt: T + 9 });
    expect(await mergeBackup(later)).toMatchObject({ added: 2, removed: 0 });
    expect((await db.meals.get('b'))?.note).toBe('sonradan yazıldı');
  });

  it('yeni adreste değişen alerjen, su sınırı ve hedef; eski adreste yalnız tartılınca ezilmez', async () => {
    const b = await fromOld(base);
    await mergeBackup(b);
    await saveProfile({ ...person, allergens: ['sut', 'yer_fistigi'], water: { goalMl: 1200, source: 'doctor', doctorKind: 'max' }, targetsMode: 'manual', manual: { kcal: 1900 } });
    const later = structuredClone(b);
    // 1.8.0 her tartıda profilin düzenlenme anını da yükseltiyordu
    later.data.weights.push({ date: '2026-12-26', kg: 66, createdAt: T + 1e12, updatedAt: T + 1e12 });
    later.data.profile = { ...later.data.profile!, weightKg: 66, updatedAt: T + 1e12 };
    expect(await previewMerge(later)).toEqual({ clash: undefined, differs: 0 });
    await mergeBackup(later);
    expect(await db.profile.get('me')).toMatchObject({ allergens: ['sut', 'yer_fistigi'], water: { goalMl: 1200, source: 'doctor', doctorKind: 'max' }, manual: { kcal: 1900 }, weightKg: 66 });
  });

  it('yeni adresteki profil değişmediyse eski adresteki düzeltme sorulmadan alınır', async () => {
    const b = await fromOld(base);
    await mergeBackup(b);
    const later = structuredClone(b);
    later.data.profile = { ...later.data.profile!, allergens: ['sut', 'susam'], updatedAt: T + 5 };
    expect((await previewMerge(later)).clash).toBeUndefined();
    await mergeBackup(later);
    expect((await db.profile.get('me'))?.allergens).toEqual(['sut', 'susam']);
  });

  it('fotoğrafsız taşınan öğün sonra fotoğraflı taşınınca fotoğrafını alır', async () => {
    const b = await fromOld(base);
    const bare = structuredClone(b);
    await mergeBackup(bare, {}, { photos: [] });
    expect((await db.meals.get('a'))?.photoId).toBeUndefined();
    expect(await mergeBackup(b)).toMatchObject({ wrong: 0, written: { photos: 1 } });
    expect((await db.meals.get('a'))?.photoId).toBe('f');
    // Fotoğrafsız yeniden taşımak buradaki fotoğrafı düşürmez
    bare.data.meals[0].note = 'yeni';
    bare.data.meals[0].updatedAt = T + 5;
    await mergeBackup(bare, {}, { photos: [] });
    expect(await db.meals.get('a')).toMatchObject({ note: 'yeni', photoId: 'f' });
  });
});

describe('iki yerde farklı profil', () => {
  const mine = { ...person, allergens: ['yer_fistigi'] as Profile['allergens'], goal: 'lose' as const, pace: 0.5 as const, pantry: ['pirinc'], updatedAt: T - 5 };

  it('sorulur; seçilmeden buradaki kalır, sonuç yazılanı söyler', async () => {
    const b = await fromOld(base);
    await db.profile.put(mine);
    const { clash } = await previewMerge(b);
    expect(clash?.old.allergens).toEqual(['sut']);
    expect(clash?.mine.allergens).toEqual(['yer_fistigi']);
    const r = await mergeBackup(b);
    expect(r.written.profile).toBe(false);
    expect(await db.profile.get('me')).toMatchObject({ allergens: ['yer_fistigi'], goal: 'lose' });
  });

  it('eski seçilirse o yazılır; evdeki malzemeler iki taraftan da kalır', async () => {
    const b = await fromOld(base);
    await db.profile.put(mine);
    const r = await mergeBackup(b, {}, { profile: 'old' });
    expect(r).toMatchObject({ wrong: 0, written: { profile: true } });
    const p = (await db.profile.get('me'))!;
    expect(p).toMatchObject({ allergens: ['sut'], goal: 'maintain' });
    expect([...p.pantry].sort()).toEqual(['pirinc', 'yumurta']);
  });

  it('yalnız kilosu ve sırası farklı profil için soru sorulmaz', () => {
    expect(sameProfile({ ...person, allergens: ['sut', 'susam'] }, { ...person, allergens: ['susam', 'sut'], weightKg: 60, updatedAt: 1 })).toBe(true);
    expect(sameProfile(person, { ...person, water: { goalMl: 2000, source: 'doctor' } })).toBe(false);
  });
});

describe('taşımadan sonra değişenler', () => {
  it('bütün kayıt türleri sayılır', async () => {
    await base();
    expect(await changedSince(T)).toBe(0);
    await db.profile.update('me', { allergens: [], updatedAt: T + 1 });
    await db.foods.add({ id: 'o', name: 'Deneme', category: 'tatli', per100: { kcal: 100, protein: 1, carb: 20, fat: 1 }, measures: [], vegetarian: true, source: 'ozel', createdAt: T + 1, updatedAt: T + 1 } as Food);
    await db.favorites.add({ foodId: 'simit', createdAt: T + 1 });
    await db.shopping.add({ id: 's', name: 'Un', aisle: 'diger', done: false, createdAt: T + 1 } as never);
    await db.plans.add({ id: 'p', date: '2026-12-28', type: 'ogle', items: [makeItem(CATALOG[0], 0, 1)], createdAt: T + 1 } as never);
    expect(await changedSince(T)).toBe(5);
  });

  it('planı düzenlemek de değişikliktir', async () => {
    await db.plans.add({ id: 'p', date: '2026-12-28', type: 'ogle', items: [makeItem(CATALOG[0], 0, 1)], createdAt: T } as never);
    expect(await changedSince(T)).toBe(0);
    await savePlan({ date: '2026-12-29', type: 'aksam', items: [makeItem(CATALOG[1], 0, 1)] }, 'p');
    expect(await changedSince(T)).toBe(1);
  });
});

describe('yedek', () => {
  it('formların kabul ettiği uç kayıtlar yedeğe girer ve geri yüklenir', async () => {
    const item = makeItem(CATALOG[0], 0, 1);
    await db.profile.put({ ...person, heightCm: 95, weightKg: 24, age: 100 });
    await db.meals.add(meal('uc', { note: 'n'.repeat(3000), items: Array.from({ length: 130 }, () => ({ ...item, grams: 60_000 })) }));
    // Suyu çok uçmuş tarif: 100 gramı yağdan yoğun hesaplanabilir
    await db.foods.add({ id: 't', name: 'Çok uzun adlı tarif '.repeat(12), category: 'tatli', per100: { kcal: 2210, protein: 180, carb: 300, fat: 210 }, measures: [], vegetarian: true, source: 'ozel', createdAt: T, updatedAt: T } as Food);
    const r = await packBackup({ personal: true, photos: false });
    expect(r.ok ? [] : r.errors).toEqual([]);
    if (!r.ok) return;
    const read = parseBackup(r.json);
    expect(read.ok).toBe(true);
    await restoreBackup(r.backup);
    expect((await db.meals.get('uc'))?.items).toHaveLength(130);
    expect((await db.foods.get('t'))?.per100.kcal).toBe(2210);
  });

  it('bozuk kaydın hangisi olduğu Türkçe söylenir; İngilizce ve alan yolu görünmez', async () => {
    await base();
    const bad = JSON.parse(JSON.stringify(await pack()));
    bad.data.meals[1].items[0].per100.kcal = 'çok';
    bad.data.weights[0].kg = null;
    const r = parseBackup(JSON.stringify(bad));
    const text = r.ok ? '' : r.errors.join('\n');
    expect(text).toMatch(/Öğün \(20 Aralık 2026.*\): enerji geçersiz\./);
    expect(text).toMatch(/Kilo kaydı \(20 Aralık 2026.*\): kilo geçersiz\./);
    expect(text).not.toMatch(/invalid|expected|received|data\.|\[\d/i);
  });

  it('yalnız özel yemekler: barkodlu ve USDA yemekleri paylaşılmaz', async () => {
    const food = (id: string, source: Food['source']) => ({ id, name: id, category: 'tatli', per100: { kcal: 100, protein: 1, carb: 20, fat: 1 }, measures: [], vegetarian: true, source, createdAt: T, updatedAt: T }) as Food;
    await db.foods.bulkAdd([food('benim', 'ozel'), food('off-0036000291452', 'off'), food('fdc-1', 'usda')]);
    expect((await createBackup({ personal: false, photos: false })).data.foods.map((f) => f.id)).toEqual(['benim']);
    expect((await createBackup({ personal: true, photos: false })).data.foods).toHaveLength(3);
  });

  it('fotoğrafı kaybolmuş bir öğün yedek almayı engellemez', async () => {
    await db.meals.add(meal('a', { photoId: 'yok' }));
    const r = await packBackup({ personal: true, photos: true });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.backup.data.meals[0].photoId).toBeUndefined();
  });

  it('fotoğraflar tek dosyaya sığmıyorsa baştan söylenir, fotoğrafsız yedek alınır', async () => {
    await base();
    const each = vi.spyOn(db.photos, 'each').mockImplementation(((f: (p: unknown) => void) => {
      for (let i = 0; i < 3; i++) f({ data: { byteLength: 50_000_000 } });
      return Promise.resolve();
    }) as never);
    expect(await packBackup({ personal: true, photos: true })).toEqual({ ok: false, errors: ['Fotoğraflar tek dosyaya sığmıyor.'], photosTooBig: true });
    expect((await packBackup({ personal: true, photos: false })).ok).toBe(true);
    each.mockRestore();
  });

  it('geri yüklemeden sonra taşıma, silinmiş kaydı aramaz', async () => {
    const b = await fromOld(base);
    await mergeBackup(b);
    expect(await getSetting('movedIn', null)).not.toBeNull();
    await restoreBackup(await fromOldKeep());
    expect(await getSetting('movedIn', null)).toBeNull();
    expect((await mergeBackup(b)).added).toBeGreaterThan(0);
    async function fromOldKeep() {
      const empty = await pack();
      empty.data.meals = [];
      empty.data.photos = [];
      return empty;
    }
  });

  it('özel yemek düzenlenince barkodu korunur', async () => {
    const input = { id: 'ozel-1', name: 'Bisküvi', category: 'tatli' as const, per100: { kcal: 450, protein: 6, carb: 70, fat: 16 }, measures: [], vegetarian: true };
    await saveCustomFood({ ...input, barcode: '0036000291452' });
    expect((await saveCustomFood({ ...input, name: 'Yeni ad' })).barcode).toBe('0036000291452');
  });
});

describe('cihazdaki kayıt alanı', () => {
  it('ilk su kaydında kalıcı saklama istenir', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('navigator', { storage: { persist, persisted: vi.fn().mockResolvedValue(false) } });
    await addWater('2026-12-20', 200);
    await vi.waitFor(() => expect(persist).toHaveBeenCalled());
    vi.unstubAllGlobals();
  });
});

const fake = vi.hoisted(() => ({ rmdir: vi.fn().mockResolvedValue(undefined), cancel: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@capacitor/filesystem', () => ({ Directory: { Cache: 'CACHE' }, Encoding: { UTF8: 'utf8' }, Filesystem: { rmdir: fake.rmdir } }));
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    checkPermissions: vi.fn().mockResolvedValue({ display: 'granted' }), requestPermissions: vi.fn().mockResolvedValue({ display: 'granted' }),
    getPending: vi.fn().mockResolvedValue({ notifications: [{ id: 100 }, { id: 101 }, { id: 1 }] }), cancel: fake.cancel,
  },
}));

describe('telefon uygulamasında "Tüm verileri sil"', () => {
  it('son dışa aktarılan yedeği ve kurulu hatırlatıcıları da siler', async () => {
    const { clearTraces } = await import('../../src/lib/native');
    await clearTraces();
    expect(fake.rmdir).toHaveBeenCalledWith(expect.objectContaining({ directory: 'CACHE', recursive: true }));
    expect(fake.cancel).toHaveBeenCalledWith({ notifications: [{ id: 100 }, { id: 101 }] });
  });
});
