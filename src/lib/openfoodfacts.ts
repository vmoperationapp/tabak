import type { AllergenId, FoodDiet, MicroKey, Micros, Nutrients } from './types';

/**
 * Open Food Facts barkod sorgusu. Tarayıcıdan doğrudan, anahtarsız yapılır.
 * Gizlilik: istekte yalnız barkod numarası vardır; profil, öğün veya fotoğraf gönderilmez.
 * Veri lisansı: Open Database License (ODbL); kaynak arayüzde gösterilir.
 */
const API = 'https://world.openfoodfacts.org/api/v2/product';
const FIELDS = 'code,product_name,product_name_tr,product_name_en,brands,serving_quantity,nutriments,allergens_tags,traces_tags,ingredients_analysis_tags,ingredients_tags';
const TIMEOUT_MS = 10_000;

export interface OffProduct {
  barcode: string;
  name: string;
  brand?: string;
  /** Bilinmeyen değerler undefined kalır; 0 varsayılmaz. */
  per100: { [K in keyof Nutrients]?: number };
  micros?: Micros;
  servingGrams?: number;
  /** "Eser miktarda" yazanlar da içindedir. Kaynakta alerjen bilgisi yoksa undefined: "yok" değil "bilinmiyor" */
  allergens?: AllergenId[];
  /** Tanınmayan bir alerjen yazılmış ya da yalnız eser miktarlar biliniyor: liste eksiktir */
  allergensPartial?: boolean;
  vegetarian: boolean;
  diet?: FoodDiet;
  pork?: boolean;
  /** Enerji ile makrolar birbirini tutmuyor (ör. kcal alanına kJ yazılmış) */
  suspect: boolean;
  /** Kullanıcının tamamlaması gereken alanlar */
  missing: (keyof Nutrients)[];
}

export type OffResult =
  | { status: 'found'; product: OffProduct }
  | { status: 'not-found' }
  | { status: 'offline' }
  | { status: 'error' };

/** EAN-8, UPC-A (12), EAN-13 ve GTIN-14 için uzunluk ve kontrol basamağı denetimi. */
export function isValidBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/**
 * Aynı ürünün 12 (UPC-A), 13 ve 14 haneli yazımlarını tek biçime (EAN-13) getirir; kamera UPC-A'yı
 * 13 hane okur, kullanıcı paketteki 12 haneyi yazabilir. EAN-8 aynen kalır.
 */
export function normalizeBarcode(code: string): string {
  if (code.length === 12) return `0${code}`;
  if (code.length === 14 && code.startsWith('0')) return code.slice(1);
  return code;
}

const ALLERGEN_TAGS: Record<string, AllergenId> = {
  'en:gluten': 'gluten',
  'en:milk': 'sut',
  'en:eggs': 'yumurta',
  'en:nuts': 'sert_kabuklu',
  'en:peanuts': 'yer_fistigi',
  'en:sesame-seeds': 'susam',
  'en:fish': 'balik',
  'en:soybeans': 'soya',
};

function allergensFrom(contains: string[], traces: string[]): Pick<OffProduct, 'allergens' | 'allergensPartial'> {
  const all = [...contains, ...traces].filter((x) => x !== 'en:none');
  const known = [...new Set(all.map((x) => ALLERGEN_TAGS[x]).filter((a): a is AllergenId => !!a))];
  const partial = all.some((x) => !ALLERGEN_TAGS[x]) || (known.length > 0 && !contains.length);
  return { allergens: known.length ? known : undefined, ...(partial ? { allergensPartial: true } : {}) };
}

function numberIn(v: unknown, min: number, max: number): number | undefined {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 10) / 10 : undefined;
}

/** OFF bütün değerleri 100 g için GRAM verir; anahtar → alan, bizim birimimize çarpan, en yüksek makul değer */
const MICRO_FIELDS: [MicroKey, string, number, number][] = [
  ['fiber', 'fiber_100g', 1, 100],
  ['satFat', 'saturated-fat_100g', 1, 100],
  ['sodium', 'sodium_100g', 1e3, 40_000],
  ['potassium', 'potassium_100g', 1e3, 20_000],
  ['calcium', 'calcium_100g', 1e3, 10_000],
  ['iron', 'iron_100g', 1e3, 500],
  ['magnesium', 'magnesium_100g', 1e3, 5_000],
  ['zinc', 'zinc_100g', 1e3, 200],
  ['vitA', 'vitamin-a_100g', 1e6, 50_000],
  ['vitC', 'vitamin-c_100g', 1e3, 5_000],
  ['vitD', 'vitamin-d_100g', 1e6, 1_000],
  ['vitE', 'vitamin-e_100g', 1e3, 500],
  ['b12', 'vitamin-b12_100g', 1e6, 500],
  ['folate', 'vitamin-b9_100g', 1e6, 10_000],
];

function microsFrom(n: Record<string, unknown>): Micros | undefined {
  const out: Micros = {};
  for (const [key, field, factor, max] of MICRO_FIELDS) {
    const raw = typeof n[field] === 'string' ? Number(n[field]) : n[field];
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw * factor > max) continue;
    out[key] = Math.round(raw * factor * 100) / 100;
  }
  return Object.keys(out).length ? out : undefined;
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const tags = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function isSuspect({ kcal, protein, carb, fat }: OffProduct['per100']): boolean {
  if (kcal === undefined || protein === undefined || carb === undefined || fat === undefined) return false;
  if (protein + carb + fat > 101 || kcal > 900) return true;
  // Lif, alkol ve tatlandırıcı için geniş pay
  const calc = protein * 4 + carb * 4 + fat * 9;
  return kcal > calc * 1.5 + 50 || kcal < calc * 0.6 - 20;
}

const PORK_TAG = /(^|[:-])(pork|pig|bacon|ham|gammon|lard|lardons?|prosciutto|jamon|chorizo|speck|pancetta|guanciale|nduja|coppa|pepperoni|mortadella|bratwurst|domuz|porc|schwein[a-z]*|cerdo|maiale)(-|$)/;
const SEA_TAG = /(^|[:-])(fish|salmon|tuna|anchov(y|ies)|cod|sardines?|mackerel|herring|trout|surimi|shrimps?|prawns?|crabs?|lobsters?|squid|octopus|mussels?|clams?|oysters?|crustaceans?|molluscs?|seafood)(-|$)/;
const MEAT_TAG = /(^|[:-])(meat|beef|veal|chicken|turkey|lamb|mutton|poultry|goose|duck)(-|$)/;
/** Salam ve sosis her etten yapılır: etlidir, domuz olup olmadığı ayrıca yazmalıdır */
const SAUSAGE_TAG = /(^|[:-])(salamis?|sausages?|frankfurters?|hot-dogs?|salam|sosis)(-|$)/;
/** Hayvansal da olabilen maddeler; E471 gibi yağ türevleri domuz yağından da yapılır */
const UNCLEAR_TAG = /gelatine?|animal-fat|meat$|(^|[:-])e(441|47\d|48[12])[a-z]?(-|$)|mono-and-diglycerides/;

/** Malzeme listesi yoksa ya da jelatin, E471, salam gibi kaynağı belirsiz madde varsa "yok" denmez, bilinmiyor kalır. */
function dietFrom(analysis: string[], ingredients: string[]): Pick<OffProduct, 'diet' | 'pork'> {
  const pork = ingredients.some((x) => PORK_TAG.test(x));
  const plant = analysis.includes('en:vegan') || analysis.includes('en:vegetarian');
  const sausage = !plant && ingredients.some((x) => SAUSAGE_TAG.test(x));
  const meat = pork || sausage || ingredients.some((x) => MEAT_TAG.test(x));
  const diet = meat ? 'et' : analysis.includes('en:vegan') ? 'vegan' : analysis.includes('en:vegetarian') ? 'vejetaryen' : analysis.includes('en:non-vegetarian') && ingredients.some((x) => SEA_TAG.test(x)) ? 'deniz' : undefined;
  const clear = ingredients.length > 0 && !sausage && !ingredients.some((x) => UNCLEAR_TAG.test(x));
  return { ...(diet ? { diet } : {}), ...(pork ? { pork } : clear || diet === 'vegan' || diet === 'vejetaryen' ? { pork: false } : {}) };
}

/** API yanıtını doğrulayıp sadeleştirir. Topluluk verisi olduğu için hiçbir alana güvenilmez. */
export function parseOffProduct(barcode: string, json: unknown): OffProduct | null {
  const p = (json as { product?: Record<string, unknown> } | null)?.product;
  if (!p || typeof p !== 'object') return null;
  const n = (p.nutriments && typeof p.nutriments === 'object' ? p.nutriments : {}) as Record<string, unknown>;

  const kj = numberIn(n['energy-kj_100g'], 0, 4000);
  const per100: OffProduct['per100'] = {
    kcal: numberIn(n['energy-kcal_100g'], 0, 1000) ?? (kj !== undefined ? Math.round(kj / 4.184) : undefined),
    protein: numberIn(n.proteins_100g, 0, 100),
    carb: numberIn(n.carbohydrates_100g, 0, 100),
    fat: numberIn(n.fat_100g, 0, 100),
  };
  const name = text(p.product_name_tr) || text(p.product_name) || text(p.product_name_en);

  return {
    barcode,
    name: name.slice(0, 200),
    brand: text(p.brands).split(',')[0].trim().slice(0, 80) || undefined,
    per100,
    micros: microsFrom(n),
    servingGrams: numberIn(p.serving_quantity, 1, 2000),
    ...allergensFrom(tags(p.allergens_tags), tags(p.traces_tags)),
    suspect: isSuspect(per100),
    // Bilinmiyorsa vejetaryen sayılmaz
    vegetarian: tags(p.ingredients_analysis_tags).includes('en:vegetarian'),
    ...dietFrom(tags(p.ingredients_analysis_tags), tags(p.ingredients_tags)),
    missing: (['kcal', 'protein', 'carb', 'fat'] as const).filter((k) => per100[k] === undefined),
  };
}

export async function fetchProduct(barcode: string, fetcher: typeof fetch = fetch, cancel?: AbortSignal): Promise<OffResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { status: 'offline' };
  try {
    const res = await fetcher(`${API}/${encodeURIComponent(barcode)}.json?fields=${FIELDS}`, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: cancel ? AbortSignal.any([cancel, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 404) return { status: 'not-found' };
    if (!res.ok) return { status: 'error' };
    const product = parseOffProduct(barcode, await res.json());
    return product ? { status: 'found', product } : { status: 'not-found' };
  } catch {
    return { status: 'error' };
  }
}
