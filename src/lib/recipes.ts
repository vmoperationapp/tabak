import { CATALOG } from '../data/catalog';
import { INGREDIENT_FOOD_BY_ID, INGREDIENT_FOODS } from '../data/ingredientFoods';
import { MICROS_BY_FOOD } from '../data/micros';
import { RECIPE_BY_FOOD, type Recipe } from '../data/recipes';
import { USDA_FOODS } from '../data/usda';
import { t } from './i18n';
import { sumNutrients, itemNutrients } from './portions';
import { normalizeTr, queryWords, searchFoods } from './search';
import { MICRO_KEYS, type Food, type FoodDiet, type MealItem, type Micros, type RecipeData } from './types';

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

/** Tarifin içindekilerden hesaplanan alerjen ve beslenme bilgisi */
type RecipeFit = Pick<Food, 'vegetarian' | 'diet' | 'pork' | 'allergens' | 'allergensPartial'>;

/**
 * Tarifin yemekleri, iç içe tarifler açılmış. Cihazda artık bulunmayan malzemenin yerine, onu içeren tarifin bilinen bilgisi geçer ve
 * alerjen listesi eksik sayılır: silinen yemeğin alerjeni tariften düşmesin.
 */
function leaves(recipe: RecipeData, foods: Map<string, Food>, prev: Food | undefined, seen: Set<string>): (Food | undefined)[] {
  return recipe.items.flatMap(({ foodId }) => {
    const f = foods.get(foodId);
    if (!f) return [prev?.recipe?.items.some((i) => i.foodId === foodId) ? { ...prev, allergensPartial: true } : undefined];
    if (!f.recipe) return [f];
    // Birbirini içeren tarifler
    if (seen.has(foodId)) return [];
    return leaves(f.recipe, foods, f, seen.add(foodId));
  });
}

/** prev: tarifin kayıtlı hâli */
function recipeFit(recipe: RecipeData, foods: Map<string, Food>, prev?: Food): RecipeFit {
  const used = leaves(recipe, foods, prev, new Set());
  return {
    vegetarian: used.every((f) => f?.vegetarian === true),
    ...mixDiet(used),
    allergens: [...new Set(used.flatMap((f) => f?.allergens ?? []))],
    ...(used.every(allergensKnown) ? {} : { allergensPartial: true }),
  };
}

/** Yemeğin bu bilgiler dışında kalanı */
export function withoutFit({ vegetarian: _v, diet: _d, pork: _p, allergens: _a, allergensPartial: _l, ...rest }: Food): Omit<Food, keyof RecipeFit> {
  return rest;
}

/** Alerjen ya da beslenme bilgisi malzemeleriyle artık tutmayan tarifler, düzeltilmiş hâliyle. own: cihazdaki bütün yemekler */
export function staleRecipes(own: Food[]): Food[] {
  const recipes = own.filter((f) => f.recipe);
  if (!recipes.length) return [];
  const foods = new Map([...INGREDIENT_FOODS, ...USDA_FOODS, ...CATALOG, ...own].map((f) => [f.id, f]));
  const key = (f: RecipeFit) => JSON.stringify([f.vegetarian, f.diet, f.pork, !!f.allergensPartial, [...(f.allergens ?? [])].sort()]);
  return recipes.flatMap((f) => {
    const fit = recipeFit(f.recipe!, foods, f);
    return key(fit) === key(f) ? [] : [{ ...withoutFit(f), ...fit }];
  });
}

const DIET_ORDER: FoodDiet[] = ['et', 'deniz', 'vejetaryen', 'vegan'];
/** Karışımın beslenme biçimi en kısıtlayıcı malzemeninkidir; et olduğu biliniyorsa bilinmeyenler sonucu değiştirmez. */
function mixDiet(used: (Food | undefined)[]): Pick<Food, 'diet' | 'pork'> {
  const list = used.map((f) => f?.diet);
  const diet = list.includes('et') ? 'et' : list.includes(undefined) ? undefined : DIET_ORDER.find((d) => list.includes(d));
  const pork = used.some((f) => f?.pork) ? true : used.some((f) => !f || (f.pork === undefined && (f.diet === 'et' || (!f.diet && !f.vegetarian)))) ? undefined : false;
  return { ...(diet ? { diet } : {}), ...(pork !== undefined ? { pork } : {}) };
}

/** prev: düzenlenen tarifin kayıtlı hâli; silinmiş malzemesinin alerjenleri oradan kalır */
export function recipeToFood(id: string, name: string, recipe: RecipeData, foods: Map<string, Food>, prev?: Food): Omit<Food, 'source' | 'createdAt' | 'updatedAt'> {
  const total = recipeTotalGrams(recipe);
  const k = 100 / total;
  const n = sumNutrients(recipe.items.map(itemNutrients));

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

  return {
    id,
    name,
    category: 'ana_yemek',
    per100: { kcal: r1(n.kcal * k), protein: r1(n.protein * k), carb: r1(n.carb * k), fat: r1(n.fat * k) },
    measures: [{ label: t('porsiyon'), grams: Math.max(1, Math.round(total / recipe.servings)) }],
    ...recipeFit(recipe, foods, prev),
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

/** Tarif düzenleyicinin listesi: önce çiğ malzemeler (öğün listesine açık olanlar iki kez yazılmaz); tarifin kendisi malzeme olamaz */
export const recipePool = (foods: Food[], own: string | undefined): Food[] => [...INGREDIENT_FOODS, ...foods.filter((f) => f.id !== own && !INGREDIENT_FOOD_BY_ID.has(f.id))];

/**
 * Tarif düzenleyicinin araması: aranan ad bir çiğ malzemeninse hazır yemekten önce gelir ("soğan" → Kuru soğan; Soğan halkası değil).
 * Katalogda da aynı değerle duran malzeme (Domates) iki kez yazılmaz.
 */
export function searchForRecipe(query: string, foods: Food[], limit = 12): Food[] {
  const words = queryWords(query);
  const found = searchFoods(query, foods, foods.length);
  const raw = new Map(found.filter((f) => INGREDIENT_FOOD_BY_ID.has(f.id)).map((f) => [f.id, f]));
  const same = (f: Food) => {
    const x = f.source === 'katalog' ? raw.get(`malz-${f.id}`) : undefined;
    return x && Math.abs(x.per100.kcal - f.per100.kcal) <= 1 ? x : f;
  };
  // Ek ad ancak tek sözcükse ya da aynen yazılmışsa sayılır: "ekmek" yazana galeta unu ("ekmek kırıntısı") önerilmesin
  const named = (f: Food) =>
    raw.has(f.id) &&
    [f.name, ...(f.aliases ?? [])].map((a) => normalizeTr(a).split(' ')).some((a, i) => (!i || a.length === 1 || a.join() === words.join()) && words.every((w) => a.some((p) => p.startsWith(w))));
  const list = [...new Set(found.map(same))];
  return [...list.filter(named), ...list.filter((f) => !named(f))].slice(0, limit);
}
