import { z } from 'zod';
import type { Table } from 'dexie';
import { createBackup, dataUrlToBytes, MOVED_IN, packBackup, parseBackup, photoInfo, prefsSchema, readPrefs, summarize, type Backup, type BackupSummary } from './backup';
import { db, getSetting, PERSONAL_TABLES, setSetting } from './db';
import { logError } from './errorLog';
import { dietOf } from './foodFit';
import { UNITS_KEY } from './format';
import { LANG_KEY } from './i18n';
import { withoutFit } from './recipes';
import { refreshRecipes } from './repo';
import { movedAt, OLD_SITE, SITE } from './site';
import { THEME_KEY } from './theme';
import type { Food, Meal, Photo, Profile, WeightEntry } from './types';

/**
 * Kayıtların eski adresten yenisine taşınması. İki sayfa aynı tarayıcıda birbiriyle `postMessage` ile konuşur; hiçbir şey sunucuya
 * gitmez. Akış: eski sayfa yenisini açar → yeni sayfa "hazir" der → eski sayfa yedeği verir → yeni sayfa doğrular, kişi onaylar,
 * kaydeder, veritabanından yeniden okuyup karşılaştırır → eski sayfaya sonucu bildirir. Eski adresteki kayıtlar hiç değişmez.
 * İki sayfa farklı sürümde olabilir: yeni sayfa "hazir" derken fotoğrafları parça parça alabildiğini bildirir (`parts`);
 * bildirmeyene 1.8.0'daki gibi tek dosya verilir, 1.8.0'dan gelen tek dosya da alınır.
 */
const TAG = 'yemilo-tasima';
const NEW_ORIGIN = new URL(SITE).origin;
const OLD_ORIGIN = new URL(OLD_SITE).origin;

/** Tercihler; `prefsSchema` içindekiler yedekte de vardır. Görsel model yeni adreste yeniden indirileceği için taşınmaz, yalnız haber verilir. */
const extraSchema = prefsSchema.extend({
  theme: z.enum(['light', 'dark']).optional().catch(undefined),
  lang: z.enum(['tr', 'en']).optional().catch(undefined),
  /** 1.9.0 ve öncesi göndermez, gelince de yok sayar */
  units: z.enum(['metric', 'us']).optional().catch(undefined),
  vision: z.boolean().optional().catch(undefined),
  /** Tercih değil: eski adresten önceki taşımanın anı (`unchanged`). 1.9.0 ve öncesi göndermez, gelince de yok sayar */
  movedAt: z.number().positive().optional().catch(undefined),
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
  // Bozuk bir tercih taşımayı da öteki tercihleri de durdurmaz
  return extraSchema.parse({
    ...(await readPrefs()),
    theme: local(THEME_KEY),
    lang: local(LANG_KEY),
    units: local(UNITS_KEY),
    vision: await getSetting('visionEnabled', false),
    movedAt: movedAt() ?? undefined,
  });
}

export type Counts = BackupSummary['counts'];
export type SendState =
  | { step: 'opening' | 'sending' | 'confirm' }
  | { step: 'done'; at: number }
  | { step: 'blocked' | 'silent' | 'closed' }
  | { step: 'error'; errors: string[] };

/** Yeni sayfa bu sürede ses vermezse dosyayla taşıma önerilir; sayfa sonradan açılırsa taşıma yine sürer. */
const SILENT_MS = 20_000;
/** Bir iletide giden fotoğraf: birkaç MB. Hepsi bir arada olsa telefonun belleği yetmeyebilirdi. */
const BATCH = 10;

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
  const say = (m: object, transfer: Transferable[] = []) => win.postMessage({ tag: TAG, ...m }, NEW_ORIGIN, transfer);
  const core = createBackup({ personal: true, photos: false, keepPhotoIds: true, appVersion: version });
  core.catch(() => {});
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
  let run = 0;
  let got: (() => void) | undefined;

  async function send(parts: boolean) {
    const mine = ++run;
    const extra = await readExtra();
    if (!parts) {
      const p = await packBackup({ personal: true, photos: true, appVersion: version });
      if (over) return;
      if (!p.ok) return fail(p.errors);
      say({ type: 'veri', json: p.json, extra });
      sentAt = performance.now();
      return;
    }
    const json = JSON.stringify(await core);
    const check = parseBackup(json);
    if (over) return;
    if (!check.ok) return fail(check.errors);
    const ids = (await db.photos.toCollection().primaryKeys()) as string[];
    say({ type: 'veri', json, extra, run: mine, photos: ids.length });
    sentAt = performance.now();
    for (let i = 0; i < ids.length; i += BATCH) {
      const list = (await db.photos.bulkGet(ids.slice(i, i + BATCH))).filter((p) => !!p);
      const taken = new Promise<void>((ok) => (got = ok));
      if (over || mine !== run) return;
      say({ type: 'foto', run: mine, list }, list.map((p) => p.data));
      await taken;
      if (over || mine !== run) return;
    }
    say({ type: 'tamam', run: mine });
  }
  // Yeni sayfaya da söylenir; yoksa kayıtları beklemeyi sürdürürdü
  function fail(errors: string[]) {
    say({ type: 'hata', errors });
    end({ step: 'error', errors });
  }

  function hear(e: MessageEvent) {
    if (e.origin !== NEW_ORIGIN || e.source !== win || e.data?.tag !== TAG) return;
    clearTimeout(silent);
    if (e.data.type === 'hazir' && performance.now() - sentAt > 10_000) {
      sentAt = Infinity;
      on({ step: 'sending' });
      send(e.data.parts === true).catch((x) => {
        void logError(x);
        if (!over) fail([]);
      });
    }
    if (e.data.type === 'aldim' && e.data.run === run) got?.();
    if (e.data.type === 'geldi') on({ step: 'confirm' });
    // Başarısızsa dinleme sürer: kişi açılan sayfada yeniden deneyebilir
    if (e.data.type === 'sonuc') {
      if (e.data.ok !== true) return on({ step: 'error', errors: [] });
      stop();
      // Sonra burada eklenen ya da değişen kayıt bununla bulunur
      void core.then((b) => setSetting(MOVED_OUT, printsOf(b))).catch(logError).finally(() => on({ step: 'done', at }));
    }
  }
  addEventListener('message', hear);
  return stop;
}

export interface Incoming {
  /** Fotoğraf baytları `photos` içindedir; yedekteki metinleri boşaltılır */
  backup: Backup;
  photos: Photo[];
  summary: BackupSummary;
  extra: Extra;
}
export type ReceiveState = { records: Incoming } | { errors: string[] } | { photos: [got: number, all: number] } | { quiet: 'silent' | 'closed' };

/** Doğrulanmış yedeği birleştirmeye hazırlar: fotoğraflar metinden bir kez çözülür, iki kopyası bellekte durmaz */
export function openRecords(backup: Backup, summary: BackupSummary, extra: Extra = {}): Incoming {
  const photos: Photo[] = backup.contents.photos ? backup.data.photos.map(({ dataUrl, ...p }) => ({ ...p, data: dataUrlToBytes(dataUrl) })) : [];
  return { backup: { ...backup, data: { ...backup.data, photos: [] } }, photos, summary, extra };
}

const MAX_PHOTO = 20_000_000;
const photoList = z.array(photoInfo.extend({ data: z.custom<ArrayBuffer>((d) => d instanceof ArrayBuffer && d.byteLength > 0 && d.byteLength <= MAX_PHOTO) }));

/** Eski sayfa bu sürede bir şey göndermezse kişiye söylenir; dinleme sürer, geç gelen kayıt yine alınır */
const QUIET_MS = 30_000;

/** Yeni adreste, eski sayfanın açtığı pencerede çalışır. Yalnız o pencereden ve o adresten gelen ileti dinlenir. */
export function receiveRecords(on: (r: ReceiveState) => void): { stop: () => void; reply: (ok: boolean) => void } {
  const from = window.opener as Window | null;
  const say = (m: object) => from?.postMessage({ tag: TAG, ...m }, OLD_ORIGIN);
  let last = performance.now();
  let told = false;
  let first: { run: number; all: number; records: Incoming } | undefined;
  const tick = setInterval(() => {
    if (!first) say({ type: 'hazir', parts: true });
    if (told) return;
    const shut = !from || from.closed;
    if (!shut && performance.now() - last < QUIET_MS) return;
    told = true;
    on({ quiet: shut ? 'closed' : 'silent' });
  }, 1000);
  const fail = (errors: string[]) => {
    stop();
    say({ type: 'sonuc', ok: false });
    on({ errors });
  };
  const done = (records: Incoming) => {
    stop();
    say({ type: 'geldi' });
    on({ records });
  };
  const hear = (e: MessageEvent) => {
    if (e.origin !== OLD_ORIGIN || e.source !== from || e.data?.tag !== TAG) return;
    const m = e.data;
    last = performance.now();
    told = false;
    if (m.type === 'hata') {
      stop();
      return on({ errors: z.array(z.string()).max(20).catch([]).parse(m.errors) });
    }
    if (m.type === 'veri' && typeof m.json === 'string') {
      const r = parseBackup(m.json);
      if (!r.ok) return fail(r.errors);
      const extra = extraSchema.safeParse(m.extra);
      let records: Incoming;
      try {
        records = openRecords(r.backup, r.summary, extra.success ? extra.data : {});
      } catch (x) {
        void logError(x);
        return fail([]);
      }
      const all = Number.isInteger(m.photos) ? (m.photos as number) : 0;
      if (!all) return done(records);
      first = { run: m.run, all, records };
      return on({ photos: [0, all] });
    }
    if (!first || m.run !== first.run) return;
    const { records, all } = first;
    if (m.type === 'foto') {
      const list = photoList.safeParse(m.list);
      if (!list.success) return fail([]);
      records.photos.push(...list.data);
      say({ type: 'aldim', run: m.run });
      on({ photos: [records.photos.length, all] });
    }
    if (m.type === 'tamam') {
      const backup = { ...records.backup, contents: { personal: true, photos: true } };
      const summary = summarize(backup);
      done({ ...records, backup, summary: { ...summary, counts: { ...summary.counts, photos: records.photos.length } } });
    }
  };
  const stop = () => {
    clearInterval(tick);
    removeEventListener('message', hear);
  };
  addEventListener('message', hear);
  say({ type: 'hazir', parts: true });
  return { stop, reply: (ok) => say({ type: 'sonuc', ok }) };
}

type Row = { updatedAt?: number; createdAt?: number };
const stamp = (r: Row) => r.updatedAt ?? r.createdAt ?? 0;

const TABLES = [
  ['profile', 'id'], ['meals', 'id'], ['water', 'id'], ['dayNotes', 'date'], ['weights', 'date'],
  ['foods', 'id'], ['favorites', 'foodId'], ['plans', 'id'], ['shopping', 'id'],
] as const;
type Name = (typeof TABLES)[number][0];
const keyOf = (r: unknown, key: string) => String((r as Record<string, unknown>)[key]);
const rowsOf = (b: Backup, name: Name): Row[] => (name === 'profile' ? (b.data.profile ? [b.data.profile] : []) : b.data[name]);

/** Alan sırası ve boş (undefined) alanlar önemsizdir */
const plain = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, plain(x)])) : v;
const canon = (v: unknown) => JSON.stringify(plain(v));
/** Kişinin girdiği: yazılma anı, tarifin malzemeden hesaplanan alerjeni ve ayrıca izlenen fotoğraf bağlantısı (`decide`) dışarıda kalır */
const content = (r: Row) => canon({ ...((r as Food).recipe ? withoutFit(r as Food) : r), createdAt: undefined, updatedAt: undefined, photoId: undefined });

/** Metnin 53 bitlik özeti (cyrb53) */
function hash(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Profilin kişinin seçtiği yanı. Kilo son ölçümden gelir, düzenlenme anı da 1.8.0'da her tartıda yükseliyordu: ikisi fark sayılmaz. */
function profileCore(p: Profile) {
  const { goalMl, source, doctorKind } = p.water;
  return {
    name: p.name || undefined, age: p.age, sex: p.sex, heightCm: p.heightCm, activity: p.activity, goal: p.goal, pace: p.goal === 'lose' ? p.pace : 0,
    eligibility: p.eligibility, manual: p.targetsMode === 'manual' ? p.manual : undefined, water: { goalMl, kind: source === 'doctor' ? (doctorKind ?? 'min') : '' },
    diet: dietOf(p), noPork: !!p.noPork, allergens: [...p.allergens].sort(),
  };
}
export const sameProfile = (a: Profile, b: Profile): boolean => canon(profileCore(a)) === canon(profileCore(b));

/**
 * Taşınan her satırın özeti: tablo → anahtar → özet. Yeni adreste (`MOVED_IN`) gelen satırlar, eski adreste (`MOVED_OUT`) verilenler
 * durur. Saat yerine özet: başka telefonun saati ya da dosyası karışsa da hangi satırın yeni, hangisinin burada silinmiş olduğu bilinir.
 */
type Prints = Record<string, Record<string, string>>;
const MOVED_OUT = 'movedOut';

// Fotoğraf bağlantısı dışarıda: fotoğrafsız taşınan öğün sonra değişmiş görünmesin
const rowHash = (row: object) => hash(canon({ ...row, photoId: undefined }));
/** Alerjen ve beslenme bilgisini uygulamanın yenilediği yemekler: tarifler ve USDA listesinden kaydedilenler */
const isRefreshed = (name: Name, row: Row) => name === 'foods' && (!!(row as Food).recipe || (row as Food).source === 'usda');
/** Onların özeti bununla başlar: yenilenen bilgiyi içermez. 1.9.0 ve öncesinin yazdığı, alerjenli özette bu işaret yoktur. */
const REFRESHED_MARK = '*';

function printOf(name: Name, row: Row): string {
  if (name === 'profile') return hash(canon([profileCore(row as Profile), [...(row as Profile).pantry].sort()]));
  return isRefreshed(name, row) ? REFRESHED_MARK + rowHash(withoutFit(row as Food)) : rowHash(row);
}

/**
 * Kişi satırı, `before` özeti alındığından beri değiştirmedi mi? 1.9.0 ve öncesinden kalan özet, uygulama tarifin ya da USDA yemeğinin
 * alerjenini yenileyince tutmaz; o zaman düzenlenme anı son taşımadan (`at`) eskiyse değişmemiştir. An bilinmiyorsa (dosyayla taşıma) değişmiş
 * sayılır: silinmiş bir yemeğin geri gelmesi, yapılan bir düzeltmenin gelmemesinden iyidir.
 */
function unchanged(name: Name, row: Row, before: string | undefined, at: number | undefined): boolean {
  if (before === undefined) return false;
  if (before === printOf(name, row)) return true;
  return isRefreshed(name, row) && !before.startsWith(REFRESHED_MARK) && (before === rowHash(row) || (at !== undefined && stamp(row) <= at));
}

function printsOf(b: Backup, photos: string[] = []): Prints {
  const out: Prints = { photos: Object.fromEntries(photos.map((id) => [id, '1'])) };
  for (const [name, key] of TABLES) out[name] = Object.fromEntries(rowsOf(b, name).map((r) => [keyOf(r, key), printOf(name, r)]));
  return out;
}

export type Side = 'old' | 'mine';
export interface MergeOptions {
  photos?: Photo[];
  /** Profiller farklıysa kalacak olan; verilmezse buradaki kalır */
  profile?: Side;
  /** Burada silinen kayıtları da geri getir */
  revive?: boolean;
  /** Önceki taşımanın anı (`unchanged`) */
  movedAt?: number;
}

/** Hiçbir şey yazmadan, hangi satırın yazılacağına karar verir. */
async function decide(b: Backup, { photos = [], profile: choice, revive = false, movedAt: at }: MergeOptions) {
  const memory = await getSetting<Prints>(MOVED_IN, {});
  const put: Record<string, Row[]> = {};
  const counts: Record<string, number> = {};
  let clash: { old: Profile; mine: Profile } | undefined;
  let kept = 0;
  let removed = 0;
  let differs = 0;
  let profileFrom: Side = 'mine';
  /** Son ölçümün kaynağı; iki yerde aynıysa boş */
  let weighed: { date: string; kg: number; from?: Side } | undefined;

  for (const [name, key] of TABLES) {
    // Safari tek tek okurken çok yavaş: tablo bir seferde okunur
    const here = new Map((await db.table(name).toArray()).map((r) => [keyOf(r, key), r as Row]));
    const rows: Row[] = (put[name] = []);
    counts[name] = 0;
    const same = new Set<string>();
    for (const row of rowsOf(b, name)) {
      const k = keyOf(row, key);
      const mine = here.get(k);
      const before = memory[name]?.[k];
      const still = unchanged(name, row, before, at);
      const add = (r: Row = row) => {
        rows.push(r);
        counts[name]++;
      };
      if (!mine) {
        // Daha önce buraya gelmiş, eski adreste değişmemiş ama burada yok: kişi burada silmiş
        if (still && !revive) removed++;
        else {
          add();
          if (name === 'profile') profileFrom = 'old';
        }
      } else if (name === 'profile') {
        const [old, own] = [row as Profile, mine as Profile];
        const pantry = [...new Set([...own.pantry, ...old.pantry])];
        if (still) kept++;
        else if (sameProfile(old, own)) {
          kept++;
          if (pantry.length > own.pantry.length) rows.push({ ...own, pantry } as Row);
        } else {
          // Son taşımadan beri buradaki değişmediyse eski adresteki düzeltme alınır; ikisi de değiştiyse kişiye sorulur
          const untouched = unchanged(name, own, before, at);
          if (!untouched) clash = { old, mine: own };
          if (untouched || choice === 'old') {
            add({ ...old, pantry: untouched ? old.pantry : pantry } as Row);
            profileFrom = 'old';
          } else {
            kept++;
            if (pantry.length > own.pantry.length) rows.push({ ...own, pantry } as Row);
          }
        }
      } else if (content(row) === content(mine)) {
        same.add(k);
        kept++;
      } else if (still) kept++;
      else {
        const untouched = unchanged(name, mine, before, at);
        if (!untouched) differs++;
        if (stamp(row) > stamp(mine) || (untouched && stamp(row) === stamp(mine))) add();
        else kept++;
      }
    }
    if (name === 'weights') {
      const added = new Set(rows.map((r) => keyOf(r, key)));
      for (const r of [...here.values(), ...rows] as WeightEntry[]) {
        const from = same.has(r.date) ? undefined : added.has(r.date) ? 'old' : 'mine';
        if (!weighed || r.date >= weighed.date) weighed = { date: r.date, kg: r.kg, from };
      }
    }
    if (name === 'meals') await linkPhotos(rows as Meal[], here as Map<string, Meal>);
  }

  /** Öğün ile fotoğrafını birlikte tutar; öğünü gelmeyen fotoğraf da gelmez */
  async function linkPhotos(rows: Meal[], here: Map<string, Meal>) {
    const have = new Set((await db.photos.toCollection().primaryKeys()) as string[]);
    const come = new Set(photos.map((p) => p.id));
    const wanted = new Set<string>();
    const linked = new Set<string>();
    const written = new Map(rows.map((r, i) => [r.id, i]));
    for (const { id, photoId } of b.data.meals) {
      if (photoId) linked.add(photoId);
      const mine = here.get(id);
      const at = written.get(id);
      const usable = photoId && (come.has(photoId) || have.has(photoId)) ? photoId : undefined;
      if (at !== undefined) {
        // Fotoğrafsız gelen öğün, buradaki fotoğrafı düşürmez
        const { photoId: _old, ...rest } = rows[at];
        const final = usable ?? mine?.photoId;
        rows[at] = final ? { ...rest, photoId: final } : rest;
        if (final) wanted.add(final);
      } else if (mine && usable) {
        if (mine.photoId === usable) wanted.add(usable);
        // Öğün daha önce fotoğrafsız gelmiş: fotoğraf buraya hiç ulaşmadığı için kişi onu burada silmiş olamaz
        else if (!mine.photoId && !have.has(usable) && (revive || (memory.meals?.[id] !== undefined && !memory.photos?.[usable]))) {
          rows.push({ ...mine, photoId: usable });
          wanted.add(usable);
        }
      }
    }
    put.photos = photos.filter((p) => !have.has(p.id) && (wanted.has(p.id) || (!linked.has(p.id) && (revive || !memory.photos?.[p.id]))));
    counts.photos = put.photos.length;
    kept += photos.filter((p) => have.has(p.id)).length;
  }

  // Profil bir yerden, son ölçüm öbür yerden kaldıysa profildeki kilo son ölçüme eşitlenir
  if (weighed?.from && weighed.from !== profileFrom) {
    const row = (put.profile[0] ?? (await db.profile.get('me'))) as Profile | undefined;
    if (row && row.weightKg !== weighed.kg) put.profile = [{ ...row, weightKg: weighed.kg } as Row];
  }
  const came = printsOf(b, photos.map((p) => p.id));
  const next: Prints = Object.fromEntries(Object.keys(came).map((name) => [name, { ...memory[name], ...came[name] }]));
  return { put, counts, kept, removed, differs, clash, next };
}

export interface Preview {
  /** Buradan ve eski adresten gelen profil birbirinden farklı: hangisinin kalacağı sorulur */
  clash?: { old: Profile; mine: Profile };
  /** İki yerde farklı olan, son düzenleneni kalacak kayıt sayısı */
  differs: number;
}
export async function previewMerge(b: Backup, opts: MergeOptions = {}): Promise<Preview> {
  const { clash, differs } = await decide(b, opts);
  return { clash, differs };
}

export interface Merged {
  /** Yazılan satır sayısı */
  added: number;
  /** Buradaki kayıt aynı ya da daha yeni olduğu için dokunulmayanlar */
  kept: number;
  /** Daha önce gelmiş, burada silinmiş olduğu için geri getirilmeyenler */
  removed: number;
  /** Yeniden okununca bulunamayan veya farklı çıkanlar; 0 olmalı */
  wrong: number;
  /** Tabloya göre yazılanlar */
  written: Counts;
}

/** Yazılan satırları yeniden okuyup karşılaştırır; fotoğrafın her baytına bakar, belleğe onar onar alır */
async function countWrong(table: Table, key: string, rows: Row[]): Promise<number> {
  let wrong = 0;
  if (table.name !== 'photos') {
    const now = new Map((await table.toArray()).map((r) => [keyOf(r, key), canon(r)]));
    return rows.filter((r) => now.get(keyOf(r, key)) !== canon(r)).length;
  }
  for (let i = 0; i < rows.length; i += BATCH) {
    const part = rows.slice(i, i + BATCH) as Photo[];
    const now = (await db.photos.bulkGet(part.map((p) => p.id))) as (Photo | undefined)[];
    wrong += part.filter((p, k) => {
      const x = new Uint8Array(p.data);
      const y = new Uint8Array(now[k]?.data ?? new ArrayBuffer(0));
      return x.length !== y.length || !x.every((v, j) => v === y[j]);
    }).length;
  }
  return wrong;
}

/**
 * Gelen kayıtları buradakilere ekler; hiçbir kaydı silmez. Aynı kayıt iki yerde de varsa son düzenlenen kalır, daha önce gelip burada
 * silinen geri gelmez; bu yüzden taşıma yinelenebilir. Hepsi tek işlemde yazılır: hata olursa hiçbiri yazılmaz. Ardından
 * veritabanından okunup karşılaştırılır.
 */
export async function mergeBackup(b: Backup, extra: Extra = {}, opts: MergeOptions = {}): Promise<Merged> {
  const from = opts.photos ? { b, photos: opts.photos } : (({ backup, photos }) => ({ b: backup, photos }))(openRecords(b, summarize(b)));
  const d = await db.transaction('rw', [...PERSONAL_TABLES.map((t) => db.table(t)), db.foods, db.settings], async () => {
    const plan = await decide(from.b, { movedAt: extra.movedAt, ...opts, photos: from.photos });
    for (const [name, rows] of Object.entries(plan.put)) if (rows.length) await db.table(name).bulkPut(rows);
    if (plan.put.foods.length) {
      const fresh = new Map((await refreshRecipes()).map((f) => [f.id, f]));
      plan.put.foods = plan.put.foods.map((r) => fresh.get((r as Food).id) ?? r);
    }
    // Dosyayla taşımada tercihler yedeğin içindedir
    for (const key of ['hideUnfit', 'reminders'] as const) {
      const value = extra[key] ?? b.data.settings?.[key];
      if (value !== undefined && !(await db.settings.get(key))) await db.settings.put({ key, value });
    }
    await db.settings.bulkPut([{ key: 'onboarded', value: true }, { key: MOVED_IN, value: plan.next }]);
    return plan;
  });
  let wrong = 0;
  for (const [name, key] of [...TABLES, ['photos', 'id']] as const) if (d.put[name].length) wrong += await countWrong(db.table(name), key, d.put[name]);
  const { profile, ...n } = d.counts;
  return { added: Object.values(d.counts).reduce((a, x) => a + x, 0), kept: d.kept, removed: d.removed, wrong, written: { ...(n as unknown as Omit<Counts, 'profile'>), profile: profile > 0 } };
}

/** Taşımadan sonra eski adreste eklenen veya düzeltilen kayıtlar */
export async function changedSince(at: number): Promise<number> {
  const sent = await getSetting<Prints | null>(MOVED_OUT, null);
  let n = 0;
  for (const [name, key] of TABLES) {
    const rows = (await db.table(name).toArray()) as Row[];
    // 1.8.0 ile taşınmışsa verilenlerin özeti yoktur; düzenlenme anına bakılır
    n += rows.filter((r) => (sent ? !unchanged(name, r, sent[name]?.[keyOf(r, key)], at) : stamp(r) > at)).length;
  }
  return n;
}
