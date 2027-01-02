import type { Food, Meal, MealItem, Nutrients, PortionGuess } from './types';
import { fmt0, fmt1, fmt2 } from './format';
import { newId } from './ids';
import { lang, t } from './i18n';
import { normalizeTr } from './search';
import { MEASURES_EN } from '../locales/foods-en';

export const GRAM_MEASURE = { label: 'gram', grams: 1 } as const;

/** Tek kalemin ve tek öğünün sınırı; yedek dosyası da bunları kabul eder (src/lib/backup.ts) */
export const MAX_GRAMS = 10_000;
export const MAX_MEAL_ITEMS = 100;

export const ZERO: Nutrients = { kcal: 0, protein: 0, carb: 0, fat: 0 };

export function scaleNutrients(per100: Nutrients, grams: number): Nutrients {
  const k = grams / 100;
  return {
    kcal: per100.kcal * k,
    protein: per100.protein * k,
    carb: per100.carb * k,
    fat: per100.fat * k,
  };
}

export function addNutrients(a: Nutrients, b: Nutrients): Nutrients {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carb: a.carb + b.carb, fat: a.fat + b.fat };
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  return list.reduce(addNutrients, ZERO);
}

/** Bir ölçü ve miktardan toplam gramı hesaplar (ör. 1,5 kase × 250 g = 375 g). */
export function gramsFor(measureGrams: number, quantity: number): number {
  return Math.round(measureGrams * quantity * 10) / 10;
}

export function makeItem(food: Food, measureIndex: number | 'gram', quantity: number): MealItem {
  const measure = measureIndex === 'gram' ? GRAM_MEASURE : food.measures[measureIndex] ?? GRAM_MEASURE;
  return {
    uid: newId(),
    foodId: food.id,
    name: food.name,
    per100: { ...food.per100 },
    measureLabel: measure.label,
    measureGrams: measure.grams,
    quantity,
    grams: gramsFor(measure.grams, quantity),
    ...(food.micros ? { micros: food.micros } : {}),
  };
}

/** Yazılan miktar kaydedilebilir mi? Değilse kullanıcıya gösterilecek cümle. */
export function portionError(quantity: number, measureGrams: number): string | undefined {
  if (!(quantity > 0) || gramsFor(measureGrams, quantity) <= 0) return t('Sıfırdan büyük bir sayı yazın.');
  return gramsFor(measureGrams, quantity) > MAX_GRAMS ? t('En çok {0} g eklenebilir.', fmt0(MAX_GRAMS)) : undefined;
}

/** Kalemden, listede artık olmayan yemekler için geçici yemek tanımı üretir. Alerjeni ve beslenme biçimi bilinmez. */
export function foodFromItem(item: MealItem): Food {
  return {
    id: item.foodId,
    name: item.name,
    category: 'ana_yemek',
    per100: item.per100,
    measures: item.measureLabel === 'gram' ? [] : [{ label: item.measureLabel, grams: item.measureGrams }],
    vegetarian: false,
    source: 'ozel',
  };
}

/** Adı elle yazılan yemek: besin değerleri aynı kalır. Başka bir ad başka bir yemektir, alerjen ve beslenme bilgisi taşınmaz. */
export function renamedFood(base: Food, name: string, id: string): Omit<Food, 'source'> {
  const { category, per100, measures, micros } = base;
  const kept = { id, name, category, per100, measures, ...(micros ? { micros } : {}) };
  if (normalizeTr(name) !== normalizeTr(base.name)) return { ...kept, vegetarian: false };
  const { allergens, allergensPartial, vegetarian, diet, pork, note } = base;
  return { ...kept, vegetarian, allergens, allergensPartial, diet, pork, note };
}

/** Kullanıcının girdiği porsiyon: artık tahmin değildir */
export function withMeasure(item: MealItem, label: string, measureGrams: number, quantity: number): MealItem {
  const { guess: _, ...rest } = item;
  return { ...rest, measureLabel: label, measureGrams, quantity, grams: gramsFor(measureGrams, quantity) };
}

/**
 * Miktarı bilinmeyen kalem: gösterilen değer tipik porsiyonun `factor` katıdır, gerçek miktarın `lo`–`hi` katı arasında
 * olması beklenir. `typical` aralığı tartılmış 171 yiyecekte ölçüldü (NutriMass): gerçek/tipik enerji oranı tabakların yarısında
 * 0,46–1,33 arasında; öteki yarısı bu aralığın dışında kalır (docs/porsiyon.md). Ötekiler düğmelerin sınırlarıdır.
 */
export const PORTION_GUESS: Record<PortionGuess, { factor: number; lo: number; hi: number }> = {
  typical: { factor: 1, lo: 0.5, hi: 1.35 },
  small: { factor: 0.5, lo: 0.25, hi: 0.75 },
  medium: { factor: 1, lo: 0.75, hi: 1.25 },
  large: { factor: 1.5, lo: 1.25, hi: 2 },
};

export const asGuess = (item: MealItem, guess: PortionGuess = 'typical'): MealItem => ({ ...item, guess });

type Portion = Pick<MealItem, 'measureLabel' | 'measureGrams' | 'quantity'>;

/** Tahminle başlayan kalemin tipik porsiyonu */
export function guessBase({ measureLabel, measureGrams, quantity, guess = 'typical' }: MealItem): Portion {
  return { measureLabel, measureGrams, quantity: Math.round((quantity / PORTION_GUESS[guess].factor) * 1000) / 1000 };
}

/**
 * "Az, orta, bol": tipik porsiyonu yarıya indirir ya da bir buçuk katına çıkarır. Miktarla elle oynandıysa tipik porsiyon
 * `base` ile verilir; yoksa her "Bol" bir öncekini büyütür.
 */
export function resizeGuess(item: MealItem, guess: PortionGuess, base: Portion = guessBase(item)): MealItem {
  const quantity = Math.round(base.quantity * PORTION_GUESS[guess].factor * 1000) / 1000;
  return { ...item, ...base, guess, quantity, grams: gramsFor(base.measureGrams, quantity) };
}

/** Miktarı tahmin olan kalem varsa olası enerji aralığı (10 kcal'ye yuvarlı); yoksa ya da iki uç aynıysa `null` */
export function kcalRange(items: MealItem[]): [number, number] | null {
  if (!items.some((i) => i.guess)) return null;
  let lo = 0;
  let hi = 0;
  for (const i of items) {
    const kcal = itemNutrients(i).kcal;
    const g = i.guess && PORTION_GUESS[i.guess];
    lo += g ? (kcal * g.lo) / g.factor : kcal;
    hi += g ? (kcal * g.hi) / g.factor : kcal;
  }
  const range: [number, number] = [Math.round(lo / 10) * 10, Math.round(hi / 10) * 10];
  return range[0] === range[1] ? null : range;
}

export const itemNutrients = (item: MealItem): Nutrients => scaleNutrients(item.per100, item.grams);

export const mealNutrients = (meal: Pick<Meal, 'items'>): Nutrients => sumNutrients(meal.items.map(itemNutrients));

export const dayNutrients = (meals: Pick<Meal, 'items'>[]): Nutrients => sumNutrients(meals.map(mealNutrients));

/** Bazı ölçülerin adı gram taşır ("paket (57 g)"). Gram hep yanına ayrıca yazıldığı için addan çıkarılır. */
export const measureName = (label: string): string => label.replace(/ \([\d.,]+ g\)$/, '');

/** "1 porsiyon (6 adet)" gibi ölçülerde ikinci parantez açılmaz */
const withGrams = (text: string, grams: string): string => (text.endsWith(')') ? `${text.slice(0, -1)}, ${grams} g)` : `${text} (${grams} g)`);

/** Listede bir ölçü: "1 kase (250 g)" */
export const oneMeasure = (m: { label: string; grams: number }): string => withGrams(`1 ${measureName(m.label)}`, fmt0(m.grams));

/** "1,5 kase (375 g)" veya "120 g" gibi okunur porsiyon metni */
export function describePortion(item: Pick<MealItem, 'measureLabel' | 'measureGrams' | 'quantity' | 'grams'>): string {
  if (item.measureLabel === 'gram') return `${fmt1(item.grams)} g`;
  // İngilizcede çoğul eki gerekmesin diye "2 × slice"
  const label = measureName(lang === 'en' ? `× ${MEASURES_EN[item.measureLabel] ?? item.measureLabel}` : item.measureLabel);
  const quantity = lang !== 'en' && item.quantity === 0.5 ? 'yarım' : fmt2(item.quantity);
  return withGrams(`${quantity} ${label}`, fmt1(item.grams));
}

/** Gramla ayarlanan ölçüler; ötekiler (adet, dilim, kaşık, bardak) yarım yarım sayılır */
const BY_GRAM = /^(gram|porsiyon|kase|tabak)$/;

/** Kalemin yanındaki eksi ve artı: miktarı bir adım değiştirir. Kullanıcı elle ayarladığı için sonuç artık tahmin sayılmaz. */
export function nudge(item: MealItem, dir: 1 | -1): MealItem {
  if (!BY_GRAM.test(item.measureLabel)) {
    const quantity = Math.max(0.5, (Math.round(item.quantity * 2) + dir) / 2);
    return dir > 0 && portionError(quantity, item.measureGrams) ? item : withMeasure(item, item.measureLabel, item.measureGrams, quantity);
  }
  const step = item.grams + dir < 50 ? 5 : item.grams + dir < 150 ? 10 : 25;
  return withMeasure(item, 'gram', 1, Math.min(MAX_GRAMS, Math.max(5, (Math.round(item.grams / step) + dir) * step)));
}

/** Yanlış yemeği doğrusuyla değiştirir. Miktar tahminse yeni yemeğin tipik porsiyonu, kullanıcı girdiyse aynı gram kalır. */
export function replaceFood(item: MealItem, food: Food, typical: { measure: number | 'gram'; quantity: number }): MealItem {
  if (!item.guess) return { ...makeItem(food, 'gram', item.grams), uid: item.uid };
  return { ...resizeGuess(asGuess(makeItem(food, typical.measure, typical.quantity)), item.guess), uid: item.uid };
}


/** Recent gram entries, newest first. Ignore inferred portions and repeated items in one meal. */
export function personalGrams(meals: { items: MealItem[] }[]) {
  const history = new Map<string,number[]>();
  for (const meal of meals) {
    const seen = new Set<string>();
    for (const item of meal.items) {
      if (item.guess || item.measureLabel !== 'gram' || portionError(item.grams, 1) || seen.has(item.foodId)) continue;
      seen.add(item.foodId);
      const recent = history.get(item.foodId) ?? [];
      if (recent.length < 5) recent.push(item.grams);
      history.set(item.foodId, recent);
    }
  }
  const result = new Map<string,number>();
  for (const [food, entries] of history) {
    if (entries.length < 3) continue;
    const sorted = [...entries].sort((a,b)=>a-b);
    const k = Math.floor(sorted.length/2);
    const median = (sorted[k] + sorted[sorted.length-1-k])/2;
    // At least three similar observations are needed before offering a shortcut.
    if (entries.filter(g=>Math.abs(g-median)<=median*.2).length >= 3)
      result.set(food, Math.round(median*10)/10);
  }
  return result;
}
