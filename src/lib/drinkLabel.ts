import { tapSquare, type Spot } from './visionCrop';

export function drinkId(label: string): string | undefined {
  const text = label.toLocaleLowerCase('tr-TR').replaceAll('ı', 'i').normalize('NFD').replace(/\p{M}/gu, '');
  const names = new Set<string>();
  const words = text.split(/[^a-z]+/);
  for (const word of words) {
    if (word === 'ayran' || word === 'kefir' || word === 'sut') names.add(word);
    if (word === 'kola' || word === 'cola') names.add('kola');
  }
  if (/\bmaden\s+suyu\b/.test(text)) names.add('maden-suyu');
  if (/\b(zero|light|sekersiz|diyet)\b/.test(text) && names.has('kola')) return;
  // The catalog milk entry is specifically semi-skimmed.
  if (names.has('sut') && !/\byarim\s+yagli\b/.test(text)) return;
  return names.size === 1 ? [...names][0] : undefined;
}

export async function readDrink(blob: Blob, point: Spot, signal: AbortSignal) {
  const [{ loadImage }, { recognizeLabel }] = await Promise.all([import('./photos'), import('./ocr')]);
  const image = await loadImage(blob);
  const { x, y, size } = tapSquare(image.naturalWidth, image.naturalHeight, point, .26);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 750;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  for (const turns of [1, 0, 3, 2]) {
    if (signal.aborted) return;
    ctx.setTransform(1, 0, 0, 1, 375, 375);
    ctx.rotate(turns * Math.PI / 2);
    ctx.fillStyle = 'white';
    ctx.fillRect(-375, -375, 750, 750);
    ctx.drawImage(image, x, y, size, size, -375, -375, 750, 750);
    const crop = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!crop || signal.aborted) return;
    const id = drinkId(await recognizeLabel(crop, undefined, signal));
    if (id) return id;
  }
}
