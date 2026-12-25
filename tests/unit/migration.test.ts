import Dexie from 'dexie';
import { expect, it } from 'vitest';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { db } from '../../src/lib/db';
import { makeItem } from '../../src/lib/portions';
import { mealsForDate } from '../../src/lib/repo';

// Yayındaki 1.1.0 sürümünün veritabanı (sürüm 2) olan bir telefon güncellemeyi açınca kayıtları durmalı.
it('sürüm 2 veritabanı kayıpsız açılır, yeni tablolar boş gelir', async () => {
  const old = new Dexie('tabak');
  old.version(1).stores({ profile: 'id', meals: 'id, date, [date+time]', foods: 'id, name', photos: 'id', water: 'id, date', dayNotes: 'date', weights: 'date', settings: 'key' });
  old.version(2).stores({ foods: 'id, name, barcode', favorites: 'foodId' });
  const meal = { id: 'm1', date: '2026-12-01', time: '08:00', type: 'kahvalti', items: [makeItem(CATALOG_BY_ID.get('simit')!, 0, 1)], createdAt: 1, updatedAt: 1 };
  await old.table('meals').add(meal);
  await old.table('weights').add({ date: '2026-12-01', kg: 70, createdAt: 1, updatedAt: 1 });
  await old.table('favorites').add({ foodId: 'simit', createdAt: 1 });
  old.close();

  expect(await mealsForDate('2026-12-01')).toEqual([meal]);
  expect(await db.weights.count()).toBe(1);
  expect(await db.favorites.count()).toBe(1);
  expect(await Promise.all([db.plans.count(), db.shopping.count(), db.errors.count()])).toEqual([0, 0, 0]);
  expect(db.verno).toBe(3);
});
