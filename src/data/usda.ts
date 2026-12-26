import { localizeFood } from '../lib/foodLang.ts';
import type { Food } from '../lib/types';
import data from './usda.json' with { type: 'json' };

/**
 * ABD'de yaygın yemekler (us-) ve dünya mutfağı (dy-): USDA FoodData Central (FNDDS), kamu malı.
 * Dosya scripts/build-usda.mjs ile üretilir; elle değiştirmeyin.
 */
export const USDA_RELEASE: string = data.release;

export const USDA_FOODS: Food[] = data.foods.map(({ fdcId: _fdcId, ...f }) => localizeFood({ pork: false, ...f, source: 'usda' } as Food));

export const USDA_BY_ID = new Map(USDA_FOODS.map((f) => [f.id, f]));
