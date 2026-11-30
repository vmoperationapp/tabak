import { db } from './db';
import { dateKey, timeKey } from './dates';
import { newId } from './ids';
import type { DayNote, Food, Meal, MealItem, MealType, Profile, WaterEntry } from './types';

// Basit veri erişim fonksiyonları. Toplamlar saklanmaz; her zaman öğün kalemlerinden
// yeniden hesaplanır. Bu yüzden bir öğün düzenlendiğinde veya başka güne taşındığında
// ilgili günlerin toplamları kendiliğinden güncellenir.

export async function saveProfile(p: Omit<Profile, 'id' | 'createdAt' | 'updatedAt'> & { createdAt?: number }): Promise<Profile> {
  const now = Date.now();
  const existing = await db.profile.get('me');
  const profile: Profile = { ...p, id: 'me', createdAt: existing?.createdAt ?? p.createdAt ?? now, updatedAt: now };
  await db.profile.put(profile);
  return profile;
}

export interface MealInput {
  date: string;
  time: string;
  type: MealType;
  items: MealItem[];
  photoId?: string;
  note?: string;
}

export async function addMeal(input: MealInput): Promise<Meal> {
  const now = Date.now();
  const meal: Meal = { ...input, id: newId(), createdAt: now, updatedAt: now };
  await db.meals.add(meal);
  return meal;
}

export async function updateMeal(id: string, input: MealInput): Promise<void> {
  await db.transaction('rw', db.meals, db.photos, async () => {
    const old = await db.meals.get(id);
    if (!old) throw new Error('Öğün bulunamadı');
    if (old.photoId && old.photoId !== input.photoId) await db.photos.delete(old.photoId);
    await db.meals.put({ ...old, ...input, id, updatedAt: Date.now() });
  });
}

export async function deleteMeal(id: string): Promise<Meal | undefined> {
  return db.transaction('rw', db.meals, db.photos, async () => {
    const old = await db.meals.get(id);
    if (!old) return undefined;
    await db.meals.delete(id);
    if (old.photoId) await db.photos.delete(old.photoId);
    return old;
  });
}

export async function mealsForDate(date: string): Promise<Meal[]> {
  const list = await db.meals.where('date').equals(date).toArray();
  return list.sort((a, b) => a.time.localeCompare(b.time) || a.createdAt - b.createdAt);
}

export async function addWater(date: string, ml: number, now = new Date()): Promise<WaterEntry> {
  const entry: WaterEntry = { id: newId(), date, ml, time: timeKey(now), createdAt: now.getTime() };
  await db.water.add(entry);
  return entry;
}

export async function deleteWater(id: string): Promise<void> {
  await db.water.delete(id);
}

export async function saveDayNote(note: Omit<DayNote, 'updatedAt'>): Promise<void> {
  const empty = (!note.bloating || note.bloating === 'yok') && !note.text?.trim();
  if (empty) await db.dayNotes.delete(note.date);
  else await db.dayNotes.put({ ...note, text: note.text?.trim() || undefined, updatedAt: Date.now() });
}

/** Aynı güne ikinci ölçüm girilirse öncekinin üzerine yazılır. Profil kilosu en son ölçüme göre güncellenir. */
export async function saveWeight(date: string, kg: number): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.weights, db.profile, async () => {
    const old = await db.weights.get(date);
    await db.weights.put({ date, kg, createdAt: old?.createdAt ?? now, updatedAt: now });
    await syncProfileWeight();
  });
}

export async function deleteWeight(date: string): Promise<void> {
  await db.transaction('rw', db.weights, db.profile, async () => {
    await db.weights.delete(date);
    await syncProfileWeight();
  });
}

async function syncProfileWeight() {
  const latest = await db.weights.orderBy('date').last();
  const profile = await db.profile.get('me');
  if (latest && profile && profile.weightKg !== latest.kg) {
    await db.profile.put({ ...profile, weightKg: latest.kg, updatedAt: Date.now() });
  }
}

export async function saveCustomFood(food: Omit<Food, 'source' | 'createdAt' | 'updatedAt'>): Promise<Food> {
  const now = Date.now();
  const existing = await db.foods.get(food.id);
  const f: Food = { ...food, source: 'ozel', createdAt: existing?.createdAt ?? now, updatedAt: now };
  await db.foods.put(f);
  return f;
}

export async function deleteCustomFood(id: string): Promise<void> {
  await db.foods.delete(id);
}

export function todayKey() {
  return dateKey(new Date());
}
