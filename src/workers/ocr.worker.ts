/// <reference lib="webworker" />
// Besin etiketi fotoğrafını ana iş parçacığını kilitlemeden okur. Modeller (PaddleOCR, Apache-2.0) uygulamayla aynı
// adresten gelir (`public/ocr/ppocr-1`, bkz. scripts/ml/ocr-shrink.py); fotoğraf worker'dan dışarı gönderilmez.
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import { scanPixels, type Models } from '../lib/labelScan';

type InMsg = { base: string; id: number; pixels: ArrayBuffer; width: number; height: number };

const post = (m: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

let models: Promise<Models> | null = null;

async function load(base: string): Promise<Models> {
  const ort = `${base}ort/${__ORT_VERSION__}/`;
  env.wasm.wasmPaths = { mjs: `${ort}ort-wasm-simd-threaded.mjs`, wasm: `${ort}ort-wasm-simd-threaded.wasm` };
  env.wasm.numThreads = 1;
  env.logLevel = 'error';
  const dir = `${base}ocr/ppocr-1/`;
  const get = async (name: string) => {
    const res = await fetch(dir + name);
    if (!res.ok) throw new Error(`Okuma dosyası yüklenemedi: ${name}`);
    return res;
  };
  const session = async (name: string) => InferenceSession.create(new Uint8Array(await (await get(name)).arrayBuffer()), { executionProviders: ['wasm'] });
  const [chars, det, rec] = await Promise.all([get('chars.json').then((r) => r.json() as Promise<string[]>), session('det.onnx'), session('rec.onnx')]);
  const run = async (s: InferenceSession, chw: Float32Array, dims: number[]) => (await s.run({ [s.inputNames[0]]: new Tensor('float32', chw, dims) }))[s.outputNames[0]];
  return {
    chars,
    detect: async (chw, width, height) => (await run(det, chw, [1, 3, height, width])).data as Float32Array,
    read: async (chw, width) => {
      const out = await run(rec, chw, [1, 3, 48, width]);
      return { data: out.data as Float32Array, steps: out.dims[1], classes: out.dims[2] };
    },
  };
}

self.onmessage = async ({ data: { base, id, pixels, width, height } }: MessageEvent<InMsg>) => {
  try {
    models ??= load(base);
    const text = await scanPixels({ data: new Uint8ClampedArray(pixels), width, height }, await models, (ratio) => post({ id, progress: ratio }));
    post({ id, text });
  } catch (e) {
    models = null;
    post({ id, error: String((e as Error)?.message ?? e) });
  }
};
