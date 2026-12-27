import { z } from 'zod';
import type { Table } from 'dexie';
import { dataUrlToBytes, createBackup, parseBackup, type Backup, type BackupSummary } from './backup';
import { isValidTimeKey } from './dates';
import { db, getSetting, PERSONAL_TABLES } from './db';
import { LANG_KEY } from './i18n';
import { OLD_SITE, SITE } from './site';
import { THEME_KEY } from './theme';
import type { DayNote, Favorite, Food, Meal, Photo, PlannedMeal, Profile, ShoppingItem, WaterEntry, WeightEntry } from './types';

/**
 * Kayıtların eski adresten yenisine taşınması. İki sayfa aynı tarayıcıda birbiriyle `postMessage` ile konuşur; hiçbir şey sunucuya
 * gitmez. Akış: eski sayfa yenisini açar → yeni sayfa "hazir" der → eski sayfa yedeği verir → yeni sayfa doğrular, kişi onaylar,
 * kaydeder, veritabanından yeniden okuyup karşılaştırır → eski sayfaya sonucu bildirir. Eski adresteki kayıtlar hiç değişmez.
 */
const TAG = 'yemilo-tasima';
const NEW_ORIGIN = new URL(SITE).origin;
const OLD_ORIGIN = new URL(OLD_SITE).origin;

/** Yedekte olmayan tercihler. Görsel model yeni adreste yeniden indirileceği için taşınmaz, yalnız haber verilir. */
const time = z.string().refine(isValidTimeKey);
const extraSchema = z.object({
  theme: z.enum(['light', 'dark']).optional(),
  lang: z.enum(['tr', 'en']).optional(),
  hideUnfit: z.boolean().optional(),
  reminders: z.object({ meals: z.partialRecord(z.enum(['kahvalti', 'ogle', 'aksam', 'ara']), time), water: z.array(time).max(24) }).optional(),
  vision: z.boolean().optional(),
});
export type Extra = z.infer<typeof extraSchema>;

const local = (key: string) => {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
};

export async function readExtra(): Promise<Extra> {
  const raw = {
    theme: local(THEME_KEY),
    lang: local(LANG_KEY),
    hideUnfit: await getSetting<boolean | undefined>('hideUnfit', undefined),
    reminders: await getSetting<unknown>('reminders', undefined),
    vision: await getSetting('visionEnabled', false),
  };
  const all = extraSchema.safeParse(raw);
  // Bozuk bir tercih taşımayı durdurmaz
  return all.success ? all.data : {};
}

export type Counts = BackupSummary['counts'];
export type SendState =
  | { step: 'opening' | 'sending' | 'confirm' }
  | { step: 'done'; at: number }
  | { step: 'blocked' | 'silent' | 'closed' }
  | { step: 'error'; errors: string[] };

/** Yeni sayfa bu sürede ses vermezse dosyayla taşıma önerilir; sayfa sonradan açılırsa taşıma yine sürer. */
const SILENT_MS = 20_000;

/**
 * Eski adreste çalışır. Pencere dokunuşun içinde, beklemeden açılmalıdır; yoksa tarayıcı engeller. Yedek o sırada hazırlanır.
 * Dönen işlev dinlemeyi bitirir.
 */
export function sendRecords(on: (s: SendState) => void, version: string): () => void {
  const win = window.open(`${SITE}#/tasi`, '_blank');
  if (!win) {
    on({ step: 'blocked' });
    return () => {};
  }
  on({ step: 'opening' });
  const at = Date.now();
  const packed = Promise.all([createBackup({ personal: true, photos: true, appVersion: version }), readExtra()]).then(([b, extra]) => {
    const json = JSON.stringify(b);
    const check = parseBackup(json);
    return check.ok ? { json, extra } : { errors: check.errors };
  });
  packed.catch(() => {});
  let over = false;
  const stop = () => {
    over = true;
    removeEventListener('message', hear);
    clearTimeout(silent);
    clearInterval(closed);
  };
  const end = (s: SendState) => {
    if (over) return;
    stop();
    on(s);
  };
  const silent = setTimeout(() => on({ step: 'silent' }), SILENT_MS);
  // Kapandıktan hemen önce gelen sonuç kaçmasın diye bir tur beklenir
  let gone = false;
  const closed = setInterval(() => {
    if (gone) end({ step: 'closed' });
    gone = win.closed;
  }, 700);
  // Yeni sayfa saniyede bir "hazir" der; büyük yedek her seferinde yeniden gönderilmesin. Sayfa yenilenirse 10 sn sonra bir daha verilir.
  let sentAt = -Infinity;
  function hear(e: MessageEvent) {
    if (e.origin !== NEW_ORIGIN || e.source !== win || e.data?.tag !== TAG) return;
    clearTimeout(silent);
    if (e.data.type === 'hazir' && performance.now() - sentAt > 10_000) {
      sentAt = Infinity;
      on({ step: 'sending' });
      packed.then(
        (p) => {
          if (over) return;
          if (p.errors) return end({ step: 'error', errors: p.errors });
          win!.postMessage({ tag: TAG, type: 'veri', json: p.json, extra: p.extra }, NEW_ORIGIN);
          sentAt = performance.now();
        },
        () => end({ step: 'error', errors: [] }),
      );
    }
    if (e.data.type === 'geldi') on({ step: 'confirm' });
    // Başarısızsa dinleme sürer: kişi açılan sayfada yeniden deneyebilir
    if (e.data.type === 'sonuc') e.data.ok === true ? end({ step: 'done', at }) : on({ step: 'error', errors: [] });
  }
  addEventListener('message', hear);
  return stop;
}

export interface Incoming {
  backup: Backup;
  summary: BackupSummary;
  extra: Extra;
}

/** Yeni adreste, eski sayfanın açtığı pencerede çalışır. Yalnız o pencereden ve o adresten gelen ileti dinlenir. */
export function receiveRecords(on: (r: Incoming | { errors: string[] }) => void): { stop: () => void; reply: (ok: boolean) => void } {
  const from = window.opener as Window | null;
  const say = (m: object) => from?.postMessage({ tag: TAG, ...m }, OLD_ORIGIN);
  const call = setInterval(() => say({ type: 'hazir' }), 1000);
  const hear = (e: MessageEvent) => {
    if (e.origin !== OLD_ORIGIN || e.source !== from || e.data?.tag !== TAG || e.data.type !== 'veri' || typeof e.data.json !== 'string') return;
    stop();
    const r = parseBackup(e.data.json);
    if (!r.ok) {
      say({ type: 'sonuc', ok: false });
      return on({ errors: r.errors });
    }
    say({ type: 'geldi' });
    const extra = extraSchema.safeParse(e.data.extra);
    on({ backup: r.backup, summary: r.summary, extra: extra.success ? extra.data : {} });
  };
  const stop = () => {
    clearInterval(call);
    removeEventListener('message', hear);
  };
  addEventListener('message', hear);
  say({ type: 'hazir' });
  return { stop, reply: (ok) => say({ type: 'sonuc', ok }) };
}

type Row = { updatedAt?: number; createdAt?: number };
const stamp = (r: Row) => r.updatedAt ?? r.createdAt ?? 0;

/** Yedekteki satırlar, tablo ve anahtarlarıyla */
function rowsOf(b: Backup): { table: Table; key: string; rows: Row[] }[] {
  const d = b.data;
  const photos: Photo[] = b.contents.photos ? d.photos.map(({ dataUrl, ...p }) => ({ ...p, data: dataUrlToBytes(dataUrl) })) : [];
  const meals = b.contents.photos ? (d.meals as Meal[]) : (d.meals as Meal[]).map(({ photoId: _drop, ...m }) => m);
  return [
    { table: db.profile, key: 'id', rows: d.profile ? [d.profile as Profile] : [] },
    { table: db.meals, key: 'id', rows: meals },
    { table: db.photos, key: 'id', rows: photos },
    { table: db.water, key: 'id', rows: d.water as WaterEntry[] },
    { table: db.dayNotes, key: 'date', rows: d.dayNotes as DayNote[] },
    { table: db.weights, key: 'date', rows: d.weights as WeightEntry[] },
    { table: db.foods, key: 'id', rows: d.foods as Food[] },
    { table: db.favorites, key: 'foodId', rows: d.favorites as Favorite[] },
    { table: db.plans, key: 'id', rows: d.plans as PlannedMeal[] },
    { table: db.shopping, key: 'id', rows: d.shopping as ShoppingItem[] },
  ];
}

/** Buradaki satırlar, anahtarına göre. Safari tek tek okurken çok yavaş; tablo bir seferde okunur, yalnız fotoğraflar seçilerek. */
async function current(table: Table, key: string, rows: Row[]): Promise<(Row | undefined)[]> {
  const keys = rows.map((r) => (r as Record<string, unknown>)[key]);
  if (table === db.photos) return table.bulkGet(keys);
  const all = new Map((await table.toArray()).map((r) => [r[key], r as Row]));
  return keys.map((k) => all.get(k));
}

/** Alan sırası ve boş (undefined) alanlar önemsenmeden karşılaştırır; fotoğrafın her baytına bakar */
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if ('byteLength' in a && 'byteLength' in b) {
    const x = new Uint8Array(a as ArrayBuffer);
    const y = new Uint8Array(b as ArrayBuffer);
    return x.length === y.length && x.every((v, i) => v === y[i]);
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export interface Merged {
  /** Yazılan satır sayısı */
  added: number;
  /** Buradaki kayıt aynı ya da daha yeni olduğu için dokunulmayanlar */
  kept: number;
  /** Yeniden okununca bulunamayan veya farklı çıkanlar; 0 olmalı */
  wrong: number;
}

/**
 * Gelen kayıtları buradakilere ekler; hiçbir kaydı silmez. Aynı kayıt iki yerde de varsa son düzenlenen kalır, bu yüzden taşıma
 * yinelenebilir. Hepsi tek işlemde yazılır: hata olursa hiçbiri yazılmaz. Ardından veritabanından okunup tek tek karşılaştırılır.
 */
export async function mergeBackup(b: Backup, extra: Extra = {}): Promise<Merged> {
  const all = rowsOf(b);
  const out: Merged = { added: 0, kept: 0, wrong: 0 };
  await db.transaction('rw', [...PERSONAL_TABLES.map((t) => db.table(t)), db.foods, db.settings], async () => {
    for (const { table, key, rows } of all) {
      if (!rows.length) continue;
      const mine = await current(table, key, rows);
      const put = rows.filter((r, i) => !mine[i] || stamp(r) > stamp(mine[i]!));
      await table.bulkPut(put);
      out.added += put.length;
      out.kept += rows.length - put.length;
    }
    if (extra.hideUnfit !== undefined && !(await db.settings.get('hideUnfit'))) await db.settings.put({ key: 'hideUnfit', value: extra.hideUnfit });
    if (extra.reminders && !(await db.settings.get('reminders'))) await db.settings.put({ key: 'reminders', value: extra.reminders });
    await db.settings.put({ key: 'onboarded', value: true });
  });
  for (const { table, key, rows } of all) {
    if (!rows.length) continue;
    const now = await current(table, key, rows);
    out.wrong += rows.filter((r, i) => !now[i] || (!same(r, now[i]) && stamp(now[i]!) < stamp(r))).length;
  }
  return out;
}

/** Taşımadan sonra eski adreste eklenen veya düzeltilen kayıtlar */
export async function changedSince(at: number): Promise<number> {
  const n = await Promise.all([
    db.meals.filter((m) => m.updatedAt > at).count(),
    db.water.filter((w) => w.createdAt > at).count(),
    db.weights.filter((w) => w.updatedAt > at).count(),
    db.dayNotes.filter((d) => d.updatedAt > at).count(),
  ]);
  return n.reduce((a, b) => a + b, 0);
}

