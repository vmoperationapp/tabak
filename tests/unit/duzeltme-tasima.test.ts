import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackup, deleteAllData, parseBackup, type Backup } from '../../src/lib/backup';
import { db, setSetting } from '../../src/lib/db';
import { changedSince, mergeBackup, previewMerge, readExtra } from '../../src/lib/move';
import { deleteCustomFood, refreshRecipes, saveCustomFood } from '../../src/lib/repo';
import type { Food } from '../../src/lib/types';
// 1.9.0'ın kendi koduyla üretildi: iki tarif ve sonradan "sütlü" yapılan sosları. Özetleri de o sürüm yazdı; tarifin alerjeni özete dahildi.
import old from './tasima-1.9.0.json';

// N-10: uygulama tarifin alerjenini malzemesinden yeniler. Kişi tarifi düzenlemediyse bu, taşımada değişiklik sayılmaz.
const MOVED = Date.parse('2026-10-05T10:00:00+03:00');
const own = (id: string) => db.foods.get(id) as Promise<Food>;
const pack = async (): Promise<Backup> => {
  const r = parseBackup(JSON.stringify(await createBackup({ personal: true, photos: false })));
  if (!r.ok) throw new Error(r.errors.join());
  return r.backup;
};
/** Cihazı 1.9.0'ın bıraktığı hâle getirir; `site`, hangi adresteyiz */
async function from190(site: 'old' | 'new') {
  await deleteAllData();
  await db.foods.bulkAdd(old.backup.data.foods as Food[]);
  await db.meals.bulkAdd(old.backup.data.meals as never[]);
  await setSetting(site === 'old' ? 'movedOut' : 'movedIn', old.prints);
}
/** Yeni sürüm eski adreste açılınca tarifler yenilenir; `edit` kişinin yaptığı değişiklik */
async function sent(edit?: () => Promise<unknown>): Promise<Backup> {
  await from190('old');
  await refreshRecipes();
  await edit?.();
  return pack();
}
const rename = async (id: string) => saveCustomFood({ ...(await own(id)), name: 'Düzenlenmiş' });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: MOVED + 86_400_000 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('1.9.0 ile taşınmış tarif', () => {
  it('eski adreste yalnız alerjeni yenilenince değişmiş sayılmaz; düzenlenince sayılır', async () => {
    await from190('old');
    expect(await changedSince(MOVED)).toBe(0);
    await refreshRecipes();
    expect((await own('ozel-t')).allergens).toEqual(['sut']);
    expect(await changedSince(MOVED)).toBe(0);
    await rename('ozel-t');
    expect(await changedSince(MOVED)).toBe(1);
  });

  it('yeni adreste silindiyse geri gelmez; istenirse gelir', async () => {
    const b = await sent();
    await from190('new');
    await deleteCustomFood('ozel-t');
    expect(await mergeBackup(b, { movedAt: MOVED })).toMatchObject({ removed: 1, wrong: 0, written: { foods: 0 } });
    expect(await own('ozel-t')).toBeUndefined();
    // Özetler bu taşımada yenilendi: artık taşıma anı bilinmese de olur
    expect(await mergeBackup(b)).toMatchObject({ removed: 1, written: { foods: 0 } });
    expect(await mergeBackup(b, {}, { revive: true })).toMatchObject({ removed: 0, written: { foods: 1 } });
    expect((await own('ozel-t')).allergens).toEqual(['sut']);
  });

  it('yeni adreste silinse de eski adreste düzenlendiyse gelir', async () => {
    const b = await sent(() => rename('ozel-t'));
    await from190('new');
    await deleteCustomFood('ozel-t');
    expect(await mergeBackup(b, { movedAt: MOVED })).toMatchObject({ removed: 0, written: { foods: 1 } });
    expect((await own('ozel-t')).name).toBe('Düzenlenmiş');
  });

  it('taşıma anı bilinmiyorsa (dosyayla taşıma) kayıp olmasın diye gelir', async () => {
    const b = await sent();
    await from190('new');
    await deleteCustomFood('ozel-t');
    expect(await mergeBackup(b)).toMatchObject({ removed: 0, written: { foods: 1 } });
  });

  it('yalnız bir yerde düzenlenen tarif "iki yerde farklı" diye sorulmaz, düzenlenen kalır', async () => {
    const plain = await sent();
    const edited = await sent(() => rename('ozel-t'));
    await from190('new');
    await refreshRecipes();
    expect(await previewMerge(edited, { movedAt: MOVED })).toMatchObject({ differs: 0 });
    await rename('ozel-t');
    expect(await previewMerge(plain, { movedAt: MOVED })).toMatchObject({ differs: 0 });
    expect(await mergeBackup(plain, { movedAt: MOVED })).toMatchObject({ added: 0 });
    expect((await own('ozel-t')).name).toBe('Düzenlenmiş');
  });
});

it('bu sürümle taşınınca malzemenin değişmesi tarifi değişmiş saydırmaz', async () => {
  const first = await sent();
  await deleteAllData();
  await mergeBackup(first);
  const prints = (await db.settings.get('movedIn'))!.value;

  await from190('old');
  await refreshRecipes();
  await setSetting('movedOut', prints);
  expect(await changedSince(MOVED)).toBe(0);
  await saveCustomFood({ ...(await own('ozel-s')), allergens: ['sut', 'yumurta'] });
  expect((await own('ozel-t')).allergens).toEqual(['sut', 'yumurta']);
  expect(await changedSince(MOVED)).toBe(1);
  const second = await pack();

  await deleteAllData();
  await mergeBackup(first);
  await deleteCustomFood('ozel-t');
  expect(await mergeBackup(second)).toMatchObject({ removed: 1, written: { foods: 1 } });
  expect(await own('ozel-t')).toBeUndefined();
  expect((await own('ozel-u')).allergens).toEqual(['sut', 'yumurta']);
});

it('eski adres önceki taşımanın anını da verir', async () => {
  const store = new Map([['tabak-tasindi', String(MOVED)]]);
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null });
  expect((await readExtra()).movedAt).toBe(MOVED);
  store.clear();
  expect((await readExtra()).movedAt).toBeUndefined();
});
