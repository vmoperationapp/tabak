import { localizeFood } from '../lib/foodLang.ts';
import type { Food } from '../lib/types';
import data from './usda.json' with { type: 'json' };

/**
 * ABD'de yaygın yemekler (us-) ve dünya mutfağı (dy-): USDA FoodData Central (FNDDS), kamu malı.
 * Dosya scripts/build-usda.mjs ile üretilir; elle değiştirmeyin.
 */

export const USDA_FOODS: Food[] = data.foods.map(({ fdcId: _fdcId, ...f }) => localizeFood({ pork: false, ...f, source: 'usda' } as Food));

export const USDA_BY_ID = new Map(USDA_FOODS.map((f) => [f.id, f]));
/** USDA'nın tam listesindeki numarasıyla: o listeden önceden kaydedilmiş (`fdc-`) aynı yemek için */
export const USDA_BY_FDC = new Map(data.foods.map((f, i) => [f.fdcId, USDA_FOODS[i]]));
