import type { VisionGuess } from './visionScore';
import type { Part } from './visionParts';
import { MODEL_CACHE } from './visionConfig';
import { tapSquare, type Spot } from './visionCrop';

/**
 * Görsel model worker'ı için ana iş parçacığı arayüzü. Worker yalnız kullanıcı özelliği
 * açtığında ve bir fotoğraf eklendiğinde oluşturulur.
 */
export interface Progress {
  loaded: number;
  total: number;
}

type Listener = (m: { type: string; [k: string]: unknown }) => void;

let worker: Worker | null = null;
let readyPromise: Promise<number> | null = null;
const listeners = new Set<Listener>();
let seq = 0;

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/vision.worker.ts', import.meta.url), { type: 'module', name: 'tabak-gorsel' });
    worker.onmessage = (e) => listeners.forEach((l) => l(e.data));
    // Worker dosyası yüklenemezse bekleyen işler askıda kalmasın
    worker.onerror = () => {
      worker = null;
      listeners.forEach((l) => l({ type: 'error', message: 'worker' }));
    };
  }
  return worker;
}

/** Modeli yükler (ilk seferde indirir). Dosya bazında ilerleme bildirir; hazır olunca süreyi (ms) verir. */
export function prepareVision(onProgress?: (p: Progress) => void): Promise<number> {
  if (readyPromise) return readyPromise;
  const files = new Map<string, Progress>();
  readyPromise = new Promise<number>((resolve, reject) => {
    const l: Listener = (m) => {
      if (m.type === 'progress') {
        files.set(String(m.file), { loaded: Number(m.loaded), total: Number(m.total) });
        let loaded = 0;
        let total = 0;
        files.forEach((p) => {
          loaded += p.loaded;
          total += p.total;
        });
        onProgress?.({ loaded, total });
      } else if (m.type === 'ready') {
        listeners.delete(l);
        resolve(Number(m.ms));
      } else if (m.type === 'error') {
        listeners.delete(l);
        readyPromise = null;
        reject(new Error(String(m.message)));
      }
    };
    listeners.add(l);
    getWorker().postMessage({ type: 'init', base: import.meta.env.BASE_URL });
  });
  return readyPromise;
}

/**
 * Fotoğrafı ana iş parçacığında çözüp RGBA piksellerini döndürür (fotoğraflar zaten en çok
 * 1024 px). Küçültme worker'da, her tarayıcıda aynı bicubic yöntemle yapılır; worker'da
 * OffscreenCanvas gerekmediği için eski Safari sürümlerinde de çalışır.
 */
async function toPixels(blob: Blob, spot?: Spot, maxEdge = 1024): Promise<{ pixels: ArrayBuffer; width: number; height: number }> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Tuval açılamadı');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);
    const cut = spot ? tapSquare(width, height, spot) : null;
    const [x, y, w, h] = cut ? [cut.x, cut.y, cut.size, cut.size] : [0, 0, width, height];
    return { pixels: ctx.getImageData(x, y, w, h).data.buffer as ArrayBuffer, width: w, height: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** `spot` verilirse yalnız dokunulan yiyeceğin çevresi incelenir; yoksa tabaktaki ayrı yiyecekler de aranır (`parts`). */
export async function classifyPhoto(blob: Blob, spot?: Spot): Promise<{ guesses: VisionGuess[]; parts: Part[]; ms: number }> {
  await prepareVision();
  const id = ++seq;
  const { pixels, width, height } = await toPixels(blob, spot);
  return new Promise((resolve, reject) => {
    const l: Listener = (m) => {
      if (m.type !== 'error' && (m.type !== 'result' || m.id !== id)) return;
      listeners.delete(l);
      if (m.type === 'error' || m.error) reject(new Error(String(m.error ?? m.message)));
      else resolve({ guesses: m.guesses as VisionGuess[], parts: (m.parts as Part[] | undefined) ?? [], ms: Number(m.ms) });
    };
    listeners.add(l);
    getWorker().postMessage({ type: 'classify', id, pixels, width, height, parts: !spot }, [pixels]);
  });
}

/** Modeli ve önbelleğe alınmış dosyaları siler. Etiket okuma açıksa ortak model çalıştırıcı (/ort/) kalır. */
export async function removeVisionModel(keepRuntime = false): Promise<void> {
  worker?.terminate();
  worker = null;
  readyPromise = null;
  listeners.clear();
  if ('caches' in window) {
    for (const name of await caches.keys()) {
      // Yalnız bu uygulamanın önbellekleri (aynı kökteki başka uygulamalara dokunma)
      if (name !== MODEL_CACHE && !name.startsWith('tabak-gorsel')) continue;
      const cache = await caches.open(name);
      const all = await cache.keys();
      const gone = keepRuntime ? all.filter((r) => !new URL(r.url).pathname.includes('/ort/')) : all;
      if (gone.length === all.length) await caches.delete(name);
      else for (const r of gone) await cache.delete(r);
    }
  }
}

/** Model dosyası önbellekte mi (indirilmiş mi)? */
export async function isVisionModelCached(): Promise<boolean> {
  if (!('caches' in window)) return false;
  for (const name of await caches.keys()) {
    if (name !== MODEL_CACHE) continue;
    const c = await caches.open(name);
    const keys = await c.keys();
    if (keys.some((r) => r.url.includes('vision_model'))) return true;
  }
  return false;
}
