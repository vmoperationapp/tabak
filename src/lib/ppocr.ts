/**
 * PaddleOCR modellerinin (PP-OCR, Apache-2.0) ön ve son işlemesi: yazı bölgelerini bulma (DB) ve satır okuma (CTC).
 * Saf işlevler; modeli çalıştırmak src/workers/ocr.worker.ts'in işi. Kod PaddleOCR'dan kopyalanmadı, yöntem tarifinden yazıldı.
 */

/** RGBA piksel (canvas getImageData düzeni) */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Eğik dikdörtgen: `w` yazı yönünde, `angle` radyan */
export interface Quad {
  cx: number;
  cy: number;
  w: number;
  h: number;
  angle: number;
  score: number;
}

/** Okunmuş sözcük: konumu satır kutusunun başından, kutu genişliğine oranla */
export interface LineWord {
  text: string;
  from: number;
  to: number;
  /** En düşük harf güveni; içinde sayı varsa yalnız rakam ve ayırıcıların güveni */
  conf: number;
}

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/** Alan ortalamasıyla küçültme, çift doğrusal büyütme (RGBA → RGB float 0-255) */
export function resizeRgb(src: Pixels, dw: number, dh: number): Float32Array {
  const { data, width: sw, height: sh } = src;
  const axis = (n: number, m: number) => {
    const scale = n / m;
    const support = Math.max(1, scale);
    return Array.from({ length: m }, (_, i) => {
      const c = (i + 0.5) * scale - 0.5;
      const from = Math.max(0, Math.ceil(c - support));
      const to = Math.min(n - 1, Math.floor(c + support));
      const w: number[] = [];
      let sum = 0;
      for (let k = from; k <= to; k++) {
        const v = Math.max(0, 1 - Math.abs(k - c) / support);
        w.push(v);
        sum += v;
      }
      return { from, w: sum > 0 ? w.map((v) => v / sum) : w.map(() => 1 / w.length) };
    });
  };
  const xs = axis(sw, dw);
  const ys = axis(sh, dh);
  const tmp = new Float32Array(dw * sh * 3);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < dw; x++) {
      const { from, w } = xs[x];
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0, p = (y * sw + from) * 4; k < w.length; k++, p += 4) {
        r += data[p] * w[k];
        g += data[p + 1] * w[k];
        b += data[p + 2] * w[k];
      }
      const q = (y * dw + x) * 3;
      tmp[q] = r;
      tmp[q + 1] = g;
      tmp[q + 2] = b;
    }
  }
  const out = new Float32Array(dw * dh * 3);
  for (let y = 0; y < dh; y++) {
    const { from, w } = ys[y];
    for (let k = 0; k < w.length; k++) {
      const row = (from + k) * dw * 3;
      const f = w[k];
      for (let i = 0, q = y * dw * 3; i < dw * 3; i++, q++) out[q] += tmp[row + i] * f;
    }
  }
  return out;
}

/** Bulma modelinin girişi: uzun kenar `maxSide`, iki kenar 32'nin katı, BGR */
export function detectorInput(img: Pixels, maxSide: number): { chw: Float32Array; width: number; height: number } {
  const s = maxSide / Math.max(img.width, img.height);
  const fit = (n: number) => Math.max(32, Math.round((n * Math.min(s, 1.5)) / 32) * 32);
  const width = fit(img.width);
  const height = fit(img.height);
  const rgb = resizeRgb(img, width, height);
  const n = width * height;
  const chw = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) chw[c * n + i] = (rgb[i * 3 + 2 - c] / 255 - MEAN[c]) / STD[c];
  return { chw, width, height };
}

/** Dış bükey zarfın en küçük alanlı dikdörtgeni */
function smallestRect(points: [number, number][]): Omit<Quad, 'score'> {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => {
    const h: [number, number][] = [];
    for (const q of list) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2], h[h.length - 1]];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(q);
    }
    return h.slice(0, -1);
  };
  const hull = p.length > 2 ? [...half(p), ...half([...p].reverse())] : p;
  let best = { area: Infinity, cx: p[0][0], cy: p[0][1], w: 1, h: 1, angle: 0 };
  for (let i = 0; i < hull.length; i++) {
    const [a, b] = [hull[i], hull[(i + 1) % hull.length]];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of hull) {
      const u = x * c + y * s;
      const v = y * c - x * s;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const w = u1 - u0 + 1;
    const h = v1 - v0 + 1;
    if (w * h < best.area) {
      const mu = (u0 + u1) / 2;
      const mv = (v0 + v1) / 2;
      best = { area: w * h, cx: mu * c - mv * s, cy: mu * s + mv * c, w, h, angle };
    }
  }
  // Açı (-45°, 45°]: w yatay kenar
  let { w, h, angle } = best;
  while (angle > Math.PI / 4) {
    angle -= Math.PI / 2;
    [w, h] = [h, w];
  }
  while (angle <= -Math.PI / 4) {
    angle += Math.PI / 2;
    [w, h] = [h, w];
  }
  return { cx: best.cx, cy: best.cy, w, h, angle };
}

/**
 * Olasılık haritasından yazı kutuları (fotoğraf koordinatında). Model yazının büzülmüş çekirdeğini verir;
 * kutu `grow` oranıyla geri genişletilir.
 */
export function boxesFrom(prob: ArrayLike<number>, w: number, h: number, sx: number, sy: number, { thresh = 0.3, minScore = 0.5, grow = 1.6 } = {}): Quad[] {
  const seen = new Uint8Array(w * h);
  const out: Quad[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || prob[i] <= thresh) continue;
    seen[i] = 1;
    stack.push(i);
    let sum = 0;
    let n = 0;
    const edge = new Map<number, [number, number]>(); // satır → [ilk, son] sütun
    while (stack.length) {
      const k = stack.pop()!;
      const x = k % w;
      const y = (k / w) | 0;
      sum += prob[k];
      n++;
      const e = edge.get(y);
      if (!e) edge.set(y, [x, x]);
      else {
        if (x < e[0]) e[0] = x;
        if (x > e[1]) e[1] = x;
      }
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (seen[q] || prob[q] <= thresh) continue;
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    const score = sum / n;
    if (n < 6 || score < minScore) continue;
    const pts: [number, number][] = [];
    for (const [y, [a, b]] of edge) pts.push([a * sx, y * sy], [b * sx, y * sy]);
    const r = smallestRect(pts);
    if (Math.min(r.w, r.h) < 2) continue;
    const d = (r.w * r.h * grow) / (2 * (r.w + r.h));
    out.push({ ...r, w: r.w + 2 * d, h: r.h + 2 * d, score });
  }
  return out;
}

/**
 * Satır arası dar sütunlarda bulma modeli alt alta sayıları tek uzun kutu sanır. Böyle kutular, yazı bulunan
 * şeritlere göre satırlara bölünür.
 */
export function splitTall({ data, width: W, height: H }: Pixels, quads: Quad[]): Quad[] {
  const flat = quads.filter((q) => q.w > q.h * 1.5).map((q) => q.h).sort((a, b) => a - b);
  if (flat.length < 3) return quads;
  const line = flat[flat.length >> 1];
  return quads.flatMap((q) => {
    if (q.h < line * 1.7 || q.w < line * 0.4) return [q];
    const c = Math.cos(q.angle);
    const s = Math.sin(q.angle);
    const rows = Math.round(q.h);
    const cols = Math.min(400, Math.round(q.w));
    // Şeridin "yazılılığı": yatay komşular arasındaki parlaklık farkı. Dikey tablo çizgisi her şeritte aynıdır, düşülür
    const ink = new Float32Array(rows);
    for (let y = 0; y < rows; y++) {
      let prev = 0;
      for (let x = 0; x < cols; x++) {
        const u = ((x + 0.5) / cols - 0.5) * q.w;
        const v = y + 0.5 - rows / 2;
        const px = Math.min(W - 1, Math.max(0, Math.round(q.cx + u * c - v * s)));
        const py = Math.min(H - 1, Math.max(0, Math.round(q.cy + u * s + v * c)));
        const p = (py * W + px) * 4;
        const g = data[p] * 0.3 + data[p + 1] * 0.59 + data[p + 2] * 0.11;
        if (x) ink[y] += Math.abs(g - prev);
        prev = g;
      }
    }
    const r = Math.max(1, Math.round(line * 0.05));
    const smooth = Array.from(ink, (_, y) => {
      const part = ink.subarray(Math.max(0, y - r), y + r + 1);
      return part.reduce((a, b) => a + b, 0) / part.length;
    });
    const sorted = [...smooth].sort((a, b) => a - b);
    const low = sorted[Math.floor(rows * 0.05)];
    const cut = low + (sorted[Math.floor(rows * 0.9)] - low) * 0.3;
    const runs: [number, number][] = [];
    for (let y = 0; y < rows; y++) {
      if (smooth[y] <= cut) continue;
      const last = runs[runs.length - 1];
      if (last && y - last[1] <= 1) last[1] = y;
      else runs.push([y, y]);
    }
    // Harfler birbirine değiyorsa şerit bölünmez: beklenen aralıkta en boş yerden kesilir
    const steps = runs.slice(1).map((v, i) => v[0] - runs[i][0]).filter((v) => v > line * 0.4 && v < line * 1.4).sort((a, b) => a - b);
    const pitch = steps.length > 1 ? steps[steps.length >> 1] : line * 0.85;
    const lines = runs.flatMap(([a, b]): [number, number][] => {
      const n = Math.round((b - a + pitch * 0.35) / pitch);
      if (n < 2 || b - a < line * 1.1) return [[a, b]];
      const out: [number, number][] = [];
      let from = a;
      for (let k = 1; k < n; k++) {
        const near = a + ((b - a) * k) / n;
        let at = Math.round(near);
        for (let y = Math.round(near - pitch * 0.25); y <= near + pitch * 0.25; y++) if (smooth[y] < smooth[at]) at = y;
        out.push([from, at - 1]);
        from = at + 1;
      }
      return [...out, [from, b]];
    }).filter(([a, b]) => b - a > line * 0.3);
    if (lines.length < 2) return [q];
    return lines.map(([a, b]) => {
      const v = (a + b + 1) / 2 - rows / 2;
      // Kutularda harfin çevresinde pay olur; okuma modeli buna alışkındır
      return { ...q, cx: q.cx - v * s, cy: q.cy + v * c, h: Math.min(line * 1.2, (b - a + 1) * 1.55) };
    });
  });
}

export const LINE_HEIGHT = 48;

/** Kutuyu düz, 48 px yüksek satıra çevirir; okuma modelinin girişi (BGR, −1…1). Sağ kenar sıfırla dolar. */
export function lineInput({ data, width: W, height: H }: Pixels, q: Quad): { chw: Float32Array; width: number } {
  const width = Math.max(16, Math.min(2400, Math.round((q.w / q.h) * LINE_HEIGHT)));
  const c = Math.cos(q.angle);
  const s = Math.sin(q.angle);
  const step = q.h / LINE_HEIGHT;
  // Küçültürken örnekler arası ortalama: virgül kaybolmasın
  const taps = Math.min(4, Math.max(1, Math.ceil(step)));
  const n = width * LINE_HEIGHT;
  const chw = new Float32Array(n * 3);
  for (let y = 0; y < LINE_HEIGHT; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0];
      for (let j = 0; j < taps; j++) {
        for (let i = 0; i < taps; i++) {
          const u = ((x + (i + 0.5) / taps) / width - 0.5) * q.w;
          const v = ((y + (j + 0.5) / taps) / LINE_HEIGHT - 0.5) * q.h;
          const px = Math.min(W - 1, Math.max(0, q.cx + u * c - v * s));
          const py = Math.min(H - 1, Math.max(0, q.cy + u * s + v * c));
          const ix = Math.min(W - 2, Math.floor(px));
          const iy = Math.min(H - 2, Math.floor(py));
          const fx = px - ix;
          const fy = py - iy;
          const p = (iy * W + ix) * 4;
          for (let k = 0; k < 3; k++) {
            const a = data[p + k] * (1 - fx) + data[p + 4 + k] * fx;
            const b = data[p + W * 4 + k] * (1 - fx) + data[p + W * 4 + 4 + k] * fx;
            sum[k] += a * (1 - fy) + b * fy;
          }
        }
      }
      const i = y * width + x;
      for (let k = 0; k < 3; k++) chw[(2 - k) * n + i] = sum[k] / (taps * taps) / 127.5 - 1;
    }
  }
  return { chw, width };
}

/**
 * CTC çözümü: adım başına en olası harf, yinelenenler ve boş (0) atılır. Sözcükler harf aralığına göre bölünür;
 * modelin boşluk harfini atladığı geniş aralıklar da sözcük sonudur.
 */
export function decodeLine(probs: ArrayLike<number>, steps: number, classes: number, chars: string[], offset = 0): LineWord[] {
  const letters: { ch: string; at: number; conf: number }[] = [];
  let prev = 0;
  for (let t = 0; t < steps; t++) {
    let best = 0;
    let p = -1;
    for (let c = 0, i = offset + t * classes; c < classes; c++, i++) {
      if (probs[i] > p) {
        p = probs[i];
        best = c;
      }
    }
    if (best && best !== prev) letters.push({ ch: chars[best - 1] ?? ' ', at: (t + 0.5) / steps, conf: p });
    else if (best && letters.length) {
      const l = letters[letters.length - 1];
      l.conf = Math.max(l.conf, p);
    }
    prev = best;
  }
  const out: LineWord[] = [];
  const step = 1 / steps;
  const gaps = letters.slice(1).map((l, i) => l.at - letters[i].at).sort((a, b) => a - b);
  const typical = Math.max(step * 1.5, gaps[gaps.length >> 1] ?? 0);
  let cur: typeof letters = [];
  const flush = () => {
    const digits = cur.filter((l) => /[\d.,]/.test(l.ch));
    const by = digits.some((l) => /\d/.test(l.ch)) ? digits : cur;
    if (cur.length) out.push({ text: cur.map((l) => l.ch).join(''), from: cur[0].at - step, to: cur[cur.length - 1].at + step, conf: Math.min(...by.map((l) => l.conf)) });
    cur = [];
  };
  for (const l of letters) {
    if (l.ch === ' ' || l.ch === '　') {
      flush();
      continue;
    }
    const last = cur[cur.length - 1];
    // Boşluksuz okunmuş düz yazı: "(kcal)Yağ/Fat42(g)·Doymuş" ad ve değerlere ayrılır
    if (last && (l.at - last.at > typical * 3.2 || (last.ch === ')' && /[\p{L}\d]/u.test(l.ch)) || /[·•]/.test(l.ch))) flush();
    if (/[·•]/.test(l.ch)) continue;
    cur.push(l);
  }
  flush();
  return out;
}
