import { twinsOf } from '../data/visionTwins.ts';

/** Görüntü gömmesini etiket gömmeleriyle karşılaştırır (kosinüs benzerliği). */
export interface LabelVector {
  id: string;
  v: Float32Array;
}

export interface VisionGuess {
  id: string;
  score: number;
  /** Fotoğrafta aynı görünen öteki yemekler (visionTwins); aralarından kullanıcı seçer */
  twins?: string[];
}

export function decodeLabels(json: { dim: number; labels: { id: string; emb: string }[] }): LabelVector[] {
  return json.labels.map((l) => {
    const bin = atob(l.emb);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const v = new Float32Array(bytes.buffer);
    if (v.length !== json.dim) throw new Error(`Etiket boyutu hatalı: ${l.id}`);
    return { id: l.id, v };
  });
}

/**
 * Yakın plan etiketleri (`near`): tabaktan kesilen parça tek yemek fotoğrafına benzemediği için ayrı eğitildi (scripts/ml/ayir/yakin.py).
 * Önce `labels` ile aynı sırada uygulamanın yemekleri, sonra uygulamada adı olmayan yiyecekler (biber, sos, yeşillik...) gelir. 8 bittir.
 */
export function decodeNear(json: { dim: number; near: { id: string; scale: number; emb: string }[] }): LabelVector[] {
  return json.near.map(({ id, scale, emb }) => {
    const bytes = Int8Array.from(atob(emb), (c) => c.charCodeAt(0));
    if (bytes.length !== json.dim) throw new Error(`Etiket boyutu hatalı: ${id}`);
    return { id, v: Float32Array.from(bytes, (b) => b * scale) };
  });
}

/** Görüntünün her etikete kosinüs benzerliği, `labels` sırasıyla */
export function labelScores(image: ArrayLike<number>, labels: LabelVector[]): Float32Array {
  let norm = 0;
  for (let i = 0; i < image.length; i++) norm += image[i] * image[i];
  norm = Math.sqrt(norm) || 1;
  return Float32Array.from(labels, (l) => {
    let s = 0;
    for (let i = 0; i < l.v.length; i++) s += l.v[i] * image[i];
    return s / norm;
  });
}

/**
 * Dokunulan yerin önerileri. Orada yemek olup olmadığına `labels` karar verir (yemek olmayan fotoğraflarla birlikte eğitildi), hangi yemek olduğuna `near`:
 * dokunulan kare tek yemek fotoğrafından çok yakın plana benzer. Uygulamada adı olmayan yiyecekler önerilmez.
 */
export function rankTap(image: ArrayLike<number>, labels: LabelVector[], near: LabelVector[], k: number, minScore: number, minBest: number): VisionGuess[] {
  const food = labelScores(image, labels).some((s) => s >= minBest);
  return food ? rankLabels(image, near.slice(0, labels.length), k, minScore) : [];
}

/** Worker'ın her isteği: dokunulan yer ya da fotoğrafın bütünü */
export const rankRequest = (tapped: boolean, image: ArrayLike<number>, labels: LabelVector[], near: LabelVector[], k: number, minScore: number, minBest: number): VisionGuess[] =>
  tapped ? rankTap(image, labels, near, k, minScore, minBest) : rankLabels(image, labels, k, minScore, minBest);

/**
 * En yüksek k etiketi döndürür. En iyi skor minBest'in altındaysa boş dizi döner
 * ("tanınamadı"); sonrakilerden minScore altındakiler atılır.
 * Birbirinden ayrılamayan yemekler tek öneri sayılır, yerlerine sıradaki yemek gelir.
 */
export function rankLabels(image: ArrayLike<number>, labels: LabelVector[], k: number, minScore: number, minBest = minScore): VisionGuess[] {
  const near = labelScores(image, labels);
  const scores = labels.map((l, i) => ({ id: l.id, score: near[i] }));
  scores.sort((a, b) => b.score - a.score);
  if (!scores.length || scores[0].score < minBest) return [];
  const out: VisionGuess[] = [];
  const shown = new Set<string>();
  for (const s of scores) {
    if (out.length === k || s.score < minScore) break;
    if (shown.has(s.id)) continue;
    const twins = twinsOf(s.id).filter((id) => labels.some((l) => l.id === id));
    out.push(twins.length ? { ...s, twins } : s);
    twins.forEach((id) => shown.add(id));
  }
  return out;
}
