/**
 * Besin etiketi fotoğrafından değer okuma: ana iş parçacığı tarafı. Fotoğraf burada çözülür, okuma worker'da yapılır
 * (src/workers/ocr.worker.ts → labelScan.ts). Okuma dosyaları uygulamayla aynı adresten, yalnız ilk taramada iner;
 * fotoğraf hiçbir yere gönderilmez.
 */
import { parseLabel, type LabelResult } from './labelParser.ts';

/** Fotoğrafın okumaya verilen uzun kenarı */
const MAX_EDGE = 3000;

/** Tarama iptal edildi; arayüz bunu hata olarak göstermemeli */
export class OcrCancelled extends Error {
  constructor() {
    super('ocr-cancelled');
    this.name = 'OcrCancelled';
  }
}

/** Okuma dosyaları inemedi ya da açılamadı; fotoğrafla ilgisi yok */
export class OcrFilesMissing extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'OcrFilesMissing';
  }
}

/** `total` yalnız inecek dosyaların toplamı (bayt) */
export interface OcrDownload {
  loaded: number;
  total: number;
}

type OutMsg = { id: number; progress?: number; download?: OcrDownload; text?: string; error?: string; missing?: boolean };

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, { resolve: (text: string) => void; reject: (e: Error) => void; onProgress?: (ratio: number) => void; onDownload?: (d: OcrDownload) => void }>();

function stop(reason: Error): void {
  worker?.terminate();
  worker = null;
  for (const w of waiting.values()) w.reject(reason);
  waiting.clear();
}

/** Süren taramayı keser (bekleyen çağrı OcrCancelled ile reddedilir) ve belleği boşaltır. */
export const cancelRecognition = (): void => stop(new OcrCancelled());

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/ocr.worker.ts', import.meta.url), { type: 'module', name: 'tabak-etiket' });
  worker.onmessage = ({ data }: MessageEvent<OutMsg>) => {
    const w = waiting.get(data.id);
    if (!w) return;
    if (data.progress !== undefined) return w.onProgress?.(data.progress);
    if (data.download) return w.onDownload?.(data.download);
    if (data.text === undefined) return stop(data.missing ? new OcrFilesMissing(data.error) : new Error(data.error));
    waiting.delete(data.id);
    w.resolve(data.text);
  };
  // Worker dosyası inemezse veya bellek yetmezse bekleyen tarama askıda kalmasın
  worker.onerror = () => stop(new Error('ocr-worker'));
  return worker;
}

async function pixelsOf(image: Blob): Promise<{ pixels: ArrayBuffer; width: number; height: number }> {
  const url = URL.createObjectURL(image);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('ocr-canvas');
    ctx.imageSmoothingQuality = 'high';
    // Saydam PNG'nin zemini siyah okunmasın
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { pixels: ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer as ArrayBuffer, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Fotoğraftaki etiketi metne çevirir; okumalar '\f' ile ayrılır (parseLabel birbiriyle karşılaştırır). */
export async function recognizeLabel(image: Blob, onProgress?: (ratio: number) => void, signal?: AbortSignal, onDownload?: (d: OcrDownload) => void): Promise<string> {
  const { pixels, width, height } = await pixelsOf(image);
  if (signal?.aborted) throw new OcrCancelled();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, onProgress, onDownload });
    getWorker().postMessage({ base: new URL(import.meta.env.BASE_URL, location.href).href, id, pixels, width, height }, [pixels]);
  });
}

/**
 * Uygulamanın çağırdığı tek işlev: fotoğraf → 100 g değerleri. `signal` iptal edilirse OcrCancelled ile reddedilir.
 * `reads` aynı etiketin önceki fotoğraflarından okunanlardır; yenisi eklenir ve hepsi birbiriyle karşılaştırılır (docs/etiket-okuma.md).
 */
export async function scanLabel(image: Blob, options: { reads?: string[]; onProgress?: (ratio: number) => void; onDownload?: (d: OcrDownload) => void; signal?: AbortSignal } = {}): Promise<LabelResult> {
  const { reads = [], onProgress, onDownload, signal } = options;
  if (signal?.aborted) throw new OcrCancelled();
  signal?.addEventListener('abort', cancelRecognition, { once: true });
  try {
    reads.push(await recognizeLabel(image, onProgress, signal, onDownload));
    return parseLabel(reads.join('\f'));
  } finally {
    signal?.removeEventListener('abort', cancelRecognition);
  }
}
