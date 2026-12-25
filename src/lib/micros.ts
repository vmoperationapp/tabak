import { MICROS_BY_FOOD } from '../data/micros';
import { t } from './i18n';
import { blockReasons } from './nutrition';
import { itemNutrients } from './portions';
import { MICRO_KEYS, type MealItem, type MicroKey, type Micros, type Profile } from './types';

/**
 * Lif, vitamin ve mineral takibi. Verisi olmayan yemek 0 sayılmaz: her besin için, alınan enerjinin
 * yüzde kaçında değerin bilindiği (coverage) ayrıca hesaplanır ve ekranda gösterilir.
 */
export const MICRO_INFO: Record<MicroKey, { label: string; unit: 'g' | 'mg' | 'µg'; digits: 0 | 1 }> = {
  fiber: { label: t('Lif'), unit: 'g', digits: 0 },
  satFat: { label: t('Doymuş yağ'), unit: 'g', digits: 0 },
  sodium: { label: t('Sodyum'), unit: 'mg', digits: 0 },
  potassium: { label: t('Potasyum'), unit: 'mg', digits: 0 },
  calcium: { label: t('Kalsiyum'), unit: 'mg', digits: 0 },
  iron: { label: t('Demir'), unit: 'mg', digits: 1 },
  magnesium: { label: t('Magnezyum'), unit: 'mg', digits: 0 },
  zinc: { label: t('Çinko'), unit: 'mg', digits: 1 },
  vitA: { label: t('A vitamini'), unit: 'µg', digits: 0 },
  vitC: { label: t('C vitamini'), unit: 'mg', digits: 0 },
  vitD: { label: t('D vitamini'), unit: 'µg', digits: 1 },
  vitE: { label: t('E vitamini'), unit: 'mg', digits: 1 },
  b12: { label: t('B12 vitamini'), unit: 'µg', digits: 1 },
  folate: { label: t('Folat'), unit: 'µg', digits: 0 },
};

export interface MicroAmount {
  amount: number;
  /** Değerin bilindiği yemeklerin enerji payı, 0–1 */
  coverage: number;
}

export const itemMicros = (item: Pick<MealItem, 'foodId' | 'micros'>): Micros | undefined => item.micros ?? MICROS_BY_FOOD.get(item.foodId);

export function sumMicros(items: MealItem[]): Record<MicroKey, MicroAmount> {
  const out = Object.fromEntries(MICRO_KEYS.map((k) => [k, { amount: 0, coverage: 0 }])) as Record<MicroKey, MicroAmount>;
  let energy = 0;
  for (const item of items) {
    const kcal = itemNutrients(item).kcal;
    energy += kcal;
    const m = itemMicros(item);
    if (!m) continue;
    for (const k of MICRO_KEYS) {
      const v = m[k];
      if (v === undefined) continue;
      out[k].amount += (v * item.grams) / 100;
      out[k].coverage += kcal;
    }
  }
  for (const k of MICRO_KEYS) out[k].coverage = energy > 0 ? out[k].coverage / energy : 0;
  return out;
}

/**
 * EFSA yetişkin referans değerleri (Dietary Reference Values, özet rapor 2017; sodyum 2019).
 * Çinko için günde 600 mg fitat alan beslenme satırı kullanıldı. Doymuş yağ için EFSA sayı vermez
 * ("olabildiğince düşük"). Hamilelik, 18 yaş altı ve özel tıbbi beslenmede değer gösterilmez.
 */
export function microReference(key: MicroKey, profile: Pick<Profile, 'age' | 'sex' | 'eligibility'> | null | undefined): number | undefined {
  if (!profile || blockReasons(profile).length > 0) return undefined;
  const { sex, age } = profile;
  // Cinsiyet belirtilmemişse iki değerin yükseği
  const by = (male: number, female: number) => (sex === 'male' ? male : sex === 'female' ? female : Math.max(male, female));
  switch (key) {
    case 'fiber': return 25;
    case 'sodium': return 2000;
    case 'potassium': return 3500;
    case 'calcium': return age < 25 ? 1000 : 950;
    case 'iron': return by(11, age < 50 ? 16 : 11);
    case 'magnesium': return by(350, 300);
    case 'zinc': return by(11.7, 9.3);
    case 'vitA': return by(750, 650);
    case 'vitC': return by(110, 95);
    case 'vitD': return 15;
    case 'vitE': return by(13, 11);
    case 'b12': return 4;
    case 'folate': return 330;
    case 'satFat': return undefined;
  }
}
