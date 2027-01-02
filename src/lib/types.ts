export type Sex = 'female' | 'male' | 'unspecified';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type Goal = 'maintain' | 'lose';
export type Pace = 0.25 | 0.5;
export type MealType = 'kahvalti' | 'ogle' | 'aksam' | 'ara';

export type AllergenId =
  | 'gluten'
  | 'sut'
  | 'yumurta'
  | 'sert_kabuklu'
  | 'yer_fistigi'
  | 'susam'
  | 'balik'
  | 'soya';

export interface Nutrients {
  kcal: number;
  protein: number;
  carb: number;
  fat: number;
}

/** Lif, doymuş yağ, vitamin ve mineraller. Eksik anahtar "bilinmiyor" demektir, 0 değil. */
export const MICRO_KEYS = [
  'fiber', 'satFat', 'sodium', 'potassium', 'calcium', 'iron', 'magnesium', 'zinc',
  'vitA', 'vitC', 'vitD', 'vitE', 'b12', 'folate',
] as const;
export type MicroKey = (typeof MICRO_KEYS)[number];
export type Micros = Partial<Record<MicroKey, number>>;

export interface Measure {
  /** Tekil ölçü adı: "kase", "dilim", "yemek kaşığı" */
  label: string;
  labelEn?: string;
  grams: number;
}

export type FoodCategory =
  | 'kahvalti'
  | 'corba'
  | 'ana_yemek'
  | 'sebze'
  | 'tahil'
  | 'et_balik'
  | 'hamur_isi'
  | 'salata_meze'
  | 'tatli'
  | 'meyve'
  | 'kuruyemis'
  | 'icecek'
  | 'yag_sos';

/**
 * Yemeğin içindeki en kısıtlayıcı hayvansal ürün. et: et veya tavuk (balık da olabilir), deniz: yalnız balık ya da deniz ürünü,
 * vejetaryen: süt, yumurta veya bal, vegan: hiçbiri. Bilinmiyorsa alan boş kalır.
 */
export type FoodDiet = 'et' | 'deniz' | 'vejetaryen' | 'vegan';
/** Kişinin beslenme biçimi; boşsa kısıtlama yok. balik: balık yer, et ve tavuk yemez. */
export type DietChoice = 'balik' | 'vejetaryen' | 'vegan';

export interface Food {
  id: string;
  name: string;
  category: FoodCategory;
  /** 100 g yenebilir kısım için yaklaşık değerler */
  per100: Nutrients;
  /** Yaygın ev ölçüleri; ilki varsayılan */
  measures: Measure[];
  aliases?: string[];
  allergens?: AllergenId[];
  vegetarian: boolean;
  diet?: FoodDiet;
  /** Domuz eti içerir ya da içerebilir. Bilinmiyorsa boş kalır. */
  pork?: boolean;
  /** Yağ, sos, ekmek gibi bir öğüne eklenen yan ürün */
  addon?: boolean;
  /** Porsiyon/tarif varsayımı */
  note?: string;
  nameEn?: string;
  /**
   * katalog: uygulamadaki Türk mutfağı, usda: gömülü USDA verisi,
   * off: Open Food Facts'ten barkodla eklenen ürün, ozel: kullanıcının girdiği yemek.
   * off ve ozel bu cihazdaki foods tablosunda saklanır.
   */
  source: 'katalog' | 'usda' | 'off' | 'ozel';
  barcode?: string;
  brand?: string;
  /** 100 g için; gömülü yemeklerinki src/data/micros.json içindedir */
  micros?: Micros;
  /** Kişisel tarif: malzemeler öğün kalemi gibi saklanır, per100 bunlardan hesaplanır */
  recipe?: RecipeData;
  /** Tarifteki bir malzemenin alerjeni bilinmiyorsa true; `allergens` yalnız bilinenleri taşır */
  allergensPartial?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface RecipeData {
  servings: number;
  /** Pişmiş toplam ağırlık; girilmezse malzemelerin toplamı */
  yieldGrams?: number;
  items: MealItem[];
  steps?: string;
}

export interface MealItem {
  uid: string;
  foodId: string;
  name: string;
  per100: Nutrients;
  /** Seçilen ölçü; "gram" ise measureGrams = 1 */
  measureLabel: string;
  measureGrams: number;
  quantity: number;
  grams: number;
  /** Yalnız kullanıcının eklediği ve barkodlu yemeklerde kopyalanır */
  micros?: Micros;
  /** Miktar bilinmiyor: tipik porsiyon yazıldı ya da kullanıcı yalnız "az, orta, bol" dedi. Porsiyon girilince silinir. */
  guess?: PortionGuess;
}

export type PortionGuess = 'typical' | 'small' | 'medium' | 'large';

/** Planlanan öğün. Yenmiş sayılmaz; kullanıcı "Yedim" deyince öğüne dönüşür. */
export interface PlannedMeal {
  id: string;
  date: string;
  type: MealType;
  items: MealItem[];
  /** Hazır şablondan geldiyse adı seçili dilde gösterilebilsin diye */
  templateId?: string;
  createdAt: number;
  /** Elle düzenlendiği an; 1.8.0 ve öncesinde yazılmaz */
  updatedAt?: number;
}

export interface ShoppingItem {
  /** Plandan gelenlerde `plan:<malzeme>`; plan yeniden aktarılınca işaret korunur */
  id: string;
  name: string;
  /** Plandan ve tariften gelenlerde toplam gram; elle eklenende yok */
  grams?: number;
  /** `grams` içinde tariften eklenen pay: plan yeniden aktarılınca ya da malzeme plandan düşünce kalır. 1.9.0 ve öncesinde yazılmaz. */
  recipeGrams?: number;
  /** Alınmış satıra tarif eklenince, plan payının alınmış gramı; `grams` içinde değildir. Plan bundan çok istemedikçe yeniden yazılmaz. */
  boughtGrams?: number;
  aisle: string;
  source: 'plan' | 'manual';
  done: boolean;
  createdAt: number;
}

/** Cihazda tutulan hata kaydı; hiçbir yere gönderilmez. */
export interface ErrorRow {
  id?: number;
  at: number;
  message: string;
  stack?: string;
  screen: string;
  version: string;
}

export interface Meal {
  id: string;
  date: string;
  time: string;
  type: MealType;
  items: MealItem[];
  photoId?: string;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Photo {
  id: string;
  /** JPEG baytları. Blob yerine ArrayBuffer: Safari özel modu dahil her yerde IndexedDB'ye yazılabilir. */
  data: ArrayBuffer;
  mime: string;
  width: number;
  height: number;
  createdAt: number;
}

export interface WaterEntry {
  id: string;
  date: string;
  time: string;
  ml: number;
  createdAt: number;
}

export type BloatingLevel = 'yok' | 'hafif' | 'orta' | 'belirgin';

export interface DayNote {
  date: string;
  bloating?: BloatingLevel;
  text?: string;
  updatedAt: number;
}

export interface WeightEntry {
  date: string;
  kg: number;
  createdAt: number;
  updatedAt: number;
}

export interface Eligibility {
  pregnantOrBreastfeeding: boolean;
  eatingDisorderHistory: boolean;
  medicalDiet: boolean;
}

export interface ManualTargets {
  kcal: number;
  protein?: number;
  carb?: number;
  fat?: number;
}

export interface WaterSettings {
  goalMl: number;
  source: 'self' | 'doctor';
  /** Hekim hedefi bir alt sınır mı (en az) yoksa üst sınır mı (en fazla) */
  doctorKind?: 'min' | 'max';
}

export interface Profile {
  id: 'me';
  name?: string;
  age: number;
  sex: Sex;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: Goal;
  pace: Pace;
  eligibility: Eligibility;
  targetsMode: 'auto' | 'manual';
  manual?: ManualTargets;
  water: WaterSettings;
  /** `diet` alanından önceki kayıtlar için de tutulur: vejetaryen veya vegan ise doğru */
  vegetarian: boolean;
  diet?: DietChoice;
  noPork?: boolean;
  allergens: AllergenId[];
  pantry: string[];
  createdAt: number;
  updatedAt: number;
}

export interface Favorite {
  foodId: string;
  createdAt: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
}
