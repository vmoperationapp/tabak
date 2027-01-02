import type { MealItem } from '../lib/types';
import { CATALOG_BY_ID } from './catalog';
import { INGREDIENT_FOOD_BY_ID } from './ingredientFoods';
import { USDA_BY_ID } from './usda';

/** Kayıtlı kalemin adı: gömülü yemeklerde seçili dilde, kullanıcının yemeklerinde yazıldığı gibi. */
export const itemName = (i: Pick<MealItem, 'foodId' | 'name'>): string => (CATALOG_BY_ID.get(i.foodId) ?? USDA_BY_ID.get(i.foodId) ?? INGREDIENT_FOOD_BY_ID.get(i.foodId))?.name ?? i.name;
