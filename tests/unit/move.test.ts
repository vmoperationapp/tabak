import { beforeEach, describe, expect, it } from 'vitest';
import { createBackup, deleteAllData, parseBackup, type Backup } from '../../src/lib/backup';
import { db } from '../../src/lib/db';
import { changedSince, mergeBackup } from '../../src/lib/move';
import { CATALOG } from '../../src/data/catalog';
import { makeItem } from '../../src/lib/portions';
import type { Meal } from '../../src/lib/types';

// Eski adresten yeni adrese taşıma: hiçbir kayıt silinmez, yinelenebilir, hata olursa hiçbiri yazılmaz
const T = 1_790_000_000_000;
const meal = (id: string, extra: Partial<Meal> = {}): Meal => ({ id, date: '2026-12-20', time: '12:30', type: 'ogle', items: [makeItem(CATALOG[0], 0, 1)], createdAt: T, updatedAt: T, ...extra });

async function old(): Promise<Backup> {
  await db.meals.bulkAdd([meal('a', { photoId: 'f' }), meal('b', { note: 'eski not' })]);
  await db.photos.add({ id: 'f', data: new Uint8Array([255, 216, 0, 7, 128]).buffer, mime: 'image/jpeg', width: 4, height: 3, createdAt: T });
  await db.water.add({ id: 'w', date: '2026-12-20', time: '10:00', ml: 200, createdAt: T });
  await db.weights.add({ date: '2026-12-20', kg: 68.4, createdAt: T, updatedAt: T });
  const r = parseBackup(JSON.stringify(await createBackup({ personal: true, photos: true })));
  if (!r.ok) throw new Error(r.errors.join());
  return r.backup;
}
/** Alan sırası önemsiz */
const sorted = (_: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
const dump = async () => JSON.stringify(await Promise.all([db.meals, db.photos, db.water, db.weights].map(async (t) => (await t.toArray()).map((r) => ('data' in r ? { ...r, data: [...new Uint8Array(r.data as ArrayBuffer)] } : r)))), sorted);

describe('kayıtların yeni adrese eklenmesi', () => {
  beforeEach(async () => {
    await deleteAllData();
  });

  it('boş cihaza her satır aynen gelir; yinelenince değişen olmaz', async () => {
    const b = await old();
    const before = await dump();
    await deleteAllData();
    expect(await mergeBackup(b, { hideUnfit: true })).toEqual({ added: 5, kept: 0, removed: 0, wrong: 0, written: expect.objectContaining({ profile: false, meals: 2, photos: 1, water: 1, weights: 1 }) });
    expect(await dump()).toBe(before);
    expect((await db.settings.get('hideUnfit'))?.value).toBe(true);
    expect((await db.settings.get('onboarded'))?.value).toBe(true);
    expect(await mergeBackup(b)).toEqual({ added: 0, kept: 5, removed: 0, wrong: 0, written: expect.objectContaining({ meals: 0, photos: 0 }) });
    expect(await dump()).toBe(before);
  });

  it('yeni adreste girilenler silinmez; aynı kayıtta son düzenlenen kalır', async () => {
    const b = await old();
    await deleteAllData();
    await db.meals.bulkAdd([meal('b', { note: 'yeni not', updatedAt: T + 5 }), meal('yalniz-yeni')]);
    await db.weights.add({ date: '2026-12-20', kg: 60, createdAt: T - 9, updatedAt: T - 9 });
    await db.settings.put({ key: 'hideUnfit', value: false });
    const r = await mergeBackup(b, { hideUnfit: true });
    expect(r).toEqual({ added: 4, kept: 1, removed: 0, wrong: 0, written: expect.objectContaining({ meals: 1, photos: 1, water: 1, weights: 1 }) });
    expect((await db.meals.toArray()).map((m) => m.id).sort()).toEqual(['a', 'b', 'yalniz-yeni']);
    expect((await db.meals.get('b'))?.note).toBe('yeni not');
    expect((await db.weights.get('2026-12-20'))?.kg).toBe(68.4);
    expect((await db.settings.get('hideUnfit'))?.value).toBe(false);
  });

  it('yazma yarıda kalırsa hiçbiri yazılmaz', async () => {
    const b = await old();
    await deleteAllData();
    const broken = structuredClone(b);
    (broken.data.weights[0] as { date: unknown }).date = { bozuk: true };
    await expect(mergeBackup(broken)).rejects.toThrow();
    expect(await db.meals.count()).toBe(0);
    expect(await db.photos.count()).toBe(0);
  });

  it('taşımadan sonra eklenen kaydı sayar', async () => {
    await old();
    expect(await changedSince(T)).toBe(0);
    await db.water.add({ id: 'w2', date: '2026-12-21', time: '10:00', ml: 200, createdAt: T + 1 });
    await db.meals.update('a', { updatedAt: T + 2 });
    expect(await changedSince(T)).toBe(2);
  });
});
