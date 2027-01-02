import { t } from './i18n';
import { allergensKnown } from './recipes';
import type { AllergenId, DietChoice, Food, FoodDiet, Profile } from './types';

export type Prefs = Pick<Profile, 'allergens' | 'vegetarian' | 'diet' | 'noPork'>;

export interface FoodFit {
  /** Yemekte bulunan, profilde bildirilmiş alerjenler */
  conflicts: AllergenId[];
  /** Beslenme biçimine uymuyorsa nedeni, kullanıcıya gösterilecek cümleyle */
  diet?: string;
  /** Alerjen ya da domuz eti bilgisi eksik; öteki uyarının yanında da yazılır, onun yerine geçmez */
  unknown?: string;
}

/** Eski kayıtlarda yalnız `vegetarian` vardır. */
export const dietOf = (p: Pick<Profile, 'vegetarian' | 'diet'>): DietChoice | undefined => p.diet ?? (p.vegetarian ? 'vejetaryen' : undefined);

const foodDiet = (f: Food): FoodDiet | undefined => f.diet ?? (f.vegetarian ? 'vejetaryen' : undefined);

const ALLOWED: Record<DietChoice, FoodDiet[]> = {
  balik: ['deniz', 'vejetaryen', 'vegan'],
  vejetaryen: ['vejetaryen', 'vegan'],
  vegan: ['vegan'],
};

function dietProblem(food: Food, choice: DietChoice): string | undefined {
  const d = foodDiet(food);
  if (!d) return choice === 'balik' ? t('Et içerip içermediği yazılmamış') : choice === 'vegan' ? t('Vegan olduğu işaretlenmemiş') : t('Vejetaryen olduğu işaretlenmemiş');
  if (ALLOWED[choice].includes(d)) return undefined;
  if (d === 'et') return t('Et veya et suyu içerir ya da içerebilir');
  if (d === 'deniz') return t('Balık veya deniz ürünü içerir');
  return food.diet ? t('Süt, yumurta veya bal içerir ya da içerebilir') : t('Vegan olduğu işaretlenmemiş');
}

export function foodFit(food: Food, profile: Prefs | null | undefined): FoodFit {
  if (!profile) return { conflicts: [] };
  const conflicts = (food.allergens ?? []).filter((a) => profile.allergens.includes(a));
  const choice = dietOf(profile);
  const diet = (choice && dietProblem(food, choice)) ?? (profile.noPork && food.pork ? t('Domuz eti içerir ya da içerebilir') : undefined);
  const unknown = [
    profile.allergens.length > conflicts.length && !allergensKnown(food) && (conflicts.length ? t('Öteki alerjenler bilinmiyor') : t('Alerjen bilgisi yok')),
    !diet && profile.noPork && food.pork === undefined && (!foodDiet(food) || foodDiet(food) === 'et') && t('Domuz eti içerip içermediği yazılmamış'),
  ].filter(Boolean).join('. ');
  return { conflicts, ...(diet ? { diet } : {}), ...(unknown ? { unknown } : {}) };
}

export const fits = (f: FoodFit): boolean => f.conflicts.length === 0 && !f.diet;

/** Profilde yemek süzmeye yarayan bir tercih var mı */
export const hasPrefs = (p: Prefs | null | undefined): boolean => !!p && (!!dietOf(p) || !!p.noPork || p.allergens.length > 0);

export const DIET_LABELS: Record<DietChoice, [name: string, detail: string]> = {
  balik: [t('Balık yerim, et ve tavuk yemem'), t('Et ve tavuk içeren öneriler gösterilmez')],
  vejetaryen: [t('Vejetaryen'), t('Et, tavuk ve balık içeren öneriler gösterilmez')],
  vegan: [t('Vegan'), t('Hayvansal ürün içeren öneriler gösterilmez')],
};
export const DIET_SHORT: Record<DietChoice, string> = { balik: t('et ve tavuk yok'), vejetaryen: t('vejetaryen'), vegan: t('vegan') };
