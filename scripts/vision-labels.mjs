// Görsel model için etiket istemleri (değerlendirme ve gömme üretimi ortak kullanır).
import { VISION_LABELS } from '../src/data/visionLabels.ts';
import { CATALOG_BY_ID } from '../src/data/catalog.ts';

const FOLD = { ç: 'c', ğ: 'g', ı: 'i', İ: 'I', ö: 'o', ş: 's', ü: 'u', Ç: 'C', Ğ: 'G', Ö: 'O', Ş: 'S', Ü: 'U' };
const fold = (s) => s.replace(/[çğıİöşüÇĞÖŞÜ]/g, (c) => FOLD[c]).replace(/\s*\(.*\)$/, '');

export const LABEL_IDS = Object.keys(VISION_LABELS);

export function promptsFor(id) {
  const desc = VISION_LABELS[id];
  const tr = fold(CATALOG_BY_ID.get(id)?.name ?? id);
  return [`a photo of ${desc}.`, `a photo of ${tr}, a Turkish dish.`, `a close-up photo of ${desc}, food.`];
}
