import type { Food, Meal, MealItem, Nutrients, PortionGuess } from './types';
import { fmt1, fmt2 } from './format';
import { newId } from './ids';
import { lang } from './i18n';
import { MEASURES_EN } from '../locales/foods-en';

export const GRAM_MEASURE = { label: 'gram', grams: 1 } as const;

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

/** "Az, orta, bol": tipik porsiyonu yarıya indirir ya da bir buçuk katına çıkarır */
export function resizeGuess(item: MealItem, guess: PortionGuess): MealItem {
  const quantity = Math.round(((item.quantity * PORTION_GUESS[guess].factor) / PORTION_GUESS[item.guess ?? 'typical'].factor) * 1000) / 1000;
  return { ...item, guess, quantity, grams: gramsFor(item.measureGrams, quantity) };
}

/** Miktarı tahmin olan kalem varsa olası enerji aralığı (10 kcal'ye yuvarlı); yoksa `null` */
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
  return [Math.round(lo / 10) * 10, Math.round(hi / 10) * 10];
}

export const itemNutrients = (item: MealItem): Nutrients => scaleNutrients(item.per100, item.grams);

export const mealNutrients = (meal: Pick<Meal, 'items'>): Nutrients => sumNutrients(meal.items.map(itemNutrients));

export const dayNutrients = (meals: Pick<Meal, 'items'>[]): Nutrients => sumNutrients(meals.map(mealNutrients));

/** "1,5 kase (375 g)" veya "120 g" gibi okunur porsiyon metni */
export function describePortion(item: Pick<MealItem, 'measureLabel' | 'measureGrams' | 'quantity' | 'grams'>): string {
  if (item.measureLabel === 'gram') return `${fmt1(item.grams)} g`;
  // İngilizcede çoğul eki gerekmesin diye "2 × slice"
  const label = lang === 'en' ? `× ${MEASURES_EN[item.measureLabel] ?? item.measureLabel}` : item.measureLabel;
  const quantity = lang !== 'en' && item.quantity === 0.5 ? 'yarım' : fmt2(item.quantity);
  // "1 porsiyon (6 adet)" gibi ölçülerde ikinci parantez açılmaz
  return label.endsWith(')') ? `${quantity} ${label.slice(0, -1)}, ${fmt1(item.grams)} g)` : `${quantity} ${label} (${fmt1(item.grams)} g)`;
}

/** Ölçü seçeneğinin açıklaması: "kase = 250 g" */
export function describeMeasure(label: string, grams: number): string {
  return `1 ${label} = ${fmt1(grams)} g`;
}

/** Gramla ayarlanan ölçüler; ötekiler (adet, dilim, kaşık, bardak) yarım yarım sayılır */
const BY_GRAM = /^(gram|porsiyon|kase|tabak)$/;

/** Kalemin yanındaki eksi ve artı: miktarı bir adım değiştirir. Kullanıcı elle ayarladığı için sonuç artık tahmin sayılmaz. */
export function nudge(item: MealItem, dir: 1 | -1): MealItem {
  if (!BY_GRAM.test(item.measureLabel)) return withMeasure(item, item.measureLabel, item.measureGrams, Math.max(0.5, (Math.round(item.quantity * 2) + dir) / 2));
  const step = item.grams + dir < 50 ? 5 : item.grams + dir < 150 ? 10 : 25;
  return withMeasure(item, 'gram', 1, Math.max(5, (Math.round(item.grams / step) + dir) * step));
}

/** Yanlış yemeği doğrusuyla değiştirir. Miktar tahminse yeni yemeğin tipik porsiyonu, kullanıcı girdiyse aynı gram kalır. */
export function replaceFood(item: MealItem, food: Food, typical: { measure: number | 'gram'; quantity: number }): MealItem {
  if (!item.guess) return { ...makeItem(food, 'gram', item.grams), uid: item.uid };
  return { ...resizeGuess(asGuess(makeItem(food, typical.measure, typical.quantity)), item.guess), uid: item.uid };
}
