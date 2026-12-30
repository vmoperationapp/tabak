/// <reference lib="webworker" />
// Fotoğraftan öneri için görsel modeli ana iş parçacığını kilitlemeden çalıştırır.
// Fotoğraf bu worker'dan dışarı gönderilmez; yalnız yemek kimlikleri ve skorlar döner.
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import { INPUT_SIZE, LABELS_CACHE, LABELS_FILE, MIN_BEST, MIN_SCORE, RUNTIME, RUNTIME_CACHE, TOP_K, VISION_MODEL } from '../lib/visionConfig';
import { keepOffline, loadModel, loadRuntime, loadSplitter, missingVision, readBytes } from '../lib/visionDownload';
import { decodeLabels, rankLabels, type LabelVector } from '../lib/visionScore';
import { tapSquare } from '../lib/visionCrop';
import { refinePart, pickParts, type Part } from '../lib/visionParts';
import { resizeBicubicRGB, toSiglipCHW } from '../lib/resize';

type InMsg = { type: 'init'; base: string } | { type: 'classify'; id: number; pixels: ArrayBuffer; width: number; height: number; parts: boolean };

let ready: Promise<void> | null = null;
let model: InferenceSession;
let labels: LabelVector[];
/** Tabaktaki yiyecekleri ayıran ek model; indirilemezse öneriler onsuz çalışır */
let splitter: InferenceSession | null = null;

const post = (m: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);
const session = (bytes: Uint8Array) => InferenceSession.create(bytes, { executionProviders: ['wasm'] });

function init(base: string) {
  if (ready) return ready;
  ready = (async () => {
    const t0 = performance.now();
    // ONNX Runtime WASM dosyaları uygulamayla aynı adresten (CDN yok)
    const ort = `${base}ort/${__ORT_VERSION__}/`;
    env.wasm.wasmPaths = { mjs: `${ort}ort-wasm-simd-threaded.mjs`, wasm: `${ort}ort-wasm-simd-threaded.wasm` };
    if (!self.crossOriginIsolated) env.wasm.numThreads = 1;
    const left = await missingVision();
    const total = left.model + left.splitter + left.runtime;
    /** Yalnız gerçekten inecek dosyalar sayılır; hepsi cihazdaysa ilerleme bildirilmez */
    const report = (file: keyof typeof left, rest: number) => {
      left[file] = Math.min(left[file], rest);
      if (total) post({ type: 'progress', loaded: total - left.model - left.splitter - left.runtime, total });
    };
    report('model', left.model);
    const labelsUrl = `${base}models/${LABELS_FILE}`;
    const [labelBytes, runtime, modelBytes] = await Promise.all([
      readBytes(labelsUrl),
      loadRuntime(ort, (n) => report('runtime', RUNTIME.download - n)),
      loadModel(`${base}models/${VISION_MODEL.dir}/`, (loaded, bytes) => report('model', bytes - loaded)),
    ]);
    labels = decodeLabels(JSON.parse(new TextDecoder().decode(labelBytes)));
    env.wasm.wasmBinary = runtime;
    model = await session(modelBytes);
    splitter = await loadSplitter(`${base}models/${VISION_MODEL.splitter}`, (n) => report('splitter', VISION_MODEL.splitterBytes - n))
      .then(session)
      .catch(() => null);
    // İki oturum da kuruldu; dosyanın kopyası bellekte kalmasın
    env.wasm.wasmBinary = undefined;
    post({ type: 'ready', ms: Math.round(performance.now() - t0) });
    void keepOffline(RUNTIME_CACHE, [`${ort}ort-wasm-simd-threaded.mjs`, `${ort}ort-wasm-simd-threaded.wasm`, self.location.href])
      .then(() => keepOffline(LABELS_CACHE, [labelsUrl]))
      .catch(() => undefined);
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

async function reviewParts(parts: Part[], pixels: Uint8ClampedArray, width: number, height: number) {
  if (parts.length < 2) return;
  // Sequential inference limits peak memory. Fall back to original choices on slow phones.
  const start = performance.now();
  let reviewed = 0;
  for (const [i, part] of parts.entries()) {
    if (!part.choices) continue;
    if (reviewed >= 5 || performance.now() - start > 3500) break;
    const { x, y, size } = tapSquare(width, height, part, 0.27);
    const crop = new Uint8ClampedArray(size * size * 4);
    for (let row = 0; row < size; row++) {
      const offset = ((y + row) * width + x) * 4;
      crop.set(pixels.subarray(offset, offset + size * 4), row * size * 4);
    }
    const rgb = resizeBicubicRGB(crop, size, size, INPUT_SIZE, INPUT_SIZE);
    const out = await model.run({ pixel_values: new Tensor('float32', toSiglipCHW(rgb, INPUT_SIZE), [1, 3, INPUT_SIZE, INPUT_SIZE]) });
    parts[i] = refinePart(part, rankLabels(out.pooler_output.data as Float32Array, labels, 2, MIN_SCORE, MIN_BEST));
    reviewed++;
  }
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
      if (parts.length > 1) {
        await reviewParts(parts, new Uint8ClampedArray(msg.pixels), msg.width, msg.height).catch(() => undefined);
      }
      post({ type: 'result', id: msg.id, guesses, parts, ms: Math.round(performance.now() - t0) });
    } catch (e) {
      post({ type: 'result', id: msg.id, error: String((e as Error)?.message ?? e) });
    }
  }
};
