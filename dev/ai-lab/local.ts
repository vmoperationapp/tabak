import { contextualParts, openChoices } from '../../src/lib/visionParts';
// YALNIZ GELİŞTİRME. Uygulamanın kendi fotoğraf akışının ilk ekranı: bulunan yemekler ve tipik porsiyonları.
import { classifyPhoto } from '../../src/lib/vision';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { USDA_BY_ID } from '../../src/data/usda';
import { typicalPortion } from '../../src/data/typical';
import { makeItem, itemNutrients } from '../../src/lib/portions';
import type { Answer, LabFood } from './shared';

export async function localAnswer(blob: Blob): Promise<Answer & { offered: string[] }> {
  const t = performance.now();
  const r = await classifyPhoto(blob);
  const ms = Math.round(performance.now() - t);
  // Birden çok yiyecek ayrıldıysa her birinin ilk adı, yoksa bütün fotoğrafın ilk önerisi (VisionSuggestions ile aynı)
  const parts = r.parts.length > 1 ? contextualParts(r.parts, CATALOG_BY_ID) : [];
  const found = parts.length ? parts.map(p => ({ id: p.choices ? openChoices(p,parts)[0] ?? p.id : p.id, sure: !p.choices })) : r.guesses.slice(0, 1).map((g) => ({ id: g.id, sure: false }));
  const foods = found.flatMap(({ id, sure }): LabFood[] => {
    const f = CATALOG_BY_ID.get(id) ?? USDA_BY_ID.get(id);
    if (!f) return [];
    const p = typicalPortion(f);
    const item = makeItem(f, p.measure, p.quantity);
    return [{ id, name: f.name, g: item.grams, kcal: itemNutrients(item).kcal, sure }];
  });
  return { foods, ms, model: 'cihazdaki model', offered: [...r.guesses.map((g) => g.id), ...parts.flatMap(p => p.choices ? openChoices(p,parts) : [p.id, ...(p.twins ?? [])])] };
}
