import { MODEL_CACHE, OLD_CACHES } from './visionConfig';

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

/** Parçaları sırayla `out` içine yazar; `onProgress` indirilen toplam baytı bildirir. */
export async function loadModel(dir: string, onProgress: (loaded: number, total: number) => void): Promise<Uint8Array> {
  const cache = await openCache();
  const manifestUrl = `${dir}model.json`;
  const known = await cache?.match(manifestUrl);
  const manifestRes = known ?? (await fetch(manifestUrl));
  if (!manifestRes.ok) throw new Error('Model bilgisi yüklenemedi');
  const text = await manifestRes.text();
  const { bytes, parts, sha256 } = JSON.parse(text) as Manifest;
  const out = new Uint8Array(bytes);
  let at = 0;
  let downloaded = false;
  for (let i = 0; i < parts.length; i++) {
    const url = `${dir}${i}.bin`;
    const have = await cache?.match(url);
    let size = 0;
    if (have) {
      const b = new Uint8Array(await have.arrayBuffer());
      if (b.length === parts[i]) out.set(b, at);
      size = b.length;
    }
    if (size !== parts[i]) {
      downloaded = true;
      const res = await fetch(url);
      if (!res.ok || !res.body) throw new Error(`Model parçası yüklenemedi: ${i}`);
      const reader = res.body.getReader();
      size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (size + value.length > parts[i]) throw new Error(`Model parçası beklenenden büyük: ${i}`);
        out.set(value, at + size);
        size += value.length;
        onProgress(at + size, bytes);
      }
      if (size !== parts[i]) throw new Error(`Model parçası eksik indi: ${i}`);
      // Depolama doluysa model yine çalışır, yalnız bir dahaki sefere yeniden iner
      await cache?.put(url, new Response(out.slice(at, at + size))).catch(() => undefined);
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

/** Model bu cihaza bütünüyle indirilmiş mi? */
export async function isVisionModelCached(): Promise<boolean> {
  if (__NATIVE__) return true;
  const cache = await openCache();
  return !!cache && (await cache.keys()).some((r) => r.url.endsWith('/model.json'));
}
