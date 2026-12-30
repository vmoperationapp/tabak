/** Dokunulan yerin çevresindeki kare, fotoğrafın kısa kenarına oranı. 0,25–0,7 arası denendi (docs/kendi-model.md). */
export const TAP_SQUARE = 0.35;

/** Fotoğraftaki yer: genişliğe ve yüksekliğe oran (0–1) */
export interface Spot {
  x: number;
  y: number;
}

/** Dokunulan yiyeceği içeren, fotoğrafın dışına taşmayan kare (piksel). */
export function tapSquare(width: number, height: number, spot: Spot, fraction = TAP_SQUARE): { x: number; y: number; size: number } {
  const size = Math.max(1, Math.round(Math.min(width, height) * fraction));
  const place = (at: number, edge: number) => Math.min(Math.max(0, Math.round(at * edge - size / 2)), edge - size);
  return { x: place(spot.x, width), y: place(spot.y, height), size };
}

/** Crop from the source image, suppressing other detected foods without hiding packaging. */
export function isolateFood(pixels: Uint8ClampedArray, width: number, height: number, masks: Float32Array[], index: number) {
  const own = masks[index];
  const n = Math.sqrt(own.length);
  let left = n, right = -1, top = n, bottom = -1;
  const hide = new Uint8Array(own.length);
  for (let k = 0; k < own.length; k++) {
    if (own[k] > 0.5) {
      const x = k % n, y = Math.floor(k / n);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    } else if (masks.some((m, j) => j !== index && m[k] > 0.5)) hide[k] = 1;
  }
  if (right < left) throw new Error('Empty region');
  const w = (right + 1 - left) * width / n, h = (bottom + 1 - top) * height / n;
  const size = Math.ceil(Math.max(w, h) * 1.1);
  const x0 = Math.round(left * width / n + (w - size) / 2);
  const y0 = Math.round(top * height / n + (h - size) / 2);
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size; i++) {
    const y = y0 + i;
    for (let j = 0; j < size; j++) {
      const x = x0 + j, pos = (i * size + j) * 4;
      const visible = x >= 0 && x < width && y >= 0 && y < height &&
        !hide[Math.floor(y * n / height) * n + Math.floor(x * n / width)];
      const src = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) data[pos + c] = visible ? pixels[src + c] : 128;
      data[pos + 3] = 255;
    }
  }
  return { data, width: size, height: size };
}
