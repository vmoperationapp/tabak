import type { Part } from './visionParts';
import type { VisionGuess } from './visionScore';

/**
 * Cihazdaki model ile isteğe bağlı bulut modelinin birlikte çalışması. BULUT KAPALI: `CLOUD.endpoint` boş olduğu sürece bu dosya
 * hiçbir istek yapmaz ve arayüzde görünmez. Açmak kullanıcı kararıdır (docs/hibrit-mimari.md): sunucu, ücret, gizlilik metni ve
 * kişinin her cihazda ayrıca verdiği izin gerekir. API anahtarı istemcide bulunmaz; yalnız server/analyse.mjs çalıştığı yerde durur.
 */
export const CLOUD: { endpoint: string; timeoutMs: number } = { endpoint: '', timeoutMs: 15_000 };

/** Bulutun önerdiği yiyecek; yeri bilinmez. `grams` modelin tahminidir, kullanıcıya kesin değer gibi gösterilmez. */
export interface CloudFood {
  id: string;
  sure: boolean;
  grams?: number;
}
export interface LocalResult {
  guesses: VisionGuess[];
  parts: Part[];
}
export interface HybridResult extends LocalResult {
  /** Yalnız bulutun gördükleri; cihazdakilerle aynı olanlar yinelenmez */
  extra: CloudFood[];
  cloud: 'kapalı' | 'gerekmedi' | 'çevrimdışı' | 'kullanıldı' | 'başarısız';
}

/** Cihazdaki sonuç zayıf mı: hiç öneri yok ya da en iyisi düşük puanlı ve tabak ayrılamamış */
export const WEAK_SCORE = 0.12;
export const isWeak = (r: LocalResult) => r.parts.length < 2 && (r.guesses[0]?.score ?? 0) < WEAK_SCORE;

const isFood = (x: unknown): x is CloudFood => !!x && typeof (x as CloudFood).id === 'string' && typeof (x as CloudFood).sure === 'boolean';

async function askCloud(photo: Blob, endpoint: string, timeoutMs: number): Promise<CloudFood[]> {
  const res = await fetch(endpoint, { method: 'POST', body: photo, headers: { 'Content-Type': 'image/jpeg' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`bulut ${res.status}`);
  const { foods } = (await res.json()) as { foods?: unknown };
  if (!Array.isArray(foods)) throw new Error('bulut yanıtı');
  return foods.filter(isFood);
}

/**
 * Önce her zaman cihaz çalışır. Bulut ancak şunların hepsi doğruysa sorulur: açık (`endpoint`), kişi izin vermiş, internet var ve
 * cihazın sonucu zayıf ya da kişi "ayrıntılı incele" demiş. Bulut hata verirse veya gecikirse cihazın sonucu aynen kalır.
 */
export async function analyse(
  photo: Blob,
  local: (photo: Blob) => Promise<LocalResult>,
  o: { consent: boolean; online?: boolean; force?: boolean; known: (id: string) => boolean; cloud?: { endpoint: string; timeoutMs: number } },
): Promise<HybridResult> {
  const cloud = o.cloud ?? CLOUD;
  const mine = await local(photo);
  const only = (why: HybridResult['cloud']): HybridResult => ({ ...mine, extra: [], cloud: why });
  if (!cloud.endpoint || !o.consent) return only('kapalı');
  if (!o.force && !isWeak(mine)) return only('gerekmedi');
  if (o.online === false) return only('çevrimdışı');
  try {
    const seen = new Set([...mine.parts, ...mine.guesses].flatMap((p) => [p.id, ...(p.twins ?? [])]));
    const extra = (await askCloud(photo, cloud.endpoint, cloud.timeoutMs)).filter((f) => o.known(f.id) && !seen.has(f.id));
    return { ...mine, extra, cloud: 'kullanıldı' };
  } catch {
    return only('başarısız');
  }
}
