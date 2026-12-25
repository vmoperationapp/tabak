// Dokunulan yiyeceği maskeleyen küçük model denemesi: SlimSAM-77-uniform (Apache-2.0), ONNX Runtime WASM, WebGPU yok.
// Model dosyaları Hugging Face'teki Xenova/slimsam-77-uniform deposundan (sürüm sabit) çalışma klasörüne iner.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openSession } from './head-lib.mjs';

const REPO = 'https://huggingface.co/Xenova/slimsam-77-uniform/resolve/5850ab45f587c112167512ffef949107115e26a0/onnx';
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];
const SIZE = 1024;

export class Sam {
  static async open(dir, { quantized = true, ...opts } = {}) {
    await mkdir(dir, { recursive: true });
    const s = new Sam();
    const q = quantized ? '_quantized' : '';
    for (const [k, f] of [['enc', `vision_encoder${q}.onnx`], ['dec', `prompt_encoder_mask_decoder${q}.onnx`]]) {
      const p = join(dir, f);
      if (!existsSync(p)) {
        const r = await fetch(`${REPO}/${f}`);
        if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
        await writeFile(p, Buffer.from(await r.arrayBuffer()));
      }
      const { ort, session } = await openSession(p, opts);
      s[k] = session;
      s.ort = ort;
    }
    return s;
  }

  /** Görseli bir kez kodlar (yavaş kısım); sonra her dokunuş için yalnız küçük çözücü çalışır. */
  async setImage(img) {
    const scale = SIZE / Math.max(img.width, img.height);
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const chw = new Float32Array(3 * SIZE * SIZE);
    for (let y = 0; y < h; y++) {
      const fy = Math.min(img.height - 1, Math.max(0, (y + 0.5) / scale - 0.5));
      const y0 = Math.floor(fy);
      const y1 = Math.min(img.height - 1, y0 + 1);
      for (let x = 0; x < w; x++) {
        const fx = Math.min(img.width - 1, Math.max(0, (x + 0.5) / scale - 0.5));
        const x0 = Math.floor(fx);
        const x1 = Math.min(img.width - 1, x0 + 1);
        const dx = fx - x0;
        const dy = fy - y0;
        for (let c = 0; c < 3; c++) {
          const at = (yy, xx) => img.data[(yy * img.width + xx) * 4 + c];
          const v = (at(y0, x0) * (1 - dx) + at(y0, x1) * dx) * (1 - dy) + (at(y1, x0) * (1 - dx) + at(y1, x1) * dx) * dy;
          chw[c * SIZE * SIZE + y * SIZE + x] = (v / 255 - MEAN[c]) / STD[c];
        }
      }
    }
    this.scale = scale;
    this.img = img;
    const t = performance.now();
    this.emb = await this.enc.run({ pixel_values: new this.ort.Tensor('float32', chw, [1, 3, SIZE, SIZE]) });
    return performance.now() - t;
  }

  /** Noktalar (görsel pikselinde) → nokta başına 3 maske: { score, area, box, at(x, y) }. Maske 256×256 ızgaradadır. */
  async masks(points) {
    const { Tensor } = this.ort;
    const n = points.length;
    const out = await this.dec.run({
      input_points: new Tensor('float32', Float32Array.from(points.flatMap(([x, y]) => [x * this.scale, y * this.scale])), [1, n, 1, 2]),
      input_labels: new Tensor('int64', new BigInt64Array(n).fill(1n), [1, n, 1]),
      image_embeddings: this.emb.image_embeddings,
      image_positional_embeddings: this.emb.image_positional_embeddings,
    });
    const [, , m, mh, mw] = out.pred_masks.dims;
    const k = (SIZE / mw) / this.scale; // maske pikseli → görsel pikseli
    const vw = Math.min(mw, Math.ceil(this.img.width / k));
    const vh = Math.min(mh, Math.ceil(this.img.height / k));
    return points.map((_, i) =>
      Array.from({ length: m }, (_, j) => {
        const lo = out.pred_masks.data.subarray((i * m + j) * mw * mh, (i * m + j + 1) * mw * mh);
        let area = 0, hi = 0, low = 0, x0 = vw, y0 = vh, x1 = -1, y1 = -1;
        const bits = new Uint8Array(vw * vh);
        for (let y = 0; y < vh; y++)
          for (let x = 0; x < vw; x++) {
            const v = lo[y * mw + x];
            if (v > 1) hi++;
            if (v > -1) low++;
            if (v > 0) {
              bits[y * vw + x] = 1;
              area++;
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
          }
        return {
          score: out.iou_scores.data[i * m + j], area: area / (vw * vh), stability: hi / Math.max(1, low), bits, vw, vh, k,
          box: area ? [x0 * k, y0 * k, (x1 + 1) * k, (y1 + 1) * k] : null,
          at: (x, y) => bits[Math.min(vh - 1, Math.floor(y / k)) * vw + Math.min(vw - 1, Math.floor(x / k))] === 1,
        };
      }),
    );
  }
}

const clampBox = (img, x0, y0, x1, y1) => {
  const x = Math.max(0, Math.round(x0));
  const y = Math.max(0, Math.round(y0));
  return [x, y, Math.max(1, Math.min(img.width, Math.round(x1)) - x), Math.max(1, Math.min(img.height, Math.round(y1)) - y)];
};

/** Dokunuş çevresinde, kısa kenarın `frac` katı büyüklükte kare; görselin dışına taşarsa içeri kaydırılır. */
export function squareAround(img, [px, py], frac) {
  const s = Math.min(Math.round(Math.min(img.width, img.height) * frac), img.width, img.height);
  const x = Math.min(Math.max(0, Math.round(px - s / 2)), img.width - s);
  const y = Math.min(Math.max(0, Math.round(py - s / 2)), img.height - s);
  return [x, y, s, s];
}

export function maskBox(img, m, pad = 0.08) {
  const [x0, y0, x1, y1] = m.box;
  const p = pad * Math.max(x1 - x0, y1 - y0);
  return clampBox(img, x0 - p, y0 - p, x1 + p, y1 + p);
}

/** Maskenin dışını düz griyle kapatır. */
export function greyOutside(img, m) {
  const data = new Uint8ClampedArray(img.data);
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++)
      if (!m.at(x, y)) {
        const o = (y * img.width + x) * 4;
        data[o] = data[o + 1] = data[o + 2] = 128;
      }
  return { data, width: img.width, height: img.height };
}
