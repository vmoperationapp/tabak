/// <reference lib="webworker" />
// Fotoğraftan öneri için görsel modeli ana iş parçacığını kilitlemeden çalıştırır.
// Fotoğraf bu worker'dan dışarı gönderilmez; yalnız yemek kimlikleri ve skorlar döner.
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import { INPUT_SIZE, LABELS_FILE, MIN_BEST, MIN_SCORE, TOP_K, VISION_MODEL } from '../lib/visionConfig';
import { loadModel, loadSplitter } from '../lib/visionDownload';
import { decodeLabels, rankLabels, type LabelVector } from '../lib/visionScore';
import { pickParts, type Part } from '../lib/visionParts';
import { resizeBicubicRGB, toSiglipCHW } from '../lib/resize';

type InMsg = { type: 'init'; base: string } | { type: 'classify'; id: number; pixels: ArrayBuffer; width: number; height: number; parts: boolean };

let ready: Promise<void> | null = null;
let model: InferenceSession;
let labels: LabelVector[];
/** Tabaktaki yiyecekleri ayıran ek model; indirilemezse öneriler onsuz çalışır */
let splitter: InferenceSession | null = null;

const post = (m: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);
const session = (bytes: Uint8Array) => InferenceSession.create(bytes, { executionProviders: ['wasm'] });

async function get(url: string): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Dosya yüklenemedi: ${url}`);
  return res;
}

function init(base: string) {
  if (ready) return ready;
  ready = (async () => {
    const t0 = performance.now();
    // ONNX Runtime WASM dosyaları uygulamayla aynı adresten (CDN yok)
    const ort = `${base}ort/${__ORT_VERSION__}/`;
    env.wasm.wasmPaths = { mjs: `${ort}ort-wasm-simd-threaded.mjs`, wasm: `${ort}ort-wasm-simd-threaded.wasm` };
    if (!self.crossOriginIsolated) env.wasm.numThreads = 1;
    labels = decodeLabels(await (await get(`${base}models/${LABELS_FILE}`)).json());
    model = await session(await loadModel(`${base}models/${VISION_MODEL.dir}/`, (loaded, total) => post({ type: 'progress', file: 'model', loaded, total })));
    splitter = await loadSplitter(`${base}models/${VISION_MODEL.splitter}`)
      .then(session)
      .catch(() => null);
    post({ type: 'ready', ms: Math.round(performance.now() - t0) });
  })();
  ready.catch((e) => {
    ready = null;
    post({ type: 'error', message: String(e?.message ?? e) });
  });
  return ready;
}

async function findParts(tokens: Float32Array): Promise<Part[]> {
  if (!splitter) return [];
  const { obj, mask, prob } = await splitter.run({ tokens: new Tensor('float32', tokens, [196, 768]) });
  return pickParts({ obj: obj.data as Float32Array, mask: mask.data as Float32Array, prob: prob.data as Float32Array }, labels.map((l) => l.id));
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
      const out = await model.run({ pixel_values: new Tensor('float32', toSiglipCHW(rgb, INPUT_SIZE), [1, 3, INPUT_SIZE, INPUT_SIZE]) });
      const guesses = rankLabels(out.pooler_output.data as Float32Array, labels, TOP_K, MIN_SCORE, MIN_BEST);
      const parts = msg.parts ? await findParts(out.last_hidden_state.data as Float32Array).catch(() => []) : [];
      post({ type: 'result', id: msg.id, guesses, parts, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      post({ type: 'result', id: msg.id, error: String((e as Error)?.message ?? e) });
    }
  }
};
