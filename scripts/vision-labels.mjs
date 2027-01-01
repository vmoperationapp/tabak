// Görsel model için etiket istemleri (değerlendirme ve gömme üretimi ortak kullanır).
import { readFileSync } from 'node:fs';
import { VISION_LABELS, VISION_LABELS_ADDED, VISION_LABELS_US, VISION_LABELS_WORLD } from '../src/data/visionLabels.ts';
import { CATALOG_BY_ID } from '../src/data/catalog.ts';

const usda = JSON.parse(readFileSync(new URL('../src/data/usda.json', import.meta.url), 'utf8'));
const US_NAME = new Map(usda.foods.map((f) => [f.id, f.nameEn.replace(/, .*$/, '')]));

const FOLD = { ç: 'c', ğ: 'g', ı: 'i', İ: 'I', ö: 'o', ş: 's', ü: 'u', Ç: 'C', Ğ: 'G', Ö: 'O', Ş: 'S', Ü: 'U' };
const fold = (s) => s.replace(/[çğıİöşüÇĞÖŞÜ]/g, (c) => FOLD[c]).replace(/\s*\(.*\)$/, '');

export const LABEL_IDS = Object.keys(VISION_LABELS);
export const US_LABEL_IDS = Object.keys(VISION_LABELS_US);
export const WORLD_LABEL_IDS = Object.keys(VISION_LABELS_WORLD);
/** Etiket dosyasında hep en sonda */
export const ADDED_LABEL_IDS = Object.keys(VISION_LABELS_ADDED);

export function promptsFor(id) {
  if (VISION_LABELS_US[id]) {
    const d = VISION_LABELS_US[id];
    return [`a photo of ${d}.`, `a photo of ${US_NAME.get(id)}, an American dish.`, `a close-up photo of ${d}, food.`];
  }
  if (VISION_LABELS_WORLD[id]) {
    const d = VISION_LABELS_WORLD[id];
    return [`a photo of ${d}.`, `a photo of ${US_NAME.get(id).replace(/ \(.*\)$/, '')}, a dish.`, `a close-up photo of ${d}, food.`];
  }
  const desc = VISION_LABELS[id] ?? VISION_LABELS_ADDED[id];
  const tr = fold(CATALOG_BY_ID.get(id)?.name ?? id);
  return [`a photo of ${desc}.`, `a photo of ${tr}, a Turkish dish.`, `a close-up photo of ${desc}, food.`];
}
