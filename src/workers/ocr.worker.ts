/// <reference lib="webworker" />
// Besin etiketi fotoğrafını ana iş parçacığını kilitlemeden okur. Modeller (PaddleOCR, Apache-2.0) uygulamayla aynı
// adresten gelir (`public/ocr/ppocr-1`, bkz. scripts/ml/ocr-shrink.py); fotoğraf worker'dan dışarı gönderilmez.
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import { scanPixels, type Models } from '../lib/labelScan';
import { OCR_BYTES, OCR_CACHE, RUNTIME, RUNTIME_CACHE } from '../lib/visionConfig';
import { keepOffline, loadRuntime, readBytes } from '../lib/visionDownload';

type InMsg = { base: string; id: number; pixels: ArrayBuffer; width: number; height: number };

const post = (m: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

let models: Promise<Models> | null = null;

const cached = async (url: string) => __NATIVE__ || ('caches' in self && !!(await caches.match(url).catch(() => undefined)));

/** `onDownload` yalnız gerçekten inecek dosya varsa çağrılır */
async function load(base: string, onDownload: (loaded: number, total: number) => void): Promise<Models> {
  const ort = `${base}ort/${__ORT_VERSION__}/`;
  env.wasm.wasmPaths = { mjs: `${ort}ort-wasm-simd-threaded.mjs`, wasm: `${ort}ort-wasm-simd-threaded.wasm` };
  env.wasm.numThreads = 1;
  env.logLevel = 'error';
  const dir = `${base}ocr/ppocr-1/`;
  const runtimeUrl = `${ort}ort-wasm-simd-threaded.wasm`;
  const files = [`${dir}chars.json`, `${dir}det.onnx`, `${dir}rec.onnx`];
  const need = { models: (await cached(files[2])) ? 0 : OCR_BYTES, runtime: (await cached(runtimeUrl)) ? 0 : RUNTIME.download };
  const got = { det: 0, rec: 0, runtime: 0 };
  const total = need.models + need.runtime;
  const report = () => total && onDownload((need.models && got.det + got.rec) + (need.runtime && got.runtime), total);
  report();
  // Çalıştırıcı en büyük dosyadır; modellerle birlikte istenir, bitince beklenmez
  const [chars, detBytes, recBytes, runtime] = await Promise.all([
    readBytes(files[0]),
    readBytes(files[1], (n) => ((got.det = n), report())),
    readBytes(files[2], (n) => ((got.rec = n), report())),
    loadRuntime(ort, (n) => ((got.runtime = n), report())),
  ]);
  env.wasm.wasmBinary = runtime;
  const session = (bytes: Uint8Array) => InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  const [det, rec] = await Promise.all([session(detBytes), session(recBytes)]);
  env.wasm.wasmBinary = undefined;
  void keepOffline(OCR_CACHE, [...files, self.location.href])
    .then(() => keepOffline(RUNTIME_CACHE, [`${ort}ort-wasm-simd-threaded.mjs`, runtimeUrl]))
    .catch(() => undefined);
  const run = async (s: InferenceSession, chw: Float32Array, dims: number[]) => (await s.run({ [s.inputNames[0]]: new Tensor('float32', chw, dims) }))[s.outputNames[0]];
  return {
    chars: JSON.parse(new TextDecoder().decode(chars)) as string[],
    detect: async (chw, width, height) => (await run(det, chw, [1, 3, height, width])).data as Float32Array,
    read: async (chw, width) => {
      const out = await run(rec, chw, [1, 3, 48, width]);
      return { data: out.data as Float32Array, steps: out.dims[1], classes: out.dims[2] };
    },
  };
}

self.onmessage = async ({ data: { base, id, pixels, width, height } }: MessageEvent<InMsg>) => {
  try {
    models ??= load(base, (loaded, total) => post({ id, download: { loaded, total } }));
    const ready = await models.catch((e: unknown) => {
      post({ id, error: String((e as Error)?.message ?? e), missing: true });
    });
    if (!ready) return;
    const text = await scanPixels({ data: new Uint8ClampedArray(pixels), width, height }, ready, (ratio) => post({ id, progress: ratio }));
    post({ id, text });
  } catch (e) {
    post({ id, error: String((e as Error)?.message ?? e) });
  }
};
