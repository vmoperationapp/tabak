import { allergensKnown } from './recipes';
import type { AllergenId, Food, Profile } from './types';

export interface FoodFit {
  /** Yemekte bulunan, profilde bildirilmiş alerjenler */
  conflicts: AllergenId[];
  /** Vejetaryen profilde et/balık içeren (ya da içerdiği bilinmeyen) yemek */
  notVegetarian: boolean;
  /** Profilde alerjen var ama bu yemeğin alerjen bilgisi eksik */
  unknown: boolean;
}

export function foodFit(food: Food, profile: Pick<Profile, 'allergens' | 'vegetarian'> | null | undefined): FoodFit {
  if (!profile) return { conflicts: [], notVegetarian: false, unknown: false };
  const conflicts = (food.allergens ?? []).filter((a) => profile.allergens.includes(a));
  return {
    conflicts,
    notVegetarian: profile.vegetarian && !food.vegetarian,
    unknown: profile.allergens.length > 0 && conflicts.length === 0 && !allergensKnown(food),
  };
}

export const fits = (f: FoodFit): boolean => f.conflicts.length === 0 && !f.notVegetarian;
