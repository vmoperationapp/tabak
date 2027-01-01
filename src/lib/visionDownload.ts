import { MODEL_CACHE, OLD_CACHES, RUNTIME, VISION_MODEL } from './visionConfig';

/**
 * Görsel modelin indirilmesi. Dosya parçalıdır (scripts/ml/model-export.py): her biten parça önbelleğe yazılır, bağlantı koparsa
 * sonraki deneme kaldığı parçadan sürer. model.json en son yazılır; önbellekte olması indirmenin tamamlandığını gösterir.
 */
interface Manifest {
  bytes: number;
  parts: number[];
  sha256: string;
}

// Mağaza uygulamasında model paketin içindedir; ikinci bir kopya saklanmaz
const openCache = async () => (!__NATIVE__ && 'caches' in globalThis ? caches.open(MODEL_CACHE).catch(() => null) : null);

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');

/** Bu kadar süre hiç veri gelmezse istek kesilir: askıda kalan bağlantı kendiliğinden hata vermez, sonsuza dek bekletir */
export const SILENCE_MS = 30_000;

/** Dosyayı parça parça okur. Süre küçük adımlarla sayılır: telefon uygulamayı dondurup geri açınca geçen zaman sessizlik sayılmasın. */
export async function readFile(url: string, onChunk: (chunk: Uint8Array) => void, fresh = false): Promise<void> {
  const ctl = new AbortController();
  let quiet = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  const silent = new Promise<never>((_, reject) => {
    timer = setInterval(() => {
      if (++quiet >= 6) reject(new Error(`Veri gelmiyor: ${url}`));
    }, SILENCE_MS / 6);
  });
  try {
    const res = await Promise.race([fetch(url, { signal: ctl.signal, cache: fresh ? 'reload' : 'default' }), silent]);
    if (!res.ok || !res.body) throw new Error(`Dosya yüklenemedi (${res.status}): ${url}`);
    const reader = res.body.getReader();
    for (;;) {
      quiet = 0;
      const { done, value } = await Promise.race([reader.read(), silent]);
      if (done) break;
      onChunk(value);
    }
  } finally {
    clearInterval(timer);
    // Bitmiş istekte etkisizdir; yarım kalanı ağda sürdürmez
    ctl.abort();
  }
}

/** Dosyanın tamamı; `onSize` o ana kadar okunan baytı bildirir */
export async function readBytes(url: string, onSize?: (size: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  await readFile(url, (c) => {
    chunks.push(c);
    size += c.length;
    onSize?.(size);
  });
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** Model çalıştırıcıyı modellerle aynı anda indirir; ONNX Runtime kendisi isterse ancak modeller bitince ve süresiz bekler */
export async function loadRuntime(ortDir: string, onLoaded: (bytes: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = await readBytes(`${ortDir}ort-wasm-simd-threaded.wasm`, (n) => onLoaded(Math.min(1, n / RUNTIME.unpacked) * RUNTIME.download));
  onLoaded(RUNTIME.download);
  return bytes;
}

/**
 * İlk açılışta service worker daha devrede olmayabilir; çevrimdışı gereken dosyaları onun önbelleğine biz yazarız.
 * Dosyalar az önce indiği için tarayıcının kendi belleğinden gelir. `family` adında geçen eski sürümlerin dosyaları silinir.
 */
export async function keepOffline(cacheName: string, urls: string[], family?: string): Promise<void> {
  if (__NATIVE__ || !('caches' in globalThis)) return;
  const cache = await caches.open(cacheName);
  for (const url of urls) if (!(await cache.match(url))) await cache.add(url);
  if (family) for (const r of await cache.keys()) if (r.url.includes(family) && !urls.some((u) => r.url.endsWith(u))) await cache.delete(r);
}

/** Parçaları sırayla `out` içine yazar; `onProgress` hazır olan toplam baytı bildirir (önceden inmiş parçalar dahil). */
export async function loadModel(dir: string, onProgress: (loaded: number, total: number) => void): Promise<Uint8Array> {
  const cache = await openCache();
  const manifestUrl = `${dir}model.json`;
  const known = await cache?.match(manifestUrl).catch(() => undefined);
  const text = known ? await known.text() : new TextDecoder().decode(await readBytes(manifestUrl));
  const { bytes, parts, sha256 } = JSON.parse(text) as Manifest;
  const out = new Uint8Array(bytes);
  let at = 0;
  let downloaded = false;
  for (let i = 0; i < parts.length; i++) {
    const url = `${dir}${i}.bin`;
    const have = await cache?.match(url).catch(() => undefined);
    let size = 0;
    if (have) {
      const b = new Uint8Array(await have.arrayBuffer().catch(() => new ArrayBuffer(0)));
      if (b.length === parts[i]) out.set(b, at);
      size = b.length;
    }
    if (size !== parts[i]) {
      downloaded = true;
      // Tek bağlantı kesintisinde tamamlanan parçalar korunur. Aynı alana baştan yaz.
      for (let attempt = 0; ; attempt++) {
        size = 0;
        try {
          await readFile(url, (value) => {
            if (size + value.length > parts[i]) throw new Error(`Model parçası beklenenden büyük: ${i}`);
            out.set(value, at + size);
            size += value.length;
            onProgress(at + size, bytes);
          }, attempt > 0);
          if (size !== parts[i]) throw new Error(`Model parçası eksik indi: ${i}`);
          break;
        } catch (error) {
          if (attempt || globalThis.navigator?.onLine === false) throw error;
          await new Promise(resolve => setTimeout(resolve, 700));
        }
      }
      // Depolama doluysa model yine çalışır, yalnız bir dahaki sefere yeniden iner
      await cache?.put(url, new Response(out.subarray(at, at + size))).catch(() => undefined);
    }
    at += size;
    if (downloaded) onProgress(at, bytes);
  }
  if (downloaded && globalThis.crypto?.subtle && hex(await crypto.subtle.digest('SHA-256', out)) !== sha256) {
    if (cache) await caches.delete(MODEL_CACHE);
    throw new Error('Model dosyası bozuk indi');
  }
  if (!known) {
    await cache?.put(manifestUrl, new Response(text)).catch(() => undefined);
    if (cache) for (const old of OLD_CACHES) await caches.delete(old);
  }
  return out;
}

/** Tabağı ayıran ek model: ana modelle aynı önbellekte durur, eski sürümünün dosyası silinir */
export async function loadSplitter(url: string, onLoaded: (bytes: number) => void = () => {}): Promise<Uint8Array> {
  const cache = await openCache();
  const have = await cache?.match(url).catch(() => undefined);
  if (have) return new Uint8Array(await have.arrayBuffer());
  const bytes = await readBytes(url, onLoaded);
  await cache?.put(url, new Response(bytes)).catch(() => undefined);
  if (cache) {
    for (const r of await cache.keys()) if (r.url.includes('/tabak-ayir-') && !r.url.endsWith(url)) await cache.delete(r);
    // 1.5.0'ın ayırma dosyası service worker önbelleğindeydi
    const old = await caches.open('tabak-gorsel-model');
    for (const r of await old.keys()) if (r.url.includes('/tabak-pool-')) await old.delete(r);
  }
  return bytes;
}

/** Henüz inmemiş baytlar. Eski sürümden gelen kullanıcıya yalnız eksik dosya, yarıda kalan indirmede yalnız kalan parçalar sayılır. */
export async function missingVision(): Promise<{ model: number; splitter: number; runtime: number }> {
  if (__NATIVE__) return { model: 0, splitter: 0, runtime: 0 };
  const urls = (await (await openCache())?.keys().catch(() => []))?.map((r) => r.url) ?? [];
  const has = (end: string) => urls.some((u) => u.endsWith(end));
  const ready = has('/model.json');
  return {
    model: ready ? 0 : VISION_MODEL.partBytes.reduce((sum: number, size, i) => sum + (has(`/${VISION_MODEL.dir}/${i}.bin`) ? 0 : size), 0),
    splitter: has(VISION_MODEL.splitter) ? 0 : VISION_MODEL.splitterBytes,
    runtime: ready ? 0 : RUNTIME.download,
  };
}

/** İncelemeden önce indirilmesi gereken yaklaşık MB; 0 ise her şey cihazda */
export async function missingVisionMb(): Promise<number> {
  const { model, splitter, runtime } = await missingVision();
  return Math.round((model + splitter + runtime) / 1e6);
}

/** Ana model bu cihaza bütünüyle indirilmiş mi? */
export async function isVisionModelCached(): Promise<boolean> {
  if (__NATIVE__) return true;
  const cache = await openCache();
  return !!cache && (await cache.keys()).some((r) => r.url.endsWith('/model.json'));
}
