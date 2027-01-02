import { lang, t } from '../lib/i18n';
import type { AllergenId, Food, FoodCategory, Measure } from '../lib/types';
import { NOT_VEGAN } from './catalog';
import { INGREDIENTS, type Aisle, type Ingredient } from './ingredients';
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
  irmik: ['gluten'],
  krema: ['sut'],
  ceviz: ['sert_kabuklu'],
  findik: ['sert_kabuklu'],
};

/** Tariflerde geçen öteki adlar */
const ALIASES: Partial<Record<string, string[]>> = {
  sogan: ['soğan'],
  'taze-sogan': ['yeşil soğan', 'green onion', 'scallion'],
  biber: ['biber', 'sivri biber'],
  kiyma: ['kıyma', 'dana kıyma'],
  'tavuk-gogsu': ['tavuk'],
  'aycicek-yagi': ['sıvı yağ', 'sıvıyağ', 'yağ'],
  salca: ['salça'],
  seker: ['toz şeker'],
  un: ['buğday unu'],
  lahana: ['lahana'],
  'dana-kusbasi': ['kuşbaşı', 'dana eti', 'kuşbaşı et'],
  'kuzu-kusbasi': ['kuzu eti', 'kuzu kuşbaşı'],
  'tavuk-but': ['tavuk but'],
  ceviz: ['ceviz'],
  findik: ['fındık'],
  maya: ['maya', 'instant maya'],
  'toz-biber': ['toz biber'],
  galeta: ['ekmek kırıntısı'],
};

type Spoon = 'su' | 'cay' | 'yemek' | 'tatli' | 'cayk';
const SPOONS: Record<Spoon, { label: string; ml: number }> = {
  su: { label: t('su bardağı'), ml: 200 },
  cay: { label: t('çay bardağı'), ml: 100 },
  yemek: { label: t('yemek kaşığı'), ml: 15 },
  tatli: { label: t('tatlı kaşığı'), ml: 10 },
  cayk: { label: t('çay kaşığı'), ml: 5 },
};
/** Türk mutfağında yerleşik ağırlıklar (tepeleme kaşık, dolu bardak) hacim hesabının önüne geçer */
const GLASS_180 = { su: 180, cay: 90 };
const USUAL: Partial<Record<string, Partial<Record<Spoon, number>>>> = {
  pirinc: GLASS_180,
  bulgur: GLASS_180,
  'kirmizi-mercimek': GLASS_180,
  nohut: GLASS_180,
  'kuru-fasulye': GLASS_180,
  un: { yemek: 10 },
  nisasta: { yemek: 10 },
  salca: { yemek: 20 },
  zeytinyagi: { yemek: 14 },
  'aycicek-yagi': { yemek: 14 },
  tereyagi: { yemek: 14 },
  tuz: { cayk: 6 },
};
/** Miktarı söylenmeyen baharat bardakla değil kaşıkla varsayılır: ilk ölçü varsayılandır */
const SPICE_ORDER: Spoon[] = ['cayk', 'tatli', 'yemek'];
const SPOON_ORDER: Spoon[] = ['yemek', 'tatli', 'cay', 'su'];
const DRY_ORDER: Spoon[] = ['su', 'cay', 'yemek', 'tatli'];
const SPOONED = new Set(['seker', 'zeytinyagi', 'aycicek-yagi', 'tereyagi', 'salca', 'sirke', 'limon-suyu', 'bal', 'tahin', 'kakao', 'krema']);
const HERBS = new Set(['maydanoz', 'nane', 'dereotu']);
const US_CUP_ML = 236.6;

function measuresOf(x: Ingredient): Measure[] {
  const spice = x.aisle === 'yag_baharat' && !SPOONED.has(x.id);
  const order = spice ? SPICE_ORDER : SPOONED.has(x.id) ? SPOON_ORDER : DRY_ORDER;
  const gram = (s: Spoon) => {
    const g = USUAL[x.id]?.[s] ?? ((x.cup ?? 0) * SPOONS[s].ml) / US_CUP_ML;
    return g >= 10 ? Math.round(g) : Math.round(g * 10) / 10;
  };
  return [
    ...(x.piece ? [{ label: t('adet'), grams: x.piece }] : []),
    ...(x.id === 'sarimsak' ? [{ label: t('diş'), grams: 3 }] : []),
    ...(HERBS.has(x.id) ? [{ label: t('demet'), grams: 50 }] : []),
    ...(x.id === 'kabartma-tozu' || x.id === 'maya' ? [{ label: t('paket'), grams: 10 }] : []),
    ...(x.cup ? order.map((s) => ({ label: SPOONS[s].label, grams: gram(s) })) : []),
    ...(spice || HERBS.has(x.id) ? [{ label: t('tutam'), grams: 1 }] : []),
  ];
}

/** Çiğ malzemeler, yemek biçiminde. Hepsi yalnız tarif düzenleyicide aranır; öğün aramasını kalabalıklaştırmaz (`OPEN_INGREDIENTS`). */
export const INGREDIENT_FOODS: Food[] = INGREDIENTS.flatMap((x) => {
  const n = INGREDIENT_NUTRITION.get(x.id);
  if (!n) return [];
  return [
    {
      id: `malz-${x.id}`,
      name: lang === 'en' ? x.nameEn : x.name,
      aliases: [lang === 'en' ? x.name : x.nameEn, ...(ALIASES[x.id] ?? [])],
      category: 'ana_yemek' as const,
      per100: n.per100,
      micros: n.micros,
      measures: measuresOf(x),
      allergens: ALLERGENS[x.id] ?? [],
      vegetarian: x.aisle !== 'et_balik',
      diet: x.id === 'levrek' ? ('deniz' as const) : x.aisle === 'et_balik' ? ('et' as const) : x.aisle === 'sut_yumurta' || NOT_VEGAN.has(x.id) ? ('vejetaryen' as const) : ('vegan' as const),
      pork: false,
      source: 'usda' as const,
    },
  ];
});

export const INGREDIENT_FOOD_BY_ID = new Map(INGREDIENT_FOODS.map((f) => [f.id, f]));

/** Öğün listesinde de çıkanlar: katalogda hazır hâli olmayan, sofrada tek başına da yenenler. Kategorileri, tarif düzenleyicideki asıllarından ayırır (`isOpen`, `textParse.ts`). */
const OPEN: [id: string, category: FoodCategory][] = [
  ['sogan', 'sebze'], ['taze-sogan', 'sebze'], ['sarimsak', 'sebze'], ['biber', 'sebze'], ['maydanoz', 'sebze'], ['nane', 'sebze'], ['dereotu', 'sebze'], ['limon', 'meyve'],
  ['sirke', 'yag_sos'], ['krema', 'yag_sos'], ['kakao', 'tatli'], ['cam-fistigi', 'kuruyemis'],
];
export const OPEN_INGREDIENTS: Food[] = OPEN.flatMap(([id, category]) => {
  const f = INGREDIENT_FOOD_BY_ID.get(`malz-${id}`);
  // Öğünde yalnız "biber" diyen karabiber de, kırmızı biber de demiş olabilir
  return f ? [{ ...f, category, aliases: f.aliases?.filter((a) => a !== 'biber') }] : [];
});
