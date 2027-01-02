import { t } from './i18n';
import { TEMPLATES, type MealTemplate } from '../data/templates';
import { fits, foodFit, type Prefs } from './foodFit';
import type { Food, MealItem, MealType, Nutrients } from './types';
import type { Targets } from './nutrition';
import { makeItem, mealNutrients } from './portions';
import { normalizeTr } from './search';

export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  kahvalti: t('Kahvaltı'),
  ogle: t('Öğle'),
  aksam: t('Akşam'),
  ara: t('Ara öğün'),
};

export const MEAL_TYPE_ORDER: MealType[] = ['kahvalti', 'ogle', 'aksam', 'ara'];

/** Bugün dışındaki günlere eklenen öğünlerin varsayılan saati */
export const DEFAULT_TIME: Record<MealType, string> = { kahvalti: '08:30', ogle: '13:00', aksam: '19:00', ara: '16:00' };

export function mealTypeForTime(d: Date): MealType {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 5 && h < 10.5) return 'kahvalti';
  if (h >= 11.5 && h < 15) return 'ogle';
  if (h >= 17.5 && h < 22) return 'aksam';
  return 'ara';
}

/** Kalan enerjinin bu öğüne düşen yaklaşık payı (sonraki öğünler için pay bırakır). */
const SHARE: Record<MealType, number> = { kahvalti: 0.3, ogle: 0.45, aksam: 0.85, ara: 0.2 };
const BUDGET_LIMITS: Record<MealType, [number, number]> = {
  kahvalti: [250, 800],
  ogle: [300, 900],
  aksam: [300, 900],
  ara: [100, 300],
};
const SCALES = [0.5, 0.75, 1, 1.25, 1.5];
/** Planda yüksek hedefler için; yoksa 2.200 kcal üstünde gün hep eksik kalıyor */
const PLAN_SCALES = [...SCALES, 1.75, 2];
/** Kalan enerji bunun altındaysa yalnız hafif seçenekler gösterilir. */
export const LOW_REMAINING_KCAL = 150;

export interface SuggestionInput extends Prefs {
  now: Date;
  mealType?: MealType;
  targets?: Targets;
  hasMacroTargets?: boolean;
  consumed: Nutrients;
  /** Bugün kaydedilmiş öğün türleri; verilmezse saati gelen ana öğün yenmemiş sayılır */
  eaten?: MealType[];
  pantry: string[];
  foods: Map<string, Food>;
  /** Yeme bozukluğu öyküsü: kalan enerji az diye öğün küçültülmez, tipik porsiyon önerilir */
  neverLight?: boolean;
}

export interface Suggestion {
  template: MealTemplate;
  items: MealItem[];
  nutrients: Nutrients;
  scale: number;
  pantryMatches: string[];
}

export interface SuggestionResult {
  mode: 'fit' | 'light' | 'no-target';
  mealType: MealType;
  budget?: number;
  remaining?: number;
  suggestions: Suggestion[];
  /** Filtreler (alerjen, vejetaryen) nedeniyle öneri bulunamadıysa açıklama */
  emptyReason?: string;
}

function templateFoods(tpl: MealTemplate, foods: Map<string, Food>): Food[] | null {
  const list: Food[] = [];
  for (const it of tpl.items) {
    const f = foods.get(it.foodId);
    if (!f) return null;
    list.push(f);
  }
  return list;
}

const allowed = (fs: Food[], prefs: Prefs): boolean => fs.every((f) => fits(foodFit(f, prefs)));

function roundQty(q: number, base: number): number {
  if (base >= 2) return Math.max(1, Math.round(q));
  return Math.max(0.5, Math.round(q * 2) / 2);
}

function build(tpl: MealTemplate, fs: Food[], scale: number): { items: MealItem[]; nutrients: Nutrients } {
  const items = tpl.items.map((it, i) => makeItem(fs[i], it.measureIndex, roundQty(it.quantity * scale, it.quantity)));
  return { items, nutrients: mealNutrients({ items }) };
}

export function pantryMatches(fs: Food[], pantry: string[]): string[] {
  const words = pantry.map((p) => ({ raw: p, n: normalizeTr(p) })).filter((p) => p.n.length >= 2);
  if (words.length === 0) return [];
  const hay = fs.flatMap((f) => [normalizeTr(f.name), ...(f.aliases ?? []).map(normalizeTr)]).join(' ').split(' ');
  return words.filter((w) => hay.some((h) => h.startsWith(w.n) || (h.length >= 4 && w.n.startsWith(h)))).map((w) => w.raw);
}

export interface PoolEntry {
  template: MealTemplate;
  foods: Food[];
  pantryMatches: string[];
}

/** Tercih ve alerjenlere uyan şablonlar (haftalık plan için). */
export function suggestionPool(type: MealType, input: Prefs & Pick<SuggestionInput, 'foods' | 'pantry'>): PoolEntry[] {
  return TEMPLATES.filter((tpl) => tpl.mealTypes.includes(type)).flatMap((template) => {
    const fs = templateFoods(template, input.foods);
    return fs && allowed(fs, input) ? [{ template, foods: fs, pantryMatches: pantryMatches(fs, input.pantry) }] : [];
  });
}

/** Şablonu enerji payına en yakın ölçekte kurar. Pay yoksa tipik porsiyon. `miss` göreli sapmadır. */
export function buildFit(entry: PoolEntry, budget: number | undefined, type: MealType): { items: MealItem[]; miss: number } {
  if (budget === undefined) return { items: build(entry.template, entry.foods, 1).items, miss: 0 };
  return (type === 'ara' ? SCALES.filter((s) => s <= 1) : PLAN_SCALES)
    .map((s) => build(entry.template, entry.foods, s))
    .map((b) => ({ items: b.items, miss: Math.abs(b.nutrients.kcal - budget) / budget }))
    .sort((a, b) => a.miss - b.miss)[0];
}

/** Öneri bağlantısından (şablon + ölçek) öğün kalemlerini yeniden kurar. */
export function buildTemplateItems(templateId: string, scale: number, foods: Map<string, Food>): MealItem[] | null {
  const tpl = TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return null;
  const fs = templateFoods(tpl, foods);
  if (!fs) return null;
  const s = SCALES.includes(scale) ? scale : 1;
  return build(tpl, fs, s).items;
}

export function suggestMeals(input: SuggestionInput, count = 3): SuggestionResult {
  const mealTypeNow = input.mealType ?? mealTypeForTime(input.now);
  const left = input.targets && input.targets.kcal > 0 ? input.targets.kcal - input.consumed.kcal : undefined;
  const hasTarget = left !== undefined && !(input.neverLight && left * SHARE[mealTypeNow] < BUDGET_LIMITS[mealTypeNow][0]);
  const remaining = hasTarget ? left : undefined;
  const light = remaining !== undefined && remaining < LOW_REMAINING_KCAL;
  const mode: SuggestionResult['mode'] = !hasTarget ? 'no-target' : light ? 'light' : 'fit';
  // Hedef dolduysa da saati gelen ve yenmemiş ana öğün atıştırmalıkla geçiştirilmez; o öğünün hafif seçenekleri gelir
  const mealType: MealType = light && (mealTypeNow === 'ara' || input.eaten?.includes(mealTypeNow)) ? 'ara' : mealTypeNow;
  const lightMeal = light && mealType !== 'ara';

  let budget: number | undefined;
  if (mode === 'fit') {
    const [lo, hi] = BUDGET_LIMITS[mealType];
    budget = Math.min(hi, Math.max(lo, remaining! * SHARE[mealType]));
  } else if (mode === 'light') {
    budget = lightMeal ? BUDGET_LIMITS[mealType][0] : 150;
  }

  const pool = TEMPLATES.map((tpl) => ({ tpl, fs: templateFoods(tpl, input.foods) })).filter(
    (x): x is { tpl: MealTemplate; fs: Food[] } => x.fs !== null && allowed(x.fs, input),
  );

  let candidates = pool.filter((x) => x.tpl.mealTypes.includes(mealType));
  if (candidates.length < count && (!light || lightMeal)) candidates = pool;

  const remainingProtein =
    hasTarget && input.hasMacroTargets !== false ? Math.max(0, input.targets!.protein - input.consumed.protein) : 0;

  const scored = candidates.map(({ tpl, fs }) => {
    const matches = pantryMatches(fs, input.pantry);
    let best = { scale: 1, ...build(tpl, fs, 1), score: 0 };
    if (budget !== undefined) {
      const scales = mealType === 'ara' ? SCALES.filter((s) => s <= 1) : SCALES;
      let bestScore = Infinity;
      for (const s of scales) {
        const b = build(tpl, fs, s);
        const score = Math.abs(b.nutrients.kcal - budget) / budget;
        if (score < bestScore) {
          bestScore = score;
          best = { scale: s, ...b, score };
        }
      }
      if (remainingProtein > 0 && mode === 'fit') {
        const wanted = remainingProtein * SHARE[mealType];
        const ratio = Math.min(1, best.nutrients.protein / Math.max(1, wanted));
        best.score += 0.3 * (1 - ratio);
      }
      if (light && !lightMeal) best.score = best.nutrients.kcal / 1000;
    }
    best.score -= 0.4 * Math.min(2, matches.length);
    return { template: tpl, items: best.items, nutrients: best.nutrients, scale: best.scale, pantryMatches: matches, score: best.score };
  });

  scored.sort((a, b) => a.score - b.score);

  const picked: Suggestion[] = [];
  const usedMain = new Set<string>();
  for (const s of scored) {
    const main = s.template.items[0].foodId;
    if (usedMain.has(main)) continue;
    usedMain.add(main);
    picked.push({ template: s.template, items: s.items, nutrients: s.nutrients, scale: s.scale, pantryMatches: s.pantryMatches });
    if (picked.length >= count) break;
  }

  return {
    mode,
    mealType,
    budget,
    remaining,
    suggestions: picked,
    emptyReason:
      picked.length === 0
        ? t('Tercihlerinize uyan öneri yok.')
        : undefined,
  };
}
