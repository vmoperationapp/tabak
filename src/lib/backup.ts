import { t } from './i18n';
import { z } from 'zod';
import { db, PERSONAL_TABLES } from './db';
import { dateKey, isValidDateKey, isValidTimeKey } from './dates';
import { MICRO_KEYS, type DayNote, type Favorite, type Food, type Meal, type Photo, type PlannedMeal, type Profile, type ShoppingItem, type WaterEntry, type WeightEntry } from './types';

/**
 * Sürümlü JSON yedeği.
 *  - Dışa aktarma: kişisel kayıtların hepsi (isteğe bağlı fotoğraflarla) ya da yalnızca özel yemekler.
 *  - Geri yükleme: dosyanın tamamı önce doğrulanır, fotoğraflar çözülür; ancak her şey
 *    hazırsa tek bir veritabanı işleminde (transaction) değiştirilir. Herhangi bir adım
 *    başarısız olursa işlem geri alınır ve mevcut kayıtlar olduğu gibi kalır.
 */

/** Uygulamanın eski adı (Tabak) dosya biçiminde kalır: eski yedekler açılır, eski adresteki sürüm de yenisini açabilir */
export const BACKUP_FORMAT = 'tabak-yedek';
/** 2: favoriler ve barkodlu ürünler. 3: tarifler, vitamin-mineral, plan ve alışveriş listesi. Eski sürümler açılmaya devam eder. */
export const BACKUP_VERSION = 4;
export const MAX_BACKUP_BYTES = 150 * 1024 * 1024;

const dateStr = z.string().refine(isValidDateKey, t('geçersiz tarih'));
const timeStr = z.string().refine(isValidTimeKey, t('geçersiz saat'));
const num = (min: number, max: number) => z.number().finite().min(min).max(max);
const ts = z.number().int().nonnegative();

const nutrients = z.object({
  kcal: num(0, 1000),
  protein: num(0, 101),
  carb: num(0, 101),
  fat: num(0, 101),
});

const allergen = z.enum(['gluten', 'sut', 'yumurta', 'sert_kabuklu', 'yer_fistigi', 'susam', 'balik', 'soya']);
const mealType = z.enum(['kahvalti', 'ogle', 'aksam', 'ara']);

/** 100 g'daki en yüksek değer mg cinsinden sodyumdur (sofra tuzu ≈ 39.000) */
const micros = z.partialRecord(z.enum(MICRO_KEYS), num(0, 200000));

const mealItem = z.object({
  uid: z.string().min(1).max(100),
  foodId: z.string().min(1).max(100),
  name: z.string().min(1).max(2000),
  per100: nutrients,
  measureLabel: z.string().min(1).max(60),
  measureGrams: num(0.01, 5000),
  // Gram ölçüsünde miktar = gram; formlar 5000 g'a izin verir
  quantity: num(0, 10000),
  grams: num(0, 10000),
  micros: micros.optional(),
  guess: z.enum(['typical', 'small', 'medium', 'large']).optional(),
});

const meal = z.object({
  id: z.string().min(1).max(100),
  date: dateStr,
  time: timeStr,
  type: mealType,
  items: z.array(mealItem).max(100),
  photoId: z.string().min(1).max(100).optional(),
  note: z.string().max(20000).optional(),
  createdAt: ts,
  updatedAt: ts,
});

const food = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(2000),
  category: z.enum([
    'kahvalti', 'corba', 'ana_yemek', 'sebze', 'tahil', 'et_balik', 'hamur_isi',
    'salata_meze', 'tatli', 'meyve', 'kuruyemis', 'icecek', 'yag_sos',
  ]),
  per100: nutrients,
  measures: z.array(z.object({ label: z.string().min(1).max(60), labelEn: z.string().max(60).optional(), grams: num(0.01, 5000) })).max(20),
  aliases: z.array(z.string().max(60)).max(30).optional(),
  allergens: z.array(allergen).optional(),
  vegetarian: z.boolean(),
  diet: z.enum(['et', 'deniz', 'vejetaryen', 'vegan']).optional(),
  pork: z.boolean().optional(),
  addon: z.boolean().optional(),
  note: z.string().max(500).optional(),
  nameEn: z.string().max(200).optional(),
  source: z.enum(['ozel', 'off', 'usda']),
  barcode: z.string().regex(/^\d{8,14}$/, t('geçersiz barkod')).optional(),
  brand: z.string().max(80).optional(),
  micros: micros.optional(),
  recipe: z
    .object({
      servings: num(0.5, 100),
      yieldGrams: num(1, 50000).optional(),
      items: z.array(mealItem).min(1).max(60),
      steps: z.string().max(5000).optional(),
    })
    .optional(),
  allergensPartial: z.boolean().optional(),
  createdAt: ts.optional(),
  updatedAt: ts.optional(),
});

const water = z.object({ id: z.string().min(1).max(100), date: dateStr, time: timeStr, ml: num(0, 10000), createdAt: ts });

const dayNote = z.object({
  date: dateStr,
  bloating: z.enum(['yok', 'hafif', 'orta', 'belirgin']).optional(),
  text: z.string().max(2000).optional(),
  updatedAt: ts,
});

const favorite = z.object({ foodId: z.string().min(1).max(100), createdAt: ts });

const plan = z.object({
  id: z.string().min(1).max(100),
  date: dateStr,
  type: mealType,
  items: z.array(mealItem).min(1).max(100),
  templateId: z.string().max(100).optional(),
  createdAt: ts,
});

const shoppingItem = z.object({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(2000),
  grams: num(0, 1_000_000).optional(),
  aisle: z.string().max(40),
  source: z.enum(['plan', 'manual']),
  done: z.boolean(),
  createdAt: ts,
});

const weight = z.object({ date: dateStr, kg: num(20, 400), createdAt: ts, updatedAt: ts });

const profile = z.object({
  id: z.literal('me'),
  name: z.string().max(80).optional(),
  age: num(1, 120),
  sex: z.enum(['female', 'male', 'unspecified']),
  heightCm: num(50, 260),
  weightKg: num(20, 400),
  activity: z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active']),
  goal: z.enum(['maintain', 'lose']),
  pace: z.union([z.literal(0.25), z.literal(0.5)]),
  eligibility: z.object({
    pregnantOrBreastfeeding: z.boolean(),
    eatingDisorderHistory: z.boolean(),
    medicalDiet: z.boolean(),
  }),
  targetsMode: z.enum(['auto', 'manual']),
  manual: z
    .object({
      kcal: num(0, 10000),
      protein: num(0, 1000).optional(),
      carb: num(0, 2000).optional(),
      fat: num(0, 1000).optional(),
    })
    .optional(),
  water: z.object({
    goalMl: num(0, 10000),
    source: z.enum(['self', 'doctor']),
    doctorKind: z.enum(['min', 'max']).optional(),
  }),
  vegetarian: z.boolean(),
  diet: z.enum(['balik', 'vejetaryen', 'vegan']).optional(),
  noPork: z.boolean().optional(),
  allergens: z.array(allergen),
  pantry: z.array(z.string().max(60)).max(100),
  createdAt: ts,
  updatedAt: ts,
});

const photo = z.object({
  id: z.string().min(1).max(100),
  mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  width: z.number().int().min(1).max(10000),
  height: z.number().int().min(1).max(10000),
  createdAt: ts,
  dataUrl: z.string().regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, t('geçersiz fotoğraf verisi')).max(20_000_000),
});

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int(),
  exportedAt: z.string(),
  appVersion: z.string().optional(),
  contents: z.object({ personal: z.boolean(), photos: z.boolean() }),
  data: z.object({
    profile: profile.nullable().optional(),
    meals: z.array(meal).default([]),
    water: z.array(water).default([]),
    dayNotes: z.array(dayNote).default([]),
    weights: z.array(weight).default([]),
    foods: z.array(food).default([]),
    favorites: z.array(favorite).default([]),
    plans: z.array(plan).default([]),
    shopping: z.array(shoppingItem).default([]),
    photos: z.array(photo).default([]),
  }),
});

export type Backup = z.infer<typeof backupSchema>;

export interface BackupSummary {
  exportedAt: string;
  personal: boolean;
  photos: boolean;
  counts: { meals: number; water: number; weights: number; dayNotes: number; foods: number; plans: number; shopping: number; photos: number; profile: boolean };
  firstDate?: string;
  lastDate?: string;
}

export function summarize(b: Backup): BackupSummary {
  const dates = [...b.data.meals.map((x) => x.date), ...b.data.water.map((x) => x.date), ...b.data.weights.map((x) => x.date)].sort();
  return {
    exportedAt: b.exportedAt,
    personal: b.contents.personal,
    photos: b.contents.photos,
    counts: {
      meals: b.data.meals.length,
      water: b.data.water.length,
      weights: b.data.weights.length,
      dayNotes: b.data.dayNotes.length,
      foods: b.data.foods.length,
      plans: b.data.plans.length,
      shopping: b.data.shopping.length,
      photos: b.data.photos.length,
      profile: !!b.data.profile,
    },
    firstDate: dates[0],
    lastDate: dates[dates.length - 1],
  };
}

// ---- Base64 yardımcıları (tarayıcı ve Node testlerinde çalışır) ----

export function bytesToDataUrl(data: ArrayBuffer, mime: string): string {
  const bytes = new Uint8Array(data);
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return `data:${mime};base64,${btoa(bin)}`;
}

export function dataUrlToBytes(dataUrl: string): ArrayBuffer {
  const comma = dataUrl.indexOf(',');
  const bin = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

// ---- Dışa aktarma ----

export interface ExportOptions {
  personal: boolean;
  photos: boolean;
  appVersion?: string;
  now?: Date;
}

export async function createBackup(opts: ExportOptions): Promise<Backup> {
  const includePhotos = opts.personal && opts.photos;
  const foods = await db.foods.toArray();
  const data: Backup['data'] = { meals: [], water: [], dayNotes: [], weights: [], foods: foods as Backup['data']['foods'], favorites: [], plans: [], shopping: [], photos: [] };

  if (opts.personal) {
    data.profile = (await db.profile.get('me')) ?? null;
    data.meals = await db.meals.toArray();
    data.water = await db.water.toArray();
    data.dayNotes = await db.dayNotes.toArray();
    data.weights = await db.weights.toArray();
    data.favorites = await db.favorites.toArray();
    data.plans = await db.plans.toArray();
    data.shopping = await db.shopping.toArray();
    if (includePhotos) {
      const photos = await db.photos.toArray();
      data.photos = await Promise.all(
        photos.map(async (p) => ({
          id: p.id,
          mime: p.mime as 'image/jpeg',
          width: p.width,
          height: p.height,
          createdAt: p.createdAt,
          dataUrl: bytesToDataUrl(p.data, p.mime),
        })),
      );
    } else {
      data.meals = data.meals.map(({ photoId: _drop, ...rest }) => rest);
    }
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: (opts.now ?? new Date()).toISOString(),
    appVersion: opts.appVersion,
    contents: { personal: opts.personal, photos: includePhotos },
    data,
  };
}

export function backupFileName(b: Pick<Backup, 'contents' | 'exportedAt'>): string {
  const parsed = new Date(b.exportedAt);
  const day = Number.isNaN(parsed.getTime()) ? b.exportedAt.slice(0, 10) : dateKey(parsed);
  const kind = !b.contents.personal ? 'ozel-yemekler' : b.contents.photos ? 'tam-fotografli' : 'tam-fotografsiz';
  return `yemilo-yedek-${kind}-${day}.json`;
}

// ---- Doğrulama ----

export type ParseResult = { ok: true; backup: Backup; summary: BackupSummary } | { ok: false; errors: string[] };

function pathText(path: PropertyKey[]): string {
  return path.map((p) => (typeof p === 'number' ? `[${p}]` : `.${String(p)}`)).join('').replace(/^\./, '');
}

export function parseBackup(text: string): ParseResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, errors: [t('Dosya çok büyük (150 MB üstü).')] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: [t('Dosya geçerli bir JSON değil; bozulmuş veya yarım kalmış olabilir.')] };
  }
  if (!raw || typeof raw !== 'object' || (raw as { format?: unknown }).format !== BACKUP_FORMAT) {
    return { ok: false, errors: [t('Bu dosya bir Yemilo yedeği değil.')] };
  }
  const version = (raw as { version?: unknown }).version;
  if (typeof version !== 'number' || version > BACKUP_VERSION) {
    return {
      ok: false,
      errors: [t('Yedek sürümü ({0}) bu uygulama sürümüyle açılamıyor. Uygulamayı güncelleyip tekrar deneyin.', String(version))],
    };
  }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    const errors = parsed.error.issues.slice(0, 6).map((i) => `${pathText(i.path) || 'dosya'}: ${i.message}`);
    if (parsed.error.issues.length > 6) errors.push(t('… ve {0} sorun daha', parsed.error.issues.length - 6));
    return { ok: false, errors };
  }
  const b = parsed.data;
  const errors: string[] = [];

  if (!b.contents.personal) {
    const personalCount = b.data.meals.length + b.data.water.length + b.data.weights.length + b.data.dayNotes.length + b.data.photos.length + b.data.favorites.length + b.data.plans.length + b.data.shopping.length;
    if (personalCount > 0 || b.data.profile) errors.push(t('Yalnızca özel yemek içerdiği belirtilen yedekte kişisel kayıt var.'));
  }
  const photoIds = new Set(b.data.photos.map((p) => p.id));
  if (b.contents.photos) {
    const missing = b.data.meals.filter((m) => m.photoId && !photoIds.has(m.photoId)).length;
    if (missing > 0) errors.push(t('{0} öğünün fotoğrafı yedekte yok.', missing));
  }
  const dupMeals = new Set<string>();
  for (const m of b.data.meals) {
    if (dupMeals.has(m.id)) {
      errors.push(t('Aynı kimlikli birden fazla öğün var ({0}).', m.id));
      break;
    }
    dupMeals.add(m.id);
  }
  const dupWeights = new Set<string>();
  for (const w of b.data.weights) {
    if (dupWeights.has(w.date)) {
      errors.push(t('Aynı tarihli birden fazla kilo kaydı var ({0}).', w.date));
      break;
    }
    dupWeights.add(w.date);
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, backup: b, summary: summarize(b) };
}

// ---- Geri yükleme ----

export async function restoreBackup(b: Backup): Promise<void> {
  // Önce tüm fotoğrafları çöz; hata olursa veritabanına hiç dokunulmaz.
  const photos: Photo[] = b.contents.photos
    ? b.data.photos.map((p) => ({ id: p.id, mime: p.mime, width: p.width, height: p.height, createdAt: p.createdAt, data: dataUrlToBytes(p.dataUrl) }))
    : [];
  const meals: Meal[] = b.contents.photos ? (b.data.meals as Meal[]) : (b.data.meals as Meal[]).map(({ photoId: _d, ...rest }) => rest);
  const foods = b.data.foods as Food[];

  if (!b.contents.personal) {
    // Aynı kimlikli yemekte (ör. aynı barkod) son düzenlenen kalır; kullanıcının düzeltmesi ezilmez
    await db.transaction('rw', db.foods, async () => {
      for (const f of foods) {
        const mine = await db.foods.get(f.id);
        if (!mine || (f.updatedAt ?? 0) > (mine.updatedAt ?? 0)) await db.foods.put(f);
      }
    });
    return;
  }

  await db.transaction('rw', [...PERSONAL_TABLES.map((t) => db.table(t)), db.foods], async () => {
    for (const t of PERSONAL_TABLES) await db.table(t).clear();
    await db.foods.clear();
    if (b.data.profile) await db.profile.add(b.data.profile as Profile);
    await db.meals.bulkAdd(meals);
    await db.water.bulkAdd(b.data.water as WaterEntry[]);
    await db.dayNotes.bulkAdd(b.data.dayNotes as DayNote[]);
    await db.weights.bulkAdd(b.data.weights as WeightEntry[]);
    await db.foods.bulkAdd(foods);
    await db.favorites.bulkPut(b.data.favorites as Favorite[]);
    await db.plans.bulkPut(b.data.plans as PlannedMeal[]);
    await db.shopping.bulkPut(b.data.shopping as ShoppingItem[]);
    await db.photos.bulkAdd(photos);
  });
}

/** Bu cihazdaki tüm kayıtları siler (profil, öğün, fotoğraf, su, kilo, notlar, özel yemekler, ayarlar). */
export async function deleteAllData(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
}
