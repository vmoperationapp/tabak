import type { VisionGuess } from './visionScore';
import type { Part } from './visionParts';
import { MODEL_CACHE, OLD_CACHES } from './visionConfig';
import { missingVisionMb } from './visionDownload';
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
let loaded = false;
let progress: Progress | null = null;
/** İndirmeyi izleyenler: birden çok ekran aynı indirmeyi gösterebilir */
const watchers = new Set<(p: Progress) => void>();
const listeners = new Set<Listener>();
let seq = 0;

/** Worker'ı kapatır; bekleyen işler hatayla biter, sonraki istek temiz bir worker'la başlar. */
function drop(message: string): void {
  if (worker) worker.onmessage = null;
  worker?.terminate();
  worker = null;
  readyPromise = null;
  loaded = false;
  progress = null;
  watchers.clear();
  const waiting = [...listeners];
  listeners.clear();
  waiting.forEach((l) => l({ type: 'error', message }));
}

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/vision.worker.ts', import.meta.url), { type: 'module', name: 'tabak-gorsel' });
    worker.onmessage = (e) => listeners.forEach((l) => l(e.data));
    // Worker dosyası yüklenemezse bekleyen işler askıda kalmasın
    worker.onerror = () => drop('worker');
  }
  return worker;
}

/** Modeli yükler (ilk seferde indirir); hazır olunca süreyi (ms) verir. Süren indirmeye sonradan katılan da ilerlemeyi görür. */
export function prepareVision(onProgress?: (p: Progress) => void): Promise<number> {
  if (onProgress && !loaded) {
    watchers.add(onProgress);
    if (progress) onProgress(progress);
  }
  readyPromise ??= new Promise<number>((resolve, reject) => {
    const l: Listener = (m) => {
      if (m.type === 'progress') {
        const now = { loaded: Number(m.loaded), total: Number(m.total) };
        progress = now;
        watchers.forEach((w) => w(now));
      } else if (m.type === 'ready') {
        listeners.delete(l);
        watchers.clear();
        loaded = true;
        resolve(Number(m.ms));
      } else if (m.type === 'error') {
        reject(new Error(String(m.message)));
        // Yarım kalan öteki istekler sürmesin; ONNX Runtime da başarısız başlangıçtan sonra aynı worker'da toparlanamıyor
        if (listeners.delete(l)) drop(String(m.message));
      }
    };
    listeners.add(l);
    try {
      getWorker().postMessage({ type: 'init', base: import.meta.env.BASE_URL });
    } catch {
      // Safari can reject worker creation synchronously. Clear the stored promise after assignment.
      queueMicrotask(() => { if (listeners.has(l)) drop('worker'); });
    }
  });
  return readyPromise;
}

/** Süren indirmeyi keser. Biten parçalar önbellekte kalır, sonraki indirme oradan sürer. */
export const stopVision = (): void => drop('durduruldu');

/** İnceleme başlamadan önce inecek MB; 0 ise hemen başlar. (Önbellek kapalıysa bile bu oturumda yüklenen model kullanılır.) */
export const visionMissing = async () => (loaded ? 0 : missingVisionMb());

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
  drop('silindi');
  if ('caches' in window) {
    for (const name of await caches.keys()) {
      // Yalnız bu uygulamanın önbellekleri (aynı kökteki başka uygulamalara dokunma)
      if (name !== MODEL_CACHE && !OLD_CACHES.includes(name) && !name.startsWith('tabak-gorsel')) continue;
      // Safari'de büyük önbelleği saymak saniyeler sürer; hepsi gidecekse sayılmaz
      if (!keepRuntime) {
        await caches.delete(name);
        continue;
      }
      const cache = await caches.open(name);
      const all = await cache.keys();
      const gone = all.filter((r) => !new URL(r.url).pathname.includes('/ort/'));
      if (gone.length === all.length) await caches.delete(name);
      else for (const r of gone) await cache.delete(r);
    }
  }
}
