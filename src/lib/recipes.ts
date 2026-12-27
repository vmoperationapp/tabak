import { MICROS_BY_FOOD } from '../data/micros';
import { RECIPE_BY_FOOD, type Recipe } from '../data/recipes';
import { t } from './i18n';
import { sumNutrients, itemNutrients } from './portions';
import { normalizeTr } from './search';
import { MICRO_KEYS, type AllergenId, type Food, type FoodDiet, type MealItem, type Micros, type RecipeData } from './types';

/**
 * Kişisel tarif → yemek. Tarif `foods` tablosunda sıradan bir yemek gibi durur; böylece arama, favori,
 * plan, yedek ve öğün ekleme aynen çalışır. (Pişmiş ağırlık fikri openCalory `recipe-builder.ts`'ten, MIT.)
 */
export function recipeTotalGrams(r: Pick<RecipeData, 'items' | 'yieldGrams'>): number {
  return r.yieldGrams ?? r.items.reduce((s, i) => s + i.grams, 0);
}

/** Bir porsiyonun ağırlığı. Katalogdaki ilk ölçü bazen tek köfte ya da kaşıktır; tarifte porsiyon esas alınır. */
export const servingGrams = (food: Food, library?: Pick<Recipe, 'yieldGrams' | 'servings'>): number =>
  library ? Math.round(library.yieldGrams / library.servings) : food.recipe ? Math.round(recipeTotalGrams(food.recipe) / food.recipe.servings) : (food.measures[0]?.grams ?? 100);

/** Alerjen listesi eksiksiz mi? Gömülü yemeklerde evet; kullanıcının yemeğinde ancak liste varsa. */
export const allergensKnown = (f: Food | undefined): boolean =>
  !!f && !f.allergensPartial && (f.source === 'katalog' || f.source === 'usda' || f.allergens !== undefined);

const r1 = (n: number) => Math.round(n * 10) / 10;

const DIET_ORDER: FoodDiet[] = ['et', 'deniz', 'vejetaryen', 'vegan'];
/** Karışımın beslenme biçimi en kısıtlayıcı malzemeninkidir; et olduğu biliniyorsa bilinmeyenler sonucu değiştirmez. */
function mixDiet(used: (Food | undefined)[]): Pick<Food, 'diet' | 'pork'> {
  const list = used.map((f) => f?.diet);
  const diet = list.includes('et') ? 'et' : list.includes(undefined) ? undefined : DIET_ORDER.find((d) => list.includes(d));
  const pork = used.some((f) => f?.pork) ? true : used.some((f) => !f || (!f.diet && !f.vegetarian && f.pork === undefined)) ? undefined : false;
  return { ...(diet ? { diet } : {}), ...(pork !== undefined ? { pork } : {}) };
}

export function recipeToFood(id: string, name: string, recipe: RecipeData, foods: Map<string, Food>): Omit<Food, 'source' | 'createdAt' | 'updatedAt'> {
  const total = recipeTotalGrams(recipe);
  const k = 100 / total;
  const n = sumNutrients(recipe.items.map(itemNutrients));
  const used = recipe.items.map((i) => foods.get(i.foodId));

  const rawGrams = recipe.items.reduce((s, i) => s + i.grams, 0);
  const micros: Micros = {};
  for (const key of MICRO_KEYS) {
    let sum = 0;
    let unknown = 0;
    for (const i of recipe.items) {
      const v = (i.micros ?? MICROS_BY_FOOD.get(i.foodId))?.[key];
      if (v === undefined) unknown += i.grams;
      else sum += (v * i.grams) / 100;
    }
    // Değeri bilinmeyen malzeme ağırlığın %5'ini geçerse o besin bilinmiyor kalır
    if (unknown <= rawGrams * 0.05) micros[key] = Math.round(sum * k * 100) / 100;
  }

  const allergens = [...new Set(used.flatMap((f) => f?.allergens ?? []))] as AllergenId[];
  return {
    id,
    name,
    category: 'ana_yemek',
    per100: { kcal: r1(n.kcal * k), protein: r1(n.protein * k), carb: r1(n.carb * k), fat: r1(n.fat * k) },
    measures: [{ label: t('porsiyon'), grams: Math.max(1, Math.round(total / recipe.servings)) }],
    vegetarian: used.every((f) => f?.vegetarian === true),
    ...mixDiet(used),
    allergens,
    ...(used.every(allergensKnown) ? {} : { allergensPartial: true }),
    ...(Object.keys(micros).length ? { micros } : {}),
    recipe,
  };
}

/**
 * Buharlaşma ve su çekme sınırı: pişmiş ağırlık malzemelerin yarısından az, dört katından çok olamaz. Yağlı tarifte ağırlık bundan önce de
 * olanaksızlaşır: 100 g yemekte 900 kcal'den ya da 100 g besinden çoğu bulunamaz.
 */
export function yieldLooksWrong(items: MealItem[], yieldGrams: number): boolean {
  const raw = items.reduce((s, i) => s + i.grams, 0);
  const n = sumNutrients(items.map(itemNutrients));
  return yieldGrams < raw * 0.4 || yieldGrams > raw * 4 || n.kcal > yieldGrams * 9 || n.protein + n.carb + n.fat > yieldGrams * 1.005;
}

export interface RankInput {
  /** names: malzemelerin iki dildeki adları (evdeki malzemelerle eşleşme için) */
  entries: { food: Food; names: string[] }[];
  pantry: string[];
  /** Bugün kalan enerji; hedef yoksa undefined */
  remaining?: number;
  /** Eşit puanlı tarifler her gün başka sırada gelsin diye (ör. günün tarihi) */
  seed?: string;
}

export interface RankedRecipe {
  food: Food;
  pantryMatches: string[];
}

const MAIN = new Set(['ana_yemek', 'corba', 'et_balik']);
const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/** Evdeki malzemeye, sonra bir porsiyonun bugün kalan enerjiye uymasına göre sıralar. Alerjen süzmesi ayrıdır (`foodFit`). */
export function rankRecipes({ entries, pantry, remaining, seed }: RankInput): RankedRecipe[] {
  const words = pantry.map((raw) => ({ raw, n: normalizeTr(raw) })).filter((p) => p.n.length >= 2);
  return entries
    .map(({ food, names }) => {
      const hay = [food.name, ...names].flatMap((n) => normalizeTr(n).split(' '));
      const pantryMatches = words.filter((w) => hay.some((h) => h.startsWith(w.n))).map((w) => w.raw);
      const kcal = (food.per100.kcal * servingGrams(food, RECIPE_BY_FOOD.get(food.id))) / 100;
      const over = remaining !== undefined && remaining > 0 ? Math.max(0, kcal - remaining) / remaining : 0;
      return { food, pantryMatches, score: pantryMatches.length + (MAIN.has(food.category) ? 0.5 : 0) - Math.min(2, over) };
    })
    .sort((a, b) => b.score - a.score || (seed ? hash(seed + a.food.id) - hash(seed + b.food.id) : 0) || a.food.name.localeCompare(b.food.name, 'tr'))
    .map(({ food, pantryMatches }) => ({ food, pantryMatches }));
}
