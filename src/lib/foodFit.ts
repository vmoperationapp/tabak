import { ALLERGEN_LABELS } from '../data/catalog';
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

const MEAT = t('Et veya et suyu içerir ya da içerebilir');
const PORK = t('Domuz eti içerir ya da içerebilir');
const FISH = t('Balık veya deniz ürünü içerir');
const DAIRY = t('Süt, yumurta veya bal içerir ya da içerebilir');

function dietProblem(food: Food, choice: DietChoice): string | undefined {
  const d = foodDiet(food);
  if (!d) return choice === 'balik' ? t('Et içerip içermediği yazılmamış') : choice === 'vegan' ? t('Vegan olduğu işaretlenmemiş') : t('Vejetaryen olduğu işaretlenmemiş');
  if (ALLOWED[choice].includes(d)) return undefined;
  if (d === 'et') return MEAT;
  if (d === 'deniz') return FISH;
  return food.diet ? DAIRY : t('Vegan olduğu işaretlenmemiş');
}

/** Bilinen çelişkiler, en kısıtlayıcıdan başlayarak: alerjenlerin yanına yazılan kısa adı ve aynı şeyi zaten söyleyen alerjenler. Domuz eti, eti de anlatır. */
const KNOWN: [text: string, short: string, said: AllergenId[]][] = [
  [PORK, t('Domuz eti'), []],
  [MEAT, t('Et veya et suyu'), []],
  [FISH, t('Balık veya deniz ürünü'), ['balik']],
  [DAIRY, t('Hayvansal ürün'), ['sut', 'yumurta']],
];

const NO_ALLERGENS = t('Alerjen bilgisi yok');
const OTHER_ALLERGENS = t('Öteki alerjenler bilinmiyor');
const PORK_UNKNOWN = t('Domuz eti içerip içermediği yazılmamış');

/** Birkaç yemeğin eksik bilgileri, her biri bir kez */
function gaps(all: FoodFit[]): string[] {
  const list = [OTHER_ALLERGENS, NO_ALLERGENS, PORK_UNKNOWN].filter((x) => all.some((f) => f.unknown?.includes(x)));
  return list.includes(OTHER_ALLERGENS) ? list.filter((x) => x !== NO_ALLERGENS) : list;
}

export function foodFit(food: Food, profile: Prefs | null | undefined): FoodFit {
  if (!profile) return { conflicts: [] };
  const conflicts = (food.allergens ?? []).filter((a) => profile.allergens.includes(a));
  const choice = dietOf(profile);
  const diet = profile.noPork && food.pork ? PORK : choice && dietProblem(food, choice);
  const unknown = [
    profile.allergens.length > conflicts.length && !allergensKnown(food) && (conflicts.length ? OTHER_ALLERGENS : NO_ALLERGENS),
    (!diet || diet === MEAT) && profile.noPork && food.pork === undefined && (!foodDiet(food) || foodDiet(food) === 'et') && PORK_UNKNOWN,
  ].filter(Boolean).join('. ');
  return { conflicts, ...(diet ? { diet } : {}), ...(unknown ? { unknown } : {}) };
}

/**
 * Uyarı metni yalnız burada kurulur; bir yemek ya da öğünün bütün yemekleri için. Bilinen her çelişki yazılır (alerjen, domuz, beslenme biçimi),
 * hiçbiri ötekini gizlemez; aynı şey iki kez söylenmez.
 */
export function warnings(all: FoodFit[]): { known?: string; unmarked?: string; gaps: string[] } {
  const conflicts = [...new Set(all.flatMap((f) => f.conflicts))];
  const worst = KNOWN.find(([text]) => all.some((f) => f.diet === text));
  const short = worst && !worst[2].some((a) => conflicts.includes(a)) ? [worst[1]] : [];
  return {
    known: conflicts.length ? t('İçerir ya da içerebilir: {0}', [...conflicts.map((a) => ALLERGEN_LABELS[a]), ...short].join(', ')) : worst?.[0],
    unmarked: all.find((f) => f.diet && !KNOWN.some(([text]) => text === f.diet))?.diet,
    gaps: gaps(all),
  };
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
