/** Görüntü gömmesini etiket gömmeleriyle karşılaştırır (kosinüs benzerliği). */
export interface LabelVector {
  id: string;
  v: Float32Array;
}

export interface VisionGuess {
  id: string;
  score: number;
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
 * En yüksek k etiketi döndürür. En iyi skor eşiğin altındaysa boş dizi döner
 * ("tanınamadı"); eşiği geçen ilk k içinden eşiğin altındakiler de atılır.
 */
export function rankLabels(image: ArrayLike<number>, labels: LabelVector[], k: number, minScore: number): VisionGuess[] {
  let norm = 0;
  for (let i = 0; i < image.length; i++) norm += image[i] * image[i];
  norm = Math.sqrt(norm) || 1;
  const scores = labels.map((l) => {
    let s = 0;
    for (let i = 0; i < l.v.length; i++) s += l.v[i] * image[i];
    return { id: l.id, score: s / norm };
  });
  scores.sort((a, b) => b.score - a.score);
  if (!scores.length || scores[0].score < minScore) return [];
  return scores.slice(0, k).filter((s) => s.score >= minScore);
}
