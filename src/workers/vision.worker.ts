/// <reference lib="webworker" />
// Fotoğraftan öneri için görsel modeli ana iş parçacığını kilitlemeden çalıştırır.
// Fotoğraf bu worker'dan dışarı gönderilmez; yalnız yemek kimlikleri ve skorlar döner.
import { env, SiglipVisionModel, Tensor, type PreTrainedModel } from '@huggingface/transformers';
import type { InferenceSession, Tensor as OrtTensor } from 'onnxruntime-web/wasm';
import { INPUT_SIZE, MIN_SCORE, MODEL_CACHE, TOP_K, VISION_MODEL } from '../lib/visionConfig';
import { decodeLabels, rankLabels, type LabelVector } from '../lib/visionScore';
import { partWindows, pickParts, type Part } from '../lib/visionParts';
import { resizeBicubicRGB, toSiglipCHW } from '../lib/resize';

type InMsg = { type: 'init'; base: string } | { type: 'classify'; id: number; pixels: ArrayBuffer; width: number; height: number; parts: boolean };

let ready: Promise<void> | null = null;
let model: PreTrainedModel;
let labels: LabelVector[];
/** Tabaktaki yiyecekleri ayıran küçük ek dosya; indirilemezse öneriler onsuz çalışır */
let pool: InferenceSession | null = null;

const post = (m: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

function init(base: string) {
  if (ready) return ready;
  ready = (async () => {
    const t0 = performance.now();
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    env.cacheKey = MODEL_CACHE;
    // ONNX Runtime WASM dosyaları uygulamayla aynı adresten (CDN yok)
    const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number } };
    if (onnx.wasm) {
      const dir = `${base}ort/${__ORT_VERSION__}/`;
      onnx.wasm.wasmPaths = { mjs: `${dir}ort-wasm-simd-threaded.mjs`, wasm: `${dir}ort-wasm-simd-threaded.wasm` };
      if (!self.crossOriginIsolated) onnx.wasm.numThreads = 1;
    }
    const res = await fetch(`${base}models/tabak-labels.json`);
    if (!res.ok) throw new Error('Etiket dosyası yüklenemedi');
    labels = decodeLabels(await res.json());
    const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status === 'progress' && p.total) post({ type: 'progress', file: p.file, loaded: p.loaded, total: p.total });
    };
    model = await SiglipVisionModel.from_pretrained(VISION_MODEL.id, {
      revision: VISION_MODEL.revision,
      dtype: VISION_MODEL.dtype,
      device: 'wasm',
      progress_callback,
    });
    pool = await loadPool(base).catch(() => null);
    post({ type: 'ready', ms: Math.round(performance.now() - t0) });
  })();
  ready.catch((e) => {
    ready = null;
    post({ type: 'error', message: String(e?.message ?? e) });
  });
  return ready;
}

async function loadPool(base: string): Promise<InferenceSession> {
  const res = await fetch(`${base}models/tabak-pool-1.onnx`);
  if (!res.ok) throw new Error('Ayırma dosyası yüklenemedi');
  // Modelin kendi çalıştırıcısı kullanılır: ikinci bir ONNX Runtime açmak telefonda gereksiz bellek harcar
  const main = Object.values((model as unknown as { sessions: Record<string, InferenceSession> }).sessions)[0];
  const Session = main.constructor as unknown as typeof InferenceSession;
  return Session.create(new Uint8Array(await res.arrayBuffer()), { executionProviders: ['wasm'] });
}

const ort = (data: Float32Array, dims: number[]) => (new Tensor('float32', data, dims) as unknown as { ort_tensor: OrtTensor }).ort_tensor;

async function findParts(tokens: Float32Array, width: number, height: number): Promise<Part[]> {
  if (!pool) return [];
  const { mask, count, centers } = partWindows(width, height);
  const { emb } = await pool.run({ tokens: ort(tokens, [196, 768]), mask: ort(mask, [count, 196]) });
  return pickParts(emb.data as Float32Array, centers, labels);
}

self.onmessage = async (ev: MessageEvent<InMsg>) => {
  const msg = ev.data;
  if (msg.type === 'init') {
    void init(msg.base);
    return;
  }
  if (msg.type === 'classify') {
    try {
      if (!ready) throw new Error('Model hazır değil');
      await ready;
      const t0 = performance.now();
      // Görüntü ana iş parçacığında çözülüp RGBA gelir. SigLIP işlemcisi gibi: en-boy oranı
      // korunmadan 224×224'e antialias bicubic küçültme, ardından (x/255 − 0,5) / 0,5.
      const rgb = resizeBicubicRGB(new Uint8ClampedArray(msg.pixels), msg.width, msg.height, INPUT_SIZE, INPUT_SIZE);
      const chw = toSiglipCHW(rgb, INPUT_SIZE);
      const pixel_values = new Tensor('float32', chw, [1, 3, INPUT_SIZE, INPUT_SIZE]);
      const out = await model({ pixel_values });
      const emb = (out.pooler_output as { data: Float32Array }).data;
      const guesses = rankLabels(emb, labels, TOP_K, MIN_SCORE);
      const parts = msg.parts ? await findParts((out.last_hidden_state as { data: Float32Array }).data, msg.width, msg.height).catch(() => []) : [];
      post({ type: 'result', id: msg.id, guesses, parts, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      post({ type: 'result', id: msg.id, error: String((e as Error)?.message ?? e) });
    }
  }
};
