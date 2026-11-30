/**
 * PIL (Pillow) "BICUBIC" ile aynı yaklaşımı izleyen, kenar yumuşatmalı (antialias) ayrılabilir
 * bicubic küçültme. SigLIP ön işlemesi (resample=3) bunu kullanır; tarayıcı tuvalinin
 * tarayıcıya göre değişen filtresinin yerine her yerde aynı sonucu verir.
 */
const A = -0.5;

function cubic(x: number): number {
  x = Math.abs(x);
  if (x < 1) return ((A + 2) * x - (A + 3)) * x * x + 1;
  if (x < 2) return (((x - 5) * x + 8) * x - 4) * A;
  return 0;
}

interface Coeffs {
  start: Int32Array;
  count: Int32Array;
  weights: Float32Array;
  taps: number;
}

function coefficients(inSize: number, outSize: number): Coeffs {
  const scale = inSize / outSize;
  const filterScale = Math.max(scale, 1);
  const support = 2 * filterScale;
  const taps = Math.ceil(support) * 2 + 1;
  const start = new Int32Array(outSize);
  const count = new Int32Array(outSize);
  const weights = new Float32Array(outSize * taps);
  for (let i = 0; i < outSize; i++) {
    const center = (i + 0.5) * scale;
    const xmin = Math.max(Math.floor(center - support + 0.5), 0);
    const xmax = Math.min(Math.floor(center + support + 0.5), inSize);
    let sum = 0;
    const n = xmax - xmin;
    for (let j = 0; j < n; j++) {
      const w = cubic((j + xmin - center + 0.5) / filterScale);
      weights[i * taps + j] = w;
      sum += w;
    }
    if (sum !== 0) for (let j = 0; j < n; j++) weights[i * taps + j] /= sum;
    start[i] = xmin;
    count[i] = n;
  }
  return { start, count, weights, taps };
}

/**
 * RGBA kaynak → RGB hedef (Float32, 0–255 aralığında, HWC). Değerler PIL gibi 0–255'e kırpılıp
 * yuvarlanır.
 */
export function resizeBicubicRGB(src: Uint8ClampedArray, sw: number, sh: number, dw: number, dh: number): Float32Array {
  const h = coefficients(sw, dw);
  const v = coefficients(sh, dh);
  // Yatay geçiş: sh × dw × 3
  const tmp = new Float32Array(sh * dw * 3);
  for (let y = 0; y < sh; y++) {
    const row = y * sw * 4;
    for (let x = 0; x < dw; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      const s = h.start[x];
      const wOff = x * h.taps;
      for (let k = 0; k < h.count[x]; k++) {
        const w = h.weights[wOff + k];
        const p = row + (s + k) * 4;
        r += src[p] * w;
        g += src[p + 1] * w;
        b += src[p + 2] * w;
      }
      const o = (y * dw + x) * 3;
      tmp[o] = Math.min(255, Math.max(0, Math.round(r)));
      tmp[o + 1] = Math.min(255, Math.max(0, Math.round(g)));
      tmp[o + 2] = Math.min(255, Math.max(0, Math.round(b)));
    }
  }
  // Dikey geçiş: dh × dw × 3
  const out = new Float32Array(dh * dw * 3);
  for (let y = 0; y < dh; y++) {
    const s = v.start[y];
    const wOff = y * v.taps;
    for (let x = 0; x < dw; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k < v.count[y]; k++) {
        const w = v.weights[wOff + k];
        const p = ((s + k) * dw + x) * 3;
        r += tmp[p] * w;
        g += tmp[p + 1] * w;
        b += tmp[p + 2] * w;
      }
      const o = (y * dw + x) * 3;
      out[o] = Math.min(255, Math.max(0, Math.round(r)));
      out[o + 1] = Math.min(255, Math.max(0, Math.round(g)));
      out[o + 2] = Math.min(255, Math.max(0, Math.round(b)));
    }
  }
  return out;
}

/** HWC RGB (0–255) → CHW, SigLIP normalizasyonu: (x/255 − 0,5) / 0,5 */
export function toSiglipCHW(rgb: Float32Array, size: number): Float32Array {
  const n = size * size;
  const chw = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    chw[i] = rgb[i * 3] / 127.5 - 1;
    chw[n + i] = rgb[i * 3 + 1] / 127.5 - 1;
    chw[2 * n + i] = rgb[i * 3 + 2] / 127.5 - 1;
  }
  return chw;
}
