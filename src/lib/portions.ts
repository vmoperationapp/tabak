import type { Food, Meal, MealItem, Nutrients } from './types';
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

export function withQuantity(item: MealItem, quantity: number): MealItem {
  return { ...item, quantity, grams: gramsFor(item.measureGrams, quantity) };
}

export function withMeasure(item: MealItem, label: string, measureGrams: number, quantity: number): MealItem {
  return { ...item, measureLabel: label, measureGrams, quantity, grams: gramsFor(measureGrams, quantity) };
}

export const itemNutrients = (item: MealItem): Nutrients => scaleNutrients(item.per100, item.grams);

export const mealNutrients = (meal: Pick<Meal, 'items'>): Nutrients => sumNutrients(meal.items.map(itemNutrients));

export const dayNutrients = (meals: Pick<Meal, 'items'>[]): Nutrients => sumNutrients(meals.map(mealNutrients));

/** "1,5 kase (375 g)" veya "120 g" gibi okunur porsiyon metni */
export function describePortion(item: Pick<MealItem, 'measureLabel' | 'measureGrams' | 'quantity' | 'grams'>): string {
  if (item.measureLabel === 'gram') return `${fmt1(item.grams)} g`;
  // İngilizcede çoğul eki gerekmesin diye "2 × slice"
  const label = lang === 'en' ? `× ${MEASURES_EN[item.measureLabel] ?? item.measureLabel}` : item.measureLabel;
  return `${fmt2(item.quantity)} ${label} (${fmt1(item.grams)} g)`;
}

/** Ölçü seçeneğinin açıklaması: "kase = 250 g" */
export function describeMeasure(label: string, grams: number): string {
  return `1 ${label} = ${fmt1(grams)} g`;
}
