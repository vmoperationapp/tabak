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
