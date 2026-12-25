import Dexie, { type EntityTable } from 'dexie';
import type { DayNote, ErrorRow, Favorite, Food, Meal, Photo, PlannedMeal, Profile, SettingRow, ShoppingItem, WaterEntry, WeightEntry } from './types';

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
  favorites!: EntityTable<Favorite, 'foodId'>;
  plans!: EntityTable<PlannedMeal, 'id'>;
  shopping!: EntityTable<ShoppingItem, 'id'>;
  errors!: EntityTable<ErrorRow, 'id'>;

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
    // Sürüm 2: favoriler ve barkodla eklenen ürünler. Var olan tablolar aynen kalır.
    this.version(2).stores({
      foods: 'id, name, barcode',
      favorites: 'foodId',
    });
    // Sürüm 3: öğün planı, alışveriş listesi ve cihazdaki hata kaydı. Var olan tablolar aynen kalır.
    this.version(3).stores({
      plans: 'id, date',
      shopping: 'id',
      errors: '++id',
    });
  }
}

export const db = new TabakDB();

export const PERSONAL_TABLES = ['profile', 'meals', 'photos', 'water', 'dayNotes', 'weights', 'favorites', 'plans', 'shopping'] as const;
export const ALL_TABLES = [...PERSONAL_TABLES, 'foods', 'settings', 'errors'] as const;

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return row === undefined ? fallback : (row.value as T);
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}
