export type Mark = [number, number];

/** Fit equally spaced points from the first, second and final taps. Never silently round a half-step. */
export function estimateRow([first, second, last]: Mark[], width: number, height: number): Mark[] | null {
  if (!first || !second || !last || !(width > 0 && height > 0)) return null;
  if (![first, second, last].every(p => p.every(v => Number.isFinite(v) && v >= 0 && v <= 1))) return null;
  const dx = (second[0] - first[0]) * width, dy = (second[1] - first[1]) * height;
  const ax = (last[0] - first[0]) * width, ay = (last[1] - first[1]) * height;
  const pitch = Math.hypot(dx, dy);
  if (pitch < 12 || dx * ax + dy * ay <= 0) return null;
  const span = Math.hypot(ax, ay);
  const steps = Math.round(span / pitch);
  if (steps < 2 || steps > 29 || Math.abs(span / pitch - steps) > .4) return null;
  if (Math.abs(dx * ay - dy * ax) / span > pitch * .28) return null;
  return Array.from({length: steps + 1}, (_, i): Mark => [
    first[0] + (last[0] - first[0]) * i / steps,
    first[1] + (last[1] - first[1]) * i / steps,
  ]);
}
