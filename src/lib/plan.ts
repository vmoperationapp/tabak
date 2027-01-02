import { INGREDIENT_BY_ID, type Aisle } from '../data/ingredients';
import { RECIPE_BY_FOOD } from '../data/recipes';
import { itemName } from '../data/foodNames';
import { lang } from './i18n';
import { recipeTotalGrams } from './recipes';
import { addDays, daysBetween } from './dates';
import { suggestionPool, buildFit } from './suggestions';
import type { Prefs } from './foodFit';
import type { Food, FoodCategory, MealItem, MealType, PlannedMeal, ShoppingItem } from './types';

/**
 * Haftalık plan ve alışveriş listesi. Planlanan yemek yenmiş sayılmaz (Fud AI `FoodPlanning` ile aynı
 * ilke, MIT; kod burada yeniden yazıldı).
 */

/** Günlük hedefin öğünlere dağılımı */
export const PLAN_SHARE: Record<MealType, number> = { kahvalti: 0.27, ogle: 0.33, aksam: 0.3, ara: 0.1 };
const REPEAT_GAP_DAYS = 3;

/**
 * Üç ana öğün de planlanan günde ara öğünün payı üçüne dağılır; yoksa gün toplamı hep hedefin altında kalıyordu.
 * Eksik öğünü olan günde pay büyümez: planlanmayan öğün başka öğünle telafi edilmez.
 */
function shareScale(types: MealType[]): number {
  const full = (['kahvalti', 'ogle', 'aksam'] as const).every((x) => types.includes(x));
  return full && !types.includes('ara') ? 1 / (1 - PLAN_SHARE.ara) : 1;
}

export interface AutoPlanInput extends Prefs {
  dates: string[];
  types: MealType[];
  /** Zaten planlanmış öğünler: dolu yerler atlanır, yakındaki tekrarlar önlenir */
  existing: Pick<PlannedMeal, 'date' | 'type' | 'items' | 'templateId'>[];
  kcalTarget?: number;
  pantry: string[];
  foods: Map<string, Food>;
  /** Önerilmeyecek şablonlar */
  avoid?: string[];
  /** 0–1 arası; testlerde sabitlenir */
  random?: () => number;
}

type NewPlan = Omit<PlannedMeal, 'id' | 'createdAt'>;

export function autoPlan(input: AutoPlanInput): NewPlan[] {
  const random = input.random ?? Math.random;
  const out: NewPlan[] = [];
  const used: { date: string; main: string }[] = input.existing.filter((p) => p.items.length).map((p) => ({ date: p.date, main: p.items[0].foodId }));
  for (const date of input.dates) {
    const scale = shareScale([...input.types, ...input.existing.filter((p) => p.date === date).map((p) => p.type)]);
    for (const type of input.types) {
      if (input.existing.some((p) => p.date === date && p.type === type)) continue;
      const pool = suggestionPool(type, input).filter((c) => !input.avoid?.includes(c.template.id));
      const budget = input.kcalTarget ? input.kcalTarget * PLAN_SHARE[type] * scale : undefined;
      const best = pool
        .map((c) => {
          const main = c.template.items[0].foodId;
          const gap = Math.min(Infinity, ...used.filter((u) => u.main === main).map((u) => Math.abs(daysBetween(u.date, date))));
          const fit = buildFit(c, budget, type);
          return { c, main, fit, score: (gap <= REPEAT_GAP_DAYS ? 3 - gap * 0.5 : 0) + fit.miss - 0.15 * Math.min(2, c.pantryMatches.length) + random() * 0.25 };
        })
        .sort((a, b) => a.score - b.score)[0];
      if (!best) continue;
      used.push({ date, main: best.main });
      out.push({ date, type, items: best.fit.items, templateId: best.c.template.id });
    }
  }
  return out;
}

export const planDates = (from: string, days = 7): string[] => Array.from({ length: days }, (_, i) => addDays(from, i));

const CATEGORY_AISLE: Record<FoodCategory, Aisle> = {
  kahvalti: 'sut_yumurta',
  corba: 'diger',
  ana_yemek: 'diger',
  tahil: 'firin',
  sebze: 'sebze_meyve',
  salata_meze: 'sebze_meyve',
  et_balik: 'et_balik',
  hamur_isi: 'firin',
  tatli: 'diger',
  meyve: 'sebze_meyve',
  kuruyemis: 'diger',
  icecek: 'diger',
  yag_sos: 'yag_baharat',
};

/** Pişmiş ağırlıktan satın alınacak ağırlığa: yemek → malzeme ve çarpan */
const BUY_AS: Record<string, { id: string; factor: number }> = {
  'yumurta-haslama': { id: 'yumurta', factor: 1 },
  'sahanda-yumurta': { id: 'yumurta', factor: 1.05 },
};
/** Haşlanınca su çeken; listede kuru ağırlığı yazılır */
const DRY_FACTOR: Record<string, number> = { makarna: 0.42 };
/** Demlenen içeceklerin içtiğiniz ağırlığı sudur, listeye yazılmaz */
const SKIP = new Set(['cay', 'turk-kahvesi', 'us-filtre-kahve', 'us-hazir-kahve', 'us-yesil-cay', 'us-bitki-cayi']);

export type ShoppingLine = Pick<ShoppingItem, 'id' | 'name' | 'grams' | 'aisle'>;

export function shoppingName(id: string, fallback: string): string {
  const ing = INGREDIENT_BY_ID.get(id.replace(/^plan:/, ''));
  return ing ? (lang === 'en' ? ing.nameEn : ing.name) : fallback;
}

export function shoppingFromItems(items: MealItem[], foods: Map<string, Food>, people = 1): ShoppingLine[] {
  const lines = new Map<string, ShoppingLine>();
  const add = (key: string, name: string, aisle: string, grams: number) => {
    if (grams <= 0) return;
    const id = `plan:${key}`;
    const prev = lines.get(id);
    lines.set(id, { id, name: prev?.name ?? name, aisle: prev?.aisle ?? aisle, grams: (prev?.grams ?? 0) + grams });
  };
  const visit = (item: MealItem, k: number, depth: number) => {
    const grams = item.grams * k;
    const id = item.foodId.replace(/^malz-/, '');
    if (SKIP.has(id)) return;
    const own = foods.get(item.foodId)?.recipe;
    if (own && depth < 3) {
      const total = recipeTotalGrams(own);
      own.items.forEach((i) => visit(i, grams / total, depth + 1));
      return;
    }
    const recipe = RECIPE_BY_FOOD.get(item.foodId);
    if (recipe) {
      for (const [ing, g] of recipe.ingredients) {
        const x = INGREDIENT_BY_ID.get(ing)!;
        add(ing, x.name, x.aisle, (g * grams) / recipe.yieldGrams);
      }
      return;
    }
    const as = BUY_AS[id];
    const ing = INGREDIENT_BY_ID.get(as?.id ?? id);
    if (ing) add(ing.id, ing.name, ing.aisle, grams * (as?.factor ?? 1));
    else add(item.foodId, itemName(item), CATEGORY_AISLE[foods.get(item.foodId)?.category ?? 'ana_yemek'], grams * (DRY_FACTOR[id] ?? 1));
  };
  for (const i of items) visit(i, people, 0);
  return [...lines.values()].map((l) => ({ ...l, grams: Math.max(1, Math.round(l.grams!)) }));
}

export const shoppingFromPlans = (plans: Pick<PlannedMeal, 'items'>[], foods: Map<string, Food>, people = 1): ShoppingLine[] =>
  shoppingFromItems(plans.flatMap((p) => p.items), foods, people);
