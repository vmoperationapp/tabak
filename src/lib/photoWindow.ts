/** Çok uzun fotoğraf ekranı kaplamasın: genişliğin en çok bu katı yükseklikte bir pencere görünür */
const MAX = 1.1;
/** Numaralar pencerenin kenarına yapışmasın */
const EDGE = 0.09;

/**
 * Öğün fotoğrafının ekranda görünen bölümü. Birim fotoğrafın genişliğidir: `height` pencerenin yüksekliği, `offset` fotoğrafın üstten
 * ne kadar kaydığıdır. Bulunan yiyeceklerin hepsi pencereye sığmıyorsa ya da kullanıcı fotoğrafa dokunacaksa fotoğrafın tamamı görünür.
 */
export function photoWindow(width: number, height: number, points: { y: number }[], whole: boolean): { height: number; offset: number } {
  const full = height / width;
  if (whole || full <= MAX) return { height: full, offset: 0 };
  const ys = points.map((p) => p.y);
  const top = ys.length ? Math.max(0, Math.min(...ys) - EDGE) * full : 0;
  const bottom = ys.length ? Math.min(1, Math.max(...ys) + EDGE) * full : full;
  if (ys.length && bottom - top > MAX) return { height: full, offset: 0 };
  return { height: MAX, offset: Math.max(0, Math.min(full - MAX, (top + bottom - MAX) / 2)) };
}
