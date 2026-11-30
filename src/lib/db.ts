import Dexie, { type EntityTable } from 'dexie';
import type { DayNote, Food, Meal, Photo, Profile, SettingRow, WaterEntry, WeightEntry } from './types';

/**
 * Tüm kişisel kayıtlar yalnızca bu cihazdaki IndexedDB'de tutulur.
 * Şema değişirse sürümü artırıp upgrade yazın; yedek dosyası sürümü ayrıca backup.ts'de.
 */
export class TabakDB extends Dexie {
  profile!: EntityTable<Profile, 'id'>;
  meals!: EntityTable<Meal, 'id'>;
  foods!: EntityTable<Food, 'id'>;
  photos!: EntityTable<Photo, 'id'>;
  water!: EntityTable<WaterEntry, 'id'>;
  dayNotes!: EntityTable<DayNote, 'date'>;
  weights!: EntityTable<WeightEntry, 'date'>;
  settings!: EntityTable<SettingRow, 'key'>;

  constructor(name = 'tabak') {
    super(name);
    this.version(1).stores({
      profile: 'id',
      meals: 'id, date, [date+time]',
      foods: 'id, name',
      photos: 'id',
      water: 'id, date',
      dayNotes: 'date',
      weights: 'date',
      settings: 'key',
    });
  }
}

export const db = new TabakDB();

export const PERSONAL_TABLES = ['profile', 'meals', 'photos', 'water', 'dayNotes', 'weights'] as const;
export const ALL_TABLES = [...PERSONAL_TABLES, 'foods', 'settings'] as const;

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return row === undefined ? fallback : (row.value as T);
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}
