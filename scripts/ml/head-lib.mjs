// Kendi model denemesi için ortak parçalar: SigLIP görüntü gömmesini UYGULAMANIN yolundan üretir
// (1024 px JPEG, src/lib/resize.ts ile 224×224, 4-bit ONNX, tek iş parçacıklı ONNX Runtime WASM).
// Node'un yerel motoru (onnxruntime-node) aynı fotoğrafa biraz farklı gömme verdiği için burada kullanılmaz;
// karşılaştırmak isteyen { runtime: 'node' } verebilir.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { resizeBicubicRGB, toSiglipCHW } from '../../src/lib/resize.ts';
import { INPUT_SIZE, VISION_MODEL } from '../../src/lib/visionConfig.ts';

export const DIM = 768;
const ROOT = new URL('../../', import.meta.url);
const CACHE = new URL(`node_modules/@huggingface/transformers/.cache/${VISION_MODEL.id}/`, ROOT);

/** transformers.js'in indirdiği model dosyası (yoksa önce `node scripts/vision-check.mjs` çalıştırın). */
export function visionModelFile() {
  for (const p of [`${VISION_MODEL.revision}/onnx/vision_model_q4.onnx`, 'onnx/vision_model_q4.onnx']) {
    const u = new URL(p, CACHE);
    if (existsSync(u)) return u;
  }
  throw new Error('Görüntü modeli önbellekte yok; önce node scripts/vision-check.mjs çalıştırın.');
}

export async function openSession(file, { runtime = 'wasm', threads = 1 } = {}) {
  const ort = runtime === 'node' ? await import('onnxruntime-node') : await import('onnxruntime-web/wasm');
  if (runtime !== 'node') {
    ort.env.wasm.numThreads = threads;
    ort.env.logLevel = 'error';
  }
  const session = await ort.InferenceSession.create(new Uint8Array(readFileSync(file)), {
    executionProviders: [runtime === 'node' ? 'cpu' : 'wasm'],
    logSeverityLevel: 3,
  });
  return { ort, session };
}

/** Dosyayı uygulamadaki gibi çözer: EXIF yönü, en çok 1024 px, JPEG q78, RGBA. */
export async function loadRGBA(file, maxEdge = 1024) {
  const jpg = await sharp(file, { failOn: 'none' }).rotate().flatten({ background: '#ffffff' })
    .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer();
  const { data, info } = await sharp(jpg).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height };
}

/** RGBA görüntüden [x, y, w, h] dikdörtgenini keser. */
export function cropRGBA(img, [x, y, w, h]) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let r = 0; r < h; r++) out.set(img.data.subarray(((y + r) * img.width + x) * 4, ((y + r) * img.width + x + w) * 4), r * w * 4);
  return { data: out, width: w, height: h };
}

/**
 * Kenar yumuşatmasız (antialias'sız) küçültme. SigLIP'in eğitim kodu (big_vision) görseli böyle küçültür;
 * uygulamanın bugünkü `resizeBicubicRGB`'si ise PIL gibi yumuşatır.
 */
export function resizeSharp(src, sw, sh, dw, dh, kernel = 'bilinear') {
  const cubic = (x) => {
    x = Math.abs(x);
    return x < 1 ? (1.5 * x - 2.5) * x * x + 1 : x < 2 ? ((-0.5 * x + 2.5) * x - 4) * x + 2 : 0;
  };
  const taps = (inSize, outSize) =>
    Array.from({ length: outSize }, (_, i) => {
      const c = ((i + 0.5) * inSize) / outSize - 0.5;
      const f = Math.floor(c);
      const t = c - f;
      const at = (k) => Math.min(inSize - 1, Math.max(0, f + k));
      return kernel === 'bilinear' ? [[at(0), 1 - t], [at(1), t]] : [-1, 0, 1, 2].map((k) => [at(k), cubic(k - t)]);
    });
  const X = taps(sw, dw);
  const Y = taps(sh, dh);
  const out = new Float32Array(dw * dh * 3);
  for (let y = 0; y < dh; y++)
    for (let x = 0; x < dw; x++)
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (const [yy, wy] of Y[y]) for (const [xx, wx] of X[x]) v += wy * wx * src[(yy * sw + xx) * 4 + c];
        out[(y * dw + x) * 3 + c] = Math.min(255, Math.max(0, v));
      }
  return out;
}

/** Ön işleme seçenekleri: yalnız EĞİTİM görselleriyle karşılaştırıldı (docs/kendi-model.md). */
export const PREP = {
  aa: (im) => resizeBicubicRGB(im.data, im.width, im.height, INPUT_SIZE, INPUT_SIZE),
  bilinear: (im) => resizeSharp(im.data, im.width, im.height, INPUT_SIZE, INPUT_SIZE, 'bilinear'),
  bicubic: (im) => resizeSharp(im.data, im.width, im.height, INPUT_SIZE, INPUT_SIZE, 'bicubic'),
  /** Önce yumuşatarak 448'e, sonra yumuşatmadan 224'e: orta yol */
  half: (im) => {
    const rgb = resizeBicubicRGB(im.data, im.width, im.height, 448, 448);
    const rgba = new Uint8ClampedArray(448 * 448 * 4);
    for (let i = 0; i < 448 * 448; i++) for (let c = 0; c < 3; c++) rgba[i * 4 + c] = rgb[i * 3 + c];
    return resizeSharp(rgba, 448, 448, INPUT_SIZE, INPUT_SIZE, 'bilinear');
  },
};

export class Embedder {
  static async open(opts) {
    const e = new Embedder();
    Object.assign(e, await openSession(visionModelFile(), opts));
    return e;
  }
  /** Birim uzunlukta 768 boyutlu görüntü gömmesi. */
  async embed(img, prep = 'aa') {
    const chw = toSiglipCHW(PREP[prep](img), INPUT_SIZE);
    const out = await this.session.run({ pixel_values: new this.ort.Tensor('float32', chw, [1, 3, INPUT_SIZE, INPUT_SIZE]) });
    const v = Float32Array.from(out.pooler_output.data);
    let n = 0;
    for (const x of v) n += x * x;
    n = Math.sqrt(n);
    for (let i = 0; i < v.length; i++) v[i] /= n;
    return v;
  }
}

export const isMain = (url) => process.argv[1] && url === pathToFileURL(process.argv[1]).href;
export const inDir = (d, f) => join(d, f);
