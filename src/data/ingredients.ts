/**
 * Tariflerde ve alışveriş listesinde geçen malzemeler. Besin değerleri burada durmaz;
 * `ndb` USDA SR Legacy kayıt numarasıdır ve scripts/build-micros.mjs bu kayıtları okur.
 */
export type Aisle = 'sebze_meyve' | 'et_balik' | 'sut_yumurta' | 'bakliyat_tahil' | 'firin' | 'yag_baharat' | 'diger';

export interface Ingredient {
  id: string;
  name: string;
  nameEn: string;
  ndb: number;
  aisle: Aisle;
  /** Adetle alınanlarda bir adedin yaklaşık gramı */
  piece?: number;
}

const i = (id: string, name: string, nameEn: string, ndb: number, aisle: Aisle, piece?: number): Ingredient => ({
  id,
  name,
  nameEn,
  ndb,
  aisle,
  ...(piece ? { piece } : {}),
});

export const INGREDIENTS: Ingredient[] = [
  i('sogan', 'Kuru soğan', 'Onion', 11282, 'sebze_meyve', 100),
  i('taze-sogan', 'Taze soğan', 'Spring onions', 11291, 'sebze_meyve', 20),
  i('sarimsak', 'Sarımsak', 'Garlic', 11215, 'sebze_meyve'),
  i('domates', 'Domates', 'Tomatoes', 11529, 'sebze_meyve', 120),
  i('biber', 'Yeşil biber', 'Green peppers', 11333, 'sebze_meyve', 40),
  i('dolmalik-biber', 'Dolmalık biber', 'Bell peppers', 11333, 'sebze_meyve', 65),
  i('havuc', 'Havuç', 'Carrot', 11124, 'sebze_meyve', 70),
  i('patates', 'Patates', 'Potato', 11352, 'sebze_meyve', 150),
  i('patlican', 'Patlıcan', 'Eggplant', 11209, 'sebze_meyve', 230),
  i('taze-fasulye', 'Taze fasulye', 'Green beans', 11052, 'sebze_meyve'),
  i('salatalik', 'Salatalık', 'Cucumber', 11205, 'sebze_meyve', 100),
  i('maydanoz', 'Maydanoz', 'Parsley', 11297, 'sebze_meyve'),
  i('nane', 'Nane', 'Mint', 2065, 'sebze_meyve'),
  i('dereotu', 'Dereotu', 'Dill', 2045, 'sebze_meyve'),
  i('limon-suyu', 'Limon suyu', 'Lemon juice', 9152, 'sebze_meyve'),
  i('asma-yapragi', 'Salamura asma yaprağı', 'Grape leaves in brine', 11975, 'diger'),
  i('kiyma', 'Dana kıyma (orta yağlı)', 'Ground beef (medium fat)', 23572, 'et_balik'),
  i('tavuk-gogsu', 'Tavuk göğsü', 'Chicken breast', 5062, 'et_balik'),
  i('levrek', 'Levrek veya çipura (ayıklanmış)', 'Sea bass or sea bream (cleaned)', 15091, 'et_balik'),
  i('yumurta', 'Yumurta', 'Eggs', 1123, 'sut_yumurta', 50),
  i('yumurta-sarisi', 'Yumurta sarısı', 'Egg yolk', 1125, 'sut_yumurta', 17),
  i('yogurt', 'Yoğurt', 'Yogurt', 1116, 'sut_yumurta'),
  i('sut', 'Süt', 'Milk', 1211, 'sut_yumurta'),
  i('tereyagi', 'Tereyağı', 'Butter', 1001, 'sut_yumurta'),
  i('kirmizi-mercimek', 'Kırmızı mercimek', 'Red lentils', 16144, 'bakliyat_tahil'),
  i('kuru-fasulye', 'Kuru fasulye (çiğ)', 'Dried white beans', 16049, 'bakliyat_tahil'),
  i('nohut', 'Nohut (çiğ)', 'Dried chickpeas', 16056, 'bakliyat_tahil'),
  i('bulgur', 'Bulgur', 'Bulgur', 20012, 'bakliyat_tahil'),
  i('pirinc', 'Pirinç', 'Rice', 20444, 'bakliyat_tahil'),
  i('sehriye', 'Şehriye', 'Vermicelli', 20420, 'bakliyat_tahil'),
  i('un', 'Un', 'Flour', 20481, 'bakliyat_tahil'),
  i('nisasta', 'Nişasta', 'Cornstarch', 20027, 'bakliyat_tahil'),
  i('galeta', 'Galeta unu', 'Breadcrumbs', 18079, 'firin'),
  i('zeytinyagi', 'Zeytinyağı', 'Olive oil', 4053, 'yag_baharat'),
  i('aycicek-yagi', 'Ayçiçek yağı', 'Sunflower oil', 4506, 'yag_baharat'),
  i('salca', 'Domates salçası', 'Tomato paste', 11546, 'yag_baharat'),
  i('tuz', 'Tuz', 'Salt', 2047, 'yag_baharat'),
  i('seker', 'Şeker', 'Sugar', 19335, 'yag_baharat'),
  i('tahin', 'Tahin', 'Tahini', 12166, 'diger'),
  i('kus-uzumu', 'Kuş üzümü', 'Currants', 9085, 'diger'),
  i('cam-fistigi', 'Çam fıstığı', 'Pine nuts', 12147, 'diger'),
];

export const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((x) => [x.id, x]));
