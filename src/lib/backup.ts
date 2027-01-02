import { lang, t } from './i18n';
import { z } from 'zod';
import { db, getSetting, PERSONAL_TABLES } from './db';
import { dateKey, isValidDateKey, isValidTimeKey } from './dates';
import { logError } from './errorLog';
import { fmtDateLong } from './format';
import { refreshRecipes } from './repo';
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

/** Yeni adreste: taşımayla gelen satırların özeti (`move.ts`). Yedek yüklenince geçersizleşir. */
export const MOVED_IN = 'movedIn';
/** Yedeğin yüklendiği an: kayıtların hepsi o dosyada olduğu için yedek hatırlatması buradan sayılır */
export const RESTORED_AT = 'restoredAt';

// Sınırlar yalnız bozuk dosyayı yakalar. Formların kabul ettiği tek bir kayıt bile dışarıda kalırsa yedek ve taşıma tümden
// kapanır: suyunu çok çeken tarifte 100 g değerleri 1.000 kcal'yi, artı düğmesiyle büyütülen miktar 10.000 g'ı geçebilir.
const dateStr = z.string().refine(isValidDateKey);
const timeStr = z.string().refine(isValidTimeKey);
const num = (min: number, max: number) => z.number().finite().min(min).max(max);
const amount = num(0, 1e9);
const text = z.string().max(100_000);
const title = z.string().min(1).max(20_000);
const id = z.string().min(1).max(1000);
const ts = z.number().int().nonnegative();

const nutrients = z.object({ kcal: amount, protein: amount, carb: amount, fat: amount });

const allergen = z.enum(['gluten', 'sut', 'yumurta', 'sert_kabuklu', 'yer_fistigi', 'susam', 'balik', 'soya']);
const mealType = z.enum(['kahvalti', 'ogle', 'aksam', 'ara']);

const micros = z.partialRecord(z.enum(MICRO_KEYS), amount);

const mealItem = z.object({
  uid: id,
  foodId: id,
  name: title,
  per100: nutrients,
  measureLabel: title,
  measureGrams: amount,
  quantity: amount,
  grams: amount,
  micros: micros.optional(),
  guess: z.enum(['typical', 'small', 'medium', 'large']).optional(),
});

const meal = z.object({
  id,
  date: dateStr,
  time: timeStr,
  type: mealType,
  items: z.array(mealItem).max(10_000),
  photoId: id.optional(),
  note: text.optional(),
  createdAt: ts,
  updatedAt: ts,
});

const food = z.object({
  id,
  name: title,
  category: z.enum([
    'kahvalti', 'corba', 'ana_yemek', 'sebze', 'tahil', 'et_balik', 'hamur_isi',
    'salata_meze', 'tatli', 'meyve', 'kuruyemis', 'icecek', 'yag_sos',
  ]),
  per100: nutrients,
  measures: z.array(z.object({ label: title, labelEn: text.optional(), grams: amount })).max(1000),
  aliases: z.array(text).max(1000).optional(),
  allergens: z.array(allergen).optional(),
  vegetarian: z.boolean(),
  diet: z.enum(['et', 'deniz', 'vejetaryen', 'vegan']).optional(),
  pork: z.boolean().optional(),
  addon: z.boolean().optional(),
  note: text.optional(),
  nameEn: text.optional(),
  source: z.enum(['ozel', 'off', 'usda']),
  barcode: z.string().regex(/^\d{8,14}$/).optional(),
  brand: text.optional(),
  micros: micros.optional(),
  recipe: z
    .object({
      servings: amount,
      yieldGrams: amount.optional(),
      items: z.array(mealItem).max(10_000),
      steps: text.optional(),
    })
    .optional(),
  allergensPartial: z.boolean().optional(),
  createdAt: ts.optional(),
  updatedAt: ts.optional(),
});

const water = z.object({ id, date: dateStr, time: timeStr, ml: amount, createdAt: ts });

const dayNote = z.object({
  date: dateStr,
  bloating: z.enum(['yok', 'hafif', 'orta', 'belirgin']).optional(),
  text: text.optional(),
  updatedAt: ts,
});

const favorite = z.object({ foodId: id, createdAt: ts });

const plan = z.object({
  id,
  date: dateStr,
  type: mealType,
  items: z.array(mealItem).max(10_000),
  templateId: text.optional(),
  createdAt: ts,
  updatedAt: ts.optional(),
});

const shoppingItem = z.object({
  id,
  name: title,
  grams: amount.optional(),
  recipeGrams: amount.optional(),
  boughtGrams: amount.optional(),
  aisle: text,
  source: z.enum(['plan', 'manual']),
  done: z.boolean(),
  createdAt: ts,
});

const weight = z.object({ date: dateStr, kg: num(1, 1000), createdAt: ts, updatedAt: ts });

const profile = z.object({
  id: z.literal('me'),
  name: text.optional(),
  age: num(1, 120),
  sex: z.enum(['female', 'male', 'unspecified']),
  heightCm: num(30, 300),
  weightKg: num(1, 1000),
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
      kcal: amount,
      protein: amount.optional(),
      carb: amount.optional(),
      fat: amount.optional(),
    })
    .optional(),
  water: z.object({
    goalMl: amount,
    source: z.enum(['self', 'doctor']),
    doctorKind: z.enum(['min', 'max']).optional(),
  }),
  vegetarian: z.boolean(),
  diet: z.enum(['balik', 'vejetaryen', 'vegan']).optional(),
  noPork: z.boolean().optional(),
  allergens: z.array(allergen),
  pantry: z.array(text).max(10_000),
  createdAt: ts,
  updatedAt: ts,
});

const reminders = z.object({ meals: z.partialRecord(mealType, timeStr), water: z.array(timeStr).max(24) });
/** Kişinin kurduğu tercihler; taşımada da kullanılır (`move.ts`). Eski yedekte yoktur, bozuk tercih kayıtların açılmasını engellemez. */
export const prefsSchema = z.object({
  hideUnfit: z.boolean().optional().catch(undefined),
  reminders: reminders.optional().catch(undefined),
});

/** Fotoğrafın baytları dışındaki alanları; taşımada fotoğraflar JSON'a çevrilmeden gelir */
export const photoInfo = z.object({
  id,
  mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  width: z.number().int().min(1).max(10000),
  height: z.number().int().min(1).max(10000),
  createdAt: ts,
});
const photo = photoInfo.extend({
  dataUrl: z.string().regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/).max(20_000_000),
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
    settings: prefsSchema.optional().catch(undefined),
  }),
});

export type Backup = z.infer<typeof backupSchema>;

export interface BackupSummary {
  exportedAt: string;
  personal: boolean;
  photos: boolean;
  counts: { meals: number; water: number; weights: number; dayNotes: number; foods: number; favorites: number; plans: number; shopping: number; photos: number; profile: boolean };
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
      favorites: b.data.favorites.length,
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
  /** Fotoğraflar ayrıca gönderilecek: baytları yedeğe girmez ama öğündeki bağlantıları kalır */
  keepPhotoIds?: boolean;
}

/** Kapatılan öğünün saati `undefined` durur (Reminders.tsx); şema boş alan kabul etmez, JSON'a çevirince düşer */
export async function readPrefs(): Promise<z.infer<typeof prefsSchema>> {
  const raw = { hideUnfit: await getSetting<unknown>('hideUnfit', undefined), reminders: await getSetting<unknown>('reminders', undefined) };
  return prefsSchema.parse(JSON.parse(JSON.stringify(raw)));
}

export async function createBackup(opts: ExportOptions): Promise<Backup> {
  const includePhotos = opts.personal && opts.photos;
  // Barkodla ve USDA'dan eklenenler kişinin ne yediğini gösterir; paylaşılacak dosyaya yalnız kendi yazdıkları girer
  const foods = opts.personal ? await db.foods.toArray() : await db.foods.filter((f) => f.source === 'ozel').toArray();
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
    data.settings = await readPrefs();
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
    }
    // Fotoğrafı olmayan bağlantı yedeği geçersiz yapardı
    const ids = new Set<string>(includePhotos || opts.keepPhotoIds ? ((await db.photos.toCollection().primaryKeys()) as string[]) : []);
    data.meals = data.meals.map(({ photoId, ...rest }) => (photoId && ids.has(photoId) ? { ...rest, photoId } : rest));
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

export type Packed = { ok: true; backup: Backup; json: string } | { ok: false; errors: string[]; photosTooBig?: boolean };

/** Yedeği dosyaya hazırlar. Geri yüklenemeyecek bir yedek kimseye verilmez: aynı doğrulamadan burada geçer. */
export async function packBackup(opts: ExportOptions): Promise<Packed> {
  if (opts.personal && opts.photos) {
    let bytes = 0;
    await db.photos.each((p) => void (bytes += p.data.byteLength));
    // Base64 dörtte üç oranında büyür. Önceden bakılır: birkaç yüz MB'lık metin telefonda sekmeyi kapatır
    if ((bytes * 4) / 3 > MAX_BACKUP_BYTES * 0.95) return { ok: false, errors: [t('Fotoğraflar tek dosyaya sığmıyor.')], photosTooBig: true };
  }
  const backup = await createBackup(opts);
  const json = JSON.stringify(backup);
  const check = parseBackup(json);
  return check.ok ? { ok: true, backup, json } : { ok: false, errors: check.errors };
}

export function backupFileName(b: Pick<Backup, 'contents' | 'exportedAt'> & { data: Pick<Backup['data'], 'photos'> }, locked = false): string {
  const parsed = new Date(b.exportedAt);
  const day = Number.isNaN(parsed.getTime()) ? b.exportedAt.slice(0, 10) : dateKey(parsed);
  const photos = b.contents.photos && !!b.data.photos?.length;
  if (lang === 'en') return `yemilo-backup-${!b.contents.personal ? 'custom-foods' : photos ? 'full-with-photos' : 'full-no-photos'}-${day}${locked ? '-encrypted' : ''}.json`;
  return `yemilo-yedek-${!b.contents.personal ? 'ozel-yemekler' : photos ? 'tam-fotografli' : 'tam-fotografsiz'}-${day}${locked ? '-sifreli' : ''}.json`;
}

// ---- Doğrulama ----

export type ParseResult = { ok: true; backup: Backup; summary: BackupSummary } | { ok: false; errors: string[] };

const KINDS: Record<string, string> = {
  meals: t('Öğün'),
  water: t('Su kaydı'),
  weights: t('Kilo kaydı'),
  dayNotes: t('Gün notu'),
  foods: t('Yemek'),
  favorites: t('Favori'),
  plans: t('Planlanan öğün'),
  shopping: t('Alışveriş kalemi'),
  photos: t('Fotoğraf'),
};
const FIELDS: Record<string, string> = {
  date: t('tarih'),
  time: t('saat'),
  name: t('ad'),
  kg: t('kilo'),
  weightKg: t('kilo'),
  heightCm: t('boy'),
  age: t('yaş'),
  kcal: t('enerji'),
  protein: t('protein'),
  carb: t('karbonhidrat'),
  fat: t('yağ'),
  ml: t('miktar'),
  goalMl: t('su hedefi'),
  quantity: t('miktar'),
  grams: t('miktar'),
  measureGrams: t('miktar'),
  yieldGrams: t('pişmiş ağırlık'),
  barcode: t('barkod'),
};

/** "Öğün (29 Kasım 2026, Simit): enerji geçersiz." Kişi kaydı bulup düzeltebilsin diye alan yolu değil adı yazılır. */
function issueText(raw: unknown, path: PropertyKey[]): string {
  const [, table, index] = path;
  const field = FIELDS[String([...path].reverse().find((p) => typeof p === 'string'))];
  if (table === 'profile') return field ? t('{0}: {1} geçersiz.', t('Profil'), field) : t('{0}: kayıt bozuk.', t('Profil'));
  const kind = KINDS[String(table)];
  if (!kind || typeof index !== 'number') return t('Dosya eksik ya da bozuk.');
  const at = (o: unknown, k: PropertyKey): unknown => (o as Record<PropertyKey, unknown> | undefined)?.[k];
  const row = at(at(at(raw, 'data'), table!), index);
  const items = path.indexOf('items');
  const name = (o: unknown) => (typeof at(o, 'name') === 'string' ? (at(o, 'name') as string).trim().slice(0, 60) : '');
  const date = at(row, 'date');
  const which = [typeof date === 'string' && isValidDateKey(date) ? fmtDateLong(date, true) : '', name(row), items > 0 ? name(at(path.slice(3, items + 1).reduce(at, row), path[items + 1])) : ''].filter(Boolean).join(', ') || name(at(at(row, 'items'), 0)) || `${index + 1}.`;
  const label = `${kind} (${which})`;
  return field ? t('{0}: {1} geçersiz.', label, field) : t('{0}: kayıt bozuk.', label);
}

export function parseBackup(text: string): ParseResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, errors: [t('Dosya çok büyük (150 MB üstü).')] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: [t('Dosya bozuk ya da yarım kalmış.')] };
  }
  if (!raw || typeof raw !== 'object' || (raw as { format?: unknown }).format !== BACKUP_FORMAT) {
    return { ok: false, errors: [t('Bu dosya bir Yemilo yedeği değil.')] };
  }
  const version = (raw as { version?: unknown }).version;
  if (typeof version !== 'number') return { ok: false, errors: [t('Dosya eksik ya da bozuk.')] };
  if (version > BACKUP_VERSION) return { ok: false, errors: [t('Bu yedek daha yeni bir sürümle alınmış. Önce uygulamayı güncelleyin.')] };
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    // Alan yolu kişiye değil, Hata kayıtları'na yazılır
    void logError(new Error(`Yedek: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')} ${i.code}`).join('; ')}`));
    const all = [...new Set(parsed.error.issues.map((i) => issueText(raw, i.path)))];
    return { ok: false, errors: all.length > 5 ? [...all.slice(0, 5), t('… ve {0} sorun daha', all.length - 5)] : all };
  }
  const b = parsed.data;
  const errors: string[] = [];

  if (!b.contents.personal) {
    const personalCount = b.data.meals.length + b.data.water.length + b.data.weights.length + b.data.dayNotes.length + b.data.photos.length + b.data.favorites.length + b.data.plans.length + b.data.shopping.length;
    if (personalCount > 0 || b.data.profile) errors.push(t('Dosya eksik ya da bozuk.'));
  }
  const photoIds = new Set(b.data.photos.map((p) => p.id));
  if (b.contents.photos) {
    const missing = b.data.meals.filter((m) => m.photoId && !photoIds.has(m.photoId)).length;
    if (missing > 0) errors.push(t('{0} öğünün fotoğrafı yedekte yok.', missing));
  }
  const dupMeals = new Set<string>();
  for (const m of b.data.meals) {
    if (dupMeals.has(m.id)) {
      errors.push(t('{0} tarihli öğün iki kez yazılmış.', fmtDateLong(m.date, true)));
      break;
    }
    dupMeals.add(m.id);
  }
  const dupWeights = new Set<string>();
  for (const w of b.data.weights) {
    if (dupWeights.has(w.date)) {
      errors.push(t('{0} için iki kilo kaydı var.', fmtDateLong(w.date, true)));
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
      await refreshRecipes();
    });
    return;
  }

  await db.transaction('rw', [...PERSONAL_TABLES.map((t) => db.table(t)), db.foods, db.settings], async () => {
    for (const t of PERSONAL_TABLES) await db.table(t).clear();
    // Yedekte olmayan satır "burada silinmiş" sayılmasın; sonra yapılan taşıma onu geri getirebilsin
    await db.settings.delete(MOVED_IN);
    await db.foods.clear();
    if (b.data.profile) await db.profile.add(b.data.profile as Profile);
    await db.meals.bulkAdd(meals);
    await db.water.bulkAdd(b.data.water as WaterEntry[]);
    await db.dayNotes.bulkAdd(b.data.dayNotes as DayNote[]);
    await db.weights.bulkAdd(b.data.weights as WeightEntry[]);
    await db.foods.bulkAdd(foods);
    await refreshRecipes();
    await db.favorites.bulkPut(b.data.favorites as Favorite[]);
    await db.plans.bulkPut(b.data.plans as PlannedMeal[]);
    await db.shopping.bulkPut(b.data.shopping as ShoppingItem[]);
    await db.photos.bulkAdd(photos);
    // Yedekte olmayan tercihin cihazdaki hâli kalır
    for (const [key, value] of Object.entries(b.data.settings ?? {})) if (value !== undefined) await db.settings.put({ key, value });
    const now = Date.now();
    const made = Date.parse(b.exportedAt);
    await db.settings.bulkPut([
      { key: 'onboarded', value: true },
      { key: RESTORED_AT, value: now },
      // Buradaki kayıtların yedeği artık bu dosyadır
      ...(made > 0 ? [{ key: 'lastBackupAt', value: Math.min(made, now) }] : []),
    ]);
  });
}

/** Bu cihazdaki tüm kayıtları siler (profil, öğün, fotoğraf, su, kilo, notlar, özel yemekler, ayarlar). */
export async function deleteAllData(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
  // Kayıtlar silindi; dosya ya da bildirim temizlenemezse bu, "silinemedi" diye gösterilmez
  if (__NATIVE__) await import('./native').then((m) => m.clearTraces()).catch(logError);
}
