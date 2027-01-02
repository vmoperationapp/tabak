import { USDA_BY_FDC } from '../data/usda';
import { db, getSetting, setSetting } from './db';
import { timeKey } from './dates';
import { newId } from './ids';
import { staleRecipes } from './recipes';
import { requestPersistence } from './storage';
import type { DayNote, Food, Meal, MealItem, MealType, PlannedMeal, Profile, ShoppingItem, WaterEntry } from './types';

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

/** Öğün bu sırada başka sekmede silindiyse yazılan kaybolmaz: yeni kimlikle eklenir, oradaki "Geri al" da onu ezmez */
export async function updateMeal(id: string, input: MealInput): Promise<Meal> {
  return db.transaction('rw', db.meals, db.photos, async () => {
    const old = await db.meals.get(id);
    if (!old) return addMeal(input);
    if (old.photoId && old.photoId !== input.photoId) await db.photos.delete(old.photoId);
    const meal: Meal = { ...old, ...input, id, updatedAt: Date.now() };
    await db.meals.put(meal);
    return meal;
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
  // Yalnız su yazan kişinin kayıtları da tarayıcı yer açarken silinmesin
  void requestPersistence();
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

/** Var olan günlere dokunmaz; yalnız eksik günleri ekler. */
export async function importWeights(rows: { date: string; kg: number }[]): Promise<void> {
  const now = Date.now();
  await db.transaction('rw', db.weights, db.profile, async () => {
    const have = new Set((await db.weights.toCollection().primaryKeys()) as string[]);
    await db.weights.bulkAdd(rows.filter((r) => !have.has(r.date)).map((r) => ({ ...r, createdAt: now, updatedAt: now })));
    await syncProfileWeight();
  });
}

export async function deleteWeight(date: string): Promise<void> {
  await db.transaction('rw', db.weights, db.profile, async () => {
    await db.weights.delete(date);
    await syncProfileWeight();
  });
}

/**
 * Profildeki kiloyu son ölçüme eşitler. `updatedAt` yükselmez: tartılmak profili düzenlemek değildir; yükselirse taşımada
 * eski profil daha yeni sayılıp alerjenleri ve hedefi ezer.
 */
export async function syncProfileWeight(): Promise<void> {
  const latest = await db.weights.orderBy('date').last();
  if (latest) await db.profile.update('me', { weightKg: latest.kg });
}

/**
 * Tariflerin alerjen ve beslenme bilgisini malzemelerinin bugünkü bilgisiyle tutar. Yemek yazan, silen ya da yedekten alan her işlem
 * bunu kendi transaction'ında çağırır. Besin değerleri ve `updatedAt` değişmez: kişi tarifi düzenlemedi. Değişen tarifleri döndürür.
 */
export async function refreshRecipes(): Promise<Food[]> {
  return db.transaction('rw', db.foods, async () => {
    const changed = staleRecipes(await db.foods.toArray());
    if (changed.length) await db.foods.bulkPut(changed);
    return changed;
  });
}

/**
 * USDA'nın tam listesinden kaydedilmiş yemeklere, listeye sonradan eklenen et, balık, domuz ve alerjen işaretini ekler. İşaret hiç kaldırılmaz;
 * kişinin düzenlediği yemek (`source: 'ozel'`) ve `updatedAt` değişmez. Liste (1 MB) yalnız böyle bir yemek varsa ve o ya da liste değiştiyse açılır.
 */
export async function refreshUsdaFoods(): Promise<void> {
  const saved = async () => (await db.foods.where('id').startsWith('fdc-').toArray()).filter((f) => f.source === 'usda');
  const list = await saved();
  if (!list.length) return;
  const { fnddsFood, FNDDS_URL, loadFndds } = await import('./fndds');
  const mark = (foods: Food[]) => JSON.stringify([FNDDS_URL, foods.map((f) => [f.id, f.diet, f.pork, f.allergens])]);
  if ((await getSetting('usdaChecked', '')) === mark(list)) return;
  const wanted = new Set(list.map((f) => f.id));
  const now = new Map((await loadFndds()).rows.filter((r) => wanted.has(`fdc-${r[0]}`)).map((r) => [`fdc-${r[0]}`, fnddsFood(r)]));
  await db.transaction('rw', db.foods, db.settings, async () => {
    for (const f of await saved()) {
      const next = now.get(f.id) ?? USDA_BY_FDC.get(Number(f.id.slice(4)));
      if (!next) continue;
      const diet = next.diet === 'et' || (next.diet === 'deniz' && f.diet !== 'et') ? next.diet : f.diet;
      const allergens = [...new Set([...(f.allergens ?? []), ...(next.allergens ?? [])])];
      await db.foods.put({ ...f, ...(diet ? { diet } : {}), ...(f.pork || next.pork ? { pork: true } : {}), ...(allergens.length ? { allergens } : {}) });
    }
    await refreshRecipes();
    await setSetting('usdaChecked', mark(await saved()));
  });
}

/** Yemeği yazar, onu kullanan tarifleri yeniler */
async function putFood(f: Food): Promise<Food> {
  return db.transaction('rw', db.foods, async () => {
    await db.foods.put(f);
    return (await refreshRecipes()).find((r) => r.id === f.id) ?? f;
  });
}

export async function saveCustomFood(food: Omit<Food, 'source' | 'createdAt' | 'updatedAt'>): Promise<Food> {
  const now = Date.now();
  const existing = await db.foods.get(food.id);
  // Barkodlu ürün düzenlenince kaynağı ve barkodu korunur; bulunamayan ürüne kullanıcının okuttuğu barkod yazılır
  const f: Food = {
    ...food,
    source: existing?.source === 'off' ? 'off' : 'ozel',
    barcode: food.barcode ?? existing?.barcode,
    brand: existing?.brand,
    // Formda alerjen seçilmediyse bilinen alerjenler düzenlemede kaybolmasın
    allergens: food.allergens ?? existing?.allergens,
    allergensPartial: food.allergens ? food.allergensPartial : existing?.allergensPartial,
    micros: food.micros ?? existing?.micros,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  return putFood(f);
}

/** Barkodla bulunan ürünü cihaza kaydeder; sonra çevrimdışı da aranıp eklenebilir. */
export async function saveBarcodeFood(food: Omit<Food, 'id' | 'source' | 'createdAt' | 'updatedAt'> & { barcode: string }): Promise<Food> {
  const now = Date.now();
  const id = `off-${food.barcode}`;
  const existing = await db.foods.get(id);
  const f: Food = { ...food, id, source: 'off', createdAt: existing?.createdAt ?? now, updatedAt: now };
  return putFood(f);
}

/** USDA'nın tam listesinden seçilen yemek, kullanılınca cihaza kaydedilir; sonra aramada ve son kullanılanlarda çıkar. */
export async function keepUsdaFood(food: Food): Promise<void> {
  if (!food.id.startsWith('fdc-') || (await db.foods.get(food.id))) return;
  const now = Date.now();
  await putFood({ ...food, createdAt: now, updatedAt: now });
}

/** Fotoğrafta bulunan ama listede olmayan yiyecek (`ai-`) yalnız favoriye eklenince saklanır; yoksa favori boşa düşer. */
export async function keepFavorite(food: Food): Promise<void> {
  if (!food.id.startsWith('ai-')) return keepUsdaFood(food);
  if (await db.foods.get(food.id)) return;
  const now = Date.now();
  await putFood({ ...food, createdAt: now, updatedAt: now });
}

/** Favoriyi açar/kapatır; yeni durumu döndürür. */
export async function toggleFavorite(foodId: string): Promise<boolean> {
  return db.transaction('rw', db.favorites, async () => {
    if (await db.favorites.get(foodId)) {
      await db.favorites.delete(foodId);
      return false;
    }
    await db.favorites.put({ foodId, createdAt: Date.now() });
    return true;
  });
}

export async function deleteCustomFood(id: string): Promise<void> {
  await db.transaction('rw', db.foods, db.favorites, async () => {
    await db.foods.delete(id);
    await db.favorites.delete(id);
    await refreshRecipes();
  });
}

export async function savePlan(input: Omit<PlannedMeal, 'id' | 'createdAt'>, id?: string): Promise<void> {
  const old = id ? await db.plans.get(id) : undefined;
  const now = Date.now();
  await db.plans.put({ ...input, id: old?.id ?? newId(), createdAt: old?.createdAt ?? now, updatedAt: now });
}

export async function addPlans(list: Omit<PlannedMeal, 'id' | 'createdAt'>[]): Promise<string[]> {
  const now = Date.now();
  const rows = list.map((p, i) => ({ ...p, id: newId(), createdAt: now + i }));
  await db.plans.bulkAdd(rows);
  return rows.map((r) => r.id);
}

/** Planlanan öğün yenildi: günlüğe geçer ve plandan düşer. Geri alma için ikisini de döndürür. */
export async function eatPlan(id: string, time: string): Promise<{ plan: PlannedMeal; mealId: string } | undefined> {
  return db.transaction('rw', db.plans, db.meals, async () => {
    const plan = await db.plans.get(id);
    if (!plan) return undefined;
    const meal = await addMeal({ date: plan.date, time, type: plan.type, items: plan.items });
    await db.plans.delete(id);
    return { plan, mealId: meal.id };
  });
}

export async function undoEatPlan(r: { plan: PlannedMeal; mealId: string }): Promise<void> {
  await db.transaction('rw', db.plans, db.meals, async () => {
    await db.meals.delete(r.mealId);
    await db.plans.put(r.plan);
  });
}

/** Satırda tariften gelen gram. Eski kayıtta ayrı yazılmazdı: planda hiç geçmemiş malzeme satırının hepsi tariftendir. */
const fromRecipe = (s: ShoppingItem): number => s.recipeGrams ?? (s.source === 'manual' && s.id.startsWith('plan:') ? (s.grams ?? 0) : 0);

/** Plan payının alınmış gramı */
const boughtPlan = (s: ShoppingItem): number => s.boughtGrams ?? (s.done ? (s.grams ?? 0) - fromRecipe(s) : 0);

/**
 * Plandan gelen alışveriş satırlarını yeniler. Elle ve tariften eklenenlere dokunmaz; aynı malzemenin "alındı"
 * işareti, miktar artmadıysa korunur.
 */
export async function replacePlanShopping(list: Pick<ShoppingItem, 'id' | 'name' | 'grams' | 'aisle'>[]): Promise<void> {
  await db.transaction('rw', db.shopping, async () => {
    const old = new Map((await db.shopping.toArray()).filter((s) => s.source === 'plan' || s.id.startsWith('plan:')).map((s) => [s.id, s]));
    await db.shopping.bulkDelete([...old.keys()]);
    const now = Date.now();
    const rows = list.map((x): ShoppingItem => {
      const prev = old.get(x.id);
      old.delete(x.id);
      const share = prev ? fromRecipe(prev) : 0;
      const bought = prev ? boughtPlan(prev) : 0;
      const enough = !!prev && bought >= (x.grams ?? 0);
      const done = !!prev?.done && enough;
      const row = { ...x, source: 'plan' as const, done, createdAt: prev?.createdAt ?? now };
      // Plan payı alınmıştı, sonra tarif eklendi: yalnız tarifinki istenir
      if (enough && !done && bought) return { ...row, grams: share, recipeGrams: share, boughtGrams: bought };
      // Alınmış tarif payı, plan büyüyünce yeniden istenmez
      const recipeGrams = prev?.done && !done ? 0 : share;
      return { ...row, grams: (x.grams ?? 0) + recipeGrams, ...(recipeGrams ? { recipeGrams } : {}) };
    });
    // Plandan düşen malzemenin tarif payı kalır
    for (const { boughtGrams: _b, ...s } of old.values()) if (fromRecipe(s)) rows.push({ ...s, grams: fromRecipe(s), recipeGrams: fromRecipe(s), source: 'manual' });
    await db.shopping.bulkPut(rows);
  });
}

/** Bir tarifin malzemelerini listeye ekler; listede olan malzemenin miktarı artar. */
export async function addShopping(list: Pick<ShoppingItem, 'id' | 'name' | 'grams' | 'aisle'>[]): Promise<void> {
  await db.transaction('rw', db.shopping, async () => {
    for (const x of list) {
      const prev = await db.shopping.get(x.id);
      const bought = prev?.source === 'plan' ? boughtPlan(prev) : 0;
      await db.shopping.put({
        ...x,
        grams: prev && !prev.done ? (prev.grams ?? 0) + (x.grams ?? 0) : x.grams,
        recipeGrams: (prev && !prev.done ? fromRecipe(prev) : 0) + (x.grams ?? 0),
        ...(bought > 0 ? { boughtGrams: bought } : {}),
        source: prev?.source ?? 'manual',
        done: false,
        createdAt: prev?.createdAt ?? Date.now(),
      });
    }
  });
}
