import { lang, t } from '../lib/i18n';
import type { AllergenId, Food } from '../lib/types';
import { INGREDIENTS, type Aisle } from './ingredients';
import { INGREDIENT_NUTRITION } from './micros';

export const AISLE_LABELS: Record<Aisle, string> = {
  sebze_meyve: t('Sebze ve meyve'),
  et_balik: t('Et ve balık'),
  sut_yumurta: t('Süt ve yumurta'),
  bakliyat_tahil: t('Bakliyat ve tahıl'),
  firin: t('Fırın'),
  yag_baharat: t('Yağ ve baharat'),
  diger: t('Diğer'),
};
export const AISLE_ORDER = Object.keys(AISLE_LABELS) as Aisle[];

const ALLERGENS: Partial<Record<string, AllergenId[]>> = {
  un: ['gluten'],
  bulgur: ['gluten'],
  sehriye: ['gluten'],
  galeta: ['gluten'],
  yumurta: ['yumurta'],
  'yumurta-sarisi': ['yumurta'],
  yogurt: ['sut'],
  sut: ['sut'],
  tereyagi: ['sut'],
  tahin: ['susam'],
  'cam-fistigi': ['sert_kabuklu'],
  levrek: ['balik'],
};

/** Çiğ malzemeler, yemek biçiminde. Yalnız tarif düzenleyicide aranır; öğün aramasını kalabalıklaştırmaz. */
export const INGREDIENT_FOODS: Food[] = INGREDIENTS.flatMap((x) => {
  const n = INGREDIENT_NUTRITION.get(x.id);
  if (!n) return [];
  return [
    {
      id: `malz-${x.id}`,
      name: lang === 'en' ? x.nameEn : x.name,
      aliases: [lang === 'en' ? x.name : x.nameEn],
      category: 'ana_yemek' as const,
      per100: n.per100,
      micros: n.micros,
      measures: [
        ...(x.piece ? [{ label: t('adet'), grams: x.piece }] : []),
        ...(x.id === 'tuz' ? [{ label: t('çay kaşığı'), grams: 6 }] : []),
        ...(['zeytinyagi', 'aycicek-yagi', 'tereyagi'].includes(x.id) ? [{ label: t('yemek kaşığı'), grams: 14 }] : []),
        ...(['un', 'nisasta'].includes(x.id) ? [{ label: t('yemek kaşığı'), grams: 10 }] : []),
        ...(x.id === 'salca' ? [{ label: t('yemek kaşığı'), grams: 20 }] : []),
        ...(['pirinc', 'bulgur', 'kirmizi-mercimek', 'nohut', 'kuru-fasulye'].includes(x.id) ? [{ label: t('su bardağı'), grams: 180 }] : []),
      ],
      allergens: ALLERGENS[x.id] ?? [],
      vegetarian: x.aisle !== 'et_balik',
      diet: x.id === 'levrek' ? ('deniz' as const) : x.aisle === 'et_balik' ? ('et' as const) : x.aisle === 'sut_yumurta' ? ('vejetaryen' as const) : ('vegan' as const),
      pork: false,
      source: 'usda' as const,
    },
  ];
});

export const INGREDIENT_FOOD_BY_ID = new Map(INGREDIENT_FOODS.map((f) => [f.id, f]));
