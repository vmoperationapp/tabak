import type { LabelVector } from './visionScore';
import { twinsOf } from '../data/visionTwins.ts';

/**
 * Tabaktaki farklı yiyecekleri kendiliğinden bulma. Görsel model fotoğrafı 14×14 parçaya bölerek bir kez okur; modelin son
 * katmanı (havuzlama) bu parçaların yalnız bir penceresine bakacak biçimde yeniden uygulanır (scripts/ml/pool-export.py).
 * Böylece fotoğraf bir kez incelenir ama yüzden çok bölgenin ayrı ayrı neye benzediği bilinir. Ölçüm: docs/tabak-analizi.md
 */
const GRID = 14;
const DIM = 768;
/** Pencere kenarı, fotoğrafın kısa kenarına oran */
const SCALES = [0.25, 0.35, 0.5];
/** Pencere kendi en iyi etiketine bu benzerliğin altında oy vermez */
const MIN_VOTE = 0.04;
/** Etiketler arası olasılığın keskinliği */
const SHARP = 0.02;
/** Bir yiyeceğin sayılması için toplam oy ve en emin pencerenin olasılığı */
const MIN_TOTAL = 1.5;
const MIN_PEAK = 0.25;
/** Aynı yere iki ayrı ad verilmesin: seçilenler arası en az uzaklık (0–1) */
const MIN_APART = 0.22;
export const MAX_PARTS = 4;

export interface Part {
  id: string;
  /** Fotoğrafta aynı görünen öteki yemekler (visionTwins) */
  twins?: string[];
  /** Yiyeceğin fotoğraftaki yaklaşık ortası: genişliğe ve yüksekliğe oran (0–1) */
  x: number;
  y: number;
}

export interface Windows {
  count: number;
  /** [pencere, 196]: pencerenin içinde 0, dışında çok küçük sayı */
  mask: Float32Array;
  centers: { x: number; y: number }[];
}

const steps = (n: number) => {
  const out: number[] = [];
  const step = Math.max(1, n >> 1);
  for (let i = 0; i < GRID - n; i += step) out.push(i);
  out.push(GRID - n);
  return out;
};

/** Fotoğrafın en-boy oranına göre yarı yarıya örtüşen kareler. */
export function partWindows(width: number, height: number): Windows {
  const masks: Float32Array[] = [];
  const centers: Windows['centers'] = [];
  for (const scale of SCALES) {
    const side = Math.min(width, height) * scale;
    const cells = (edge: number) => Math.max(2, Math.min(GRID, Math.round((GRID * side) / edge)));
    const nx = cells(width);
    const ny = cells(height);
    for (const y of steps(ny))
      for (const x of steps(nx)) {
        const m = new Float32Array(GRID * GRID).fill(-1e9);
        for (let r = y; r < y + ny; r++) m.fill(0, r * GRID + x, r * GRID + x + nx);
        masks.push(m);
        centers.push({ x: (x + nx / 2) / GRID, y: (y + ny / 2) / GRID });
      }
  }
  const mask = new Float32Array(masks.length * GRID * GRID);
  masks.forEach((m, i) => mask.set(m, i * GRID * GRID));
  return { count: masks.length, mask, centers };
}

/**
 * Her pencere en çok benzediği yiyeceklere oy verir. En çok oyu alan yiyecek seçilir, ona ait pencereler susar ve sıradaki
 * yiyecek kalan pencerelerden bulunur.
 */
export function pickParts(emb: ArrayLike<number>, centers: Windows['centers'], labels: LabelVector[], max = MAX_PARTS): Part[] {
  const n = centers.length;
  const L = labels.length;
  const prob = new Float32Array(n * L);
  const vote = new Float32Array(n * L);
  const s = new Float32Array(L);
  // Aynı görünen yemeklerin oyları bölünmesin: hepsi listede önce gelenin hesabına yazılır
  const at = new Map(labels.map((l, i) => [l.id, i]));
  const twins = labels.map((l) => twinsOf(l.id).filter((id) => at.has(id)));
  const main = twins.map((g, i) => Math.min(i, ...g.map((id) => at.get(id)!)));
  for (let w = 0; w < n; w++) {
    let norm = 0;
    for (let i = 0; i < DIM; i++) norm += emb[w * DIM + i] ** 2;
    norm = Math.sqrt(norm) || 1;
    let best = -Infinity;
    for (let l = 0; l < L; l++) {
      const v = labels[l].v;
      let d = 0;
      for (let i = 0; i < DIM; i++) d += v[i] * emb[w * DIM + i];
      s[l] = d / norm;
      if (s[l] > best) best = s[l];
    }
    let sum = 0;
    for (let l = 0; l < L; l++) sum += Math.exp((s[l] - best) / SHARP);
    for (let l = 0; l < L; l++) {
      const p = Math.exp((s[l] - best) / SHARP) / sum;
      prob[w * L + main[l]] += p;
      if (s[l] >= MIN_VOTE) vote[w * L + main[l]] += p;
    }
  }
  const open = new Uint8Array(n).fill(1);
  const used = new Set<number>();
  const out: Part[] = [];
  while (out.length < max) {
    let top = -1;
    let topSum = MIN_TOTAL;
    for (let l = 0; l < L; l++) {
      if (used.has(l)) continue;
      let sum = 0;
      for (let w = 0; w < n; w++) if (open[w]) sum += vote[w * L + l];
      if (sum >= topSum) [top, topSum] = [l, sum];
    }
    if (top < 0) break;
    let x = 0;
    let y = 0;
    let peak = 0;
    for (let w = 0; w < n; w++) {
      if (!open[w]) continue;
      const v = vote[w * L + top];
      x += (v * centers[w].x) / topSum;
      y += (v * centers[w].y) / topSum;
      peak = Math.max(peak, v);
      if (prob[w * L + top] > 0.25) open[w] = 0;
    }
    used.add(top);
    if (peak >= MIN_PEAK && out.every((p) => Math.hypot(p.x - x, p.y - y) >= MIN_APART)) out.push({ id: labels[top].id, ...(twins[top].length ? { twins: twins[top] } : {}), x, y });
  }
  return out;
}
