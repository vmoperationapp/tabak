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
  /** USDA kaydındaki bir ABD bardağının (236,6 ml) gramı; bardak ve kaşık ölçüleri bundan hesaplanır (ingredientFoods.ts) */
  cup?: number;
}

const i = (id: string, name: string, nameEn: string, ndb: number, aisle: Aisle, piece?: number, cup?: number): Ingredient => ({
  id,
  name,
  nameEn,
  ndb,
  aisle,
  ...(piece ? { piece } : {}),
  ...(cup ? { cup } : {}),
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
  i('maydanoz', 'Maydanoz', 'Parsley', 11297, 'sebze_meyve', undefined, 60),
  i('nane', 'Nane', 'Mint', 2065, 'sebze_meyve'),
  i('dereotu', 'Dereotu', 'Dill', 2045, 'sebze_meyve'),
  i('limon-suyu', 'Limon suyu', 'Lemon juice', 9152, 'sebze_meyve', undefined, 244),
  i('asma-yapragi', 'Salamura asma yaprağı', 'Grape leaves in brine', 11975, 'diger'),
  i('kiyma', 'Dana kıyma (orta yağlı)', 'Ground beef (medium fat)', 23572, 'et_balik'),
  i('tavuk-gogsu', 'Tavuk göğsü', 'Chicken breast', 5062, 'et_balik'),
  i('levrek', 'Levrek veya çipura (ayıklanmış)', 'Sea bass or sea bream (cleaned)', 15091, 'et_balik'),
  i('yumurta', 'Yumurta', 'Eggs', 1123, 'sut_yumurta', 50),
  i('yumurta-sarisi', 'Yumurta sarısı', 'Egg yolk', 1125, 'sut_yumurta', 17),
  i('yogurt', 'Yoğurt', 'Yogurt', 1116, 'sut_yumurta', undefined, 245),
  i('sut', 'Süt', 'Milk', 1211, 'sut_yumurta', undefined, 244),
  i('tereyagi', 'Tereyağı', 'Butter', 1001, 'sut_yumurta', undefined, 227),
  i('kirmizi-mercimek', 'Kırmızı mercimek', 'Red lentils', 16144, 'bakliyat_tahil', undefined, 192),
  i('kuru-fasulye', 'Kuru fasulye (çiğ)', 'Dried white beans', 16049, 'bakliyat_tahil', undefined, 202),
  i('nohut', 'Nohut (çiğ)', 'Dried chickpeas', 16056, 'bakliyat_tahil', undefined, 200),
  i('bulgur', 'Bulgur', 'Bulgur', 20012, 'bakliyat_tahil', undefined, 140),
  i('pirinc', 'Pirinç', 'Rice', 20444, 'bakliyat_tahil', undefined, 185),
  i('sehriye', 'Şehriye', 'Vermicelli', 20420, 'bakliyat_tahil'),
  i('un', 'Un', 'Flour', 20481, 'bakliyat_tahil', undefined, 125),
  i('nisasta', 'Nişasta', 'Cornstarch', 20027, 'bakliyat_tahil', undefined, 128),
  i('galeta', 'Galeta unu', 'Breadcrumbs', 18079, 'firin', undefined, 108),
  i('zeytinyagi', 'Zeytinyağı', 'Olive oil', 4053, 'yag_baharat', undefined, 216),
  i('aycicek-yagi', 'Ayçiçek yağı', 'Sunflower oil', 4506, 'yag_baharat', undefined, 218),
  i('salca', 'Domates salçası', 'Tomato paste', 11546, 'yag_baharat', undefined, 262),
  i('tuz', 'Tuz', 'Salt', 2047, 'yag_baharat', undefined, 292),
  i('seker', 'Şeker', 'Sugar', 19335, 'yag_baharat', undefined, 200),
  i('tahin', 'Tahin', 'Tahini', 12166, 'diger', undefined, 240),
  i('kus-uzumu', 'Kuş üzümü', 'Currants', 9085, 'diger', undefined, 144),
  i('cam-fistigi', 'Çam fıstığı', 'Pine nuts', 12147, 'diger', undefined, 135),
  i('ispanak', 'Ispanak', 'Spinach', 11457, 'sebze_meyve'),
  i('kabak', 'Kabak', 'Courgette', 11477, 'sebze_meyve', 200),
  i('pirasa', 'Pırasa', 'Leek', 11246, 'sebze_meyve', 90),
  i('karnabahar', 'Karnabahar', 'Cauliflower', 11135, 'sebze_meyve', 590),
  i('lahana', 'Beyaz lahana', 'Cabbage', 11109, 'sebze_meyve', 900),
  i('brokoli', 'Brokoli', 'Broccoli', 11090, 'sebze_meyve'),
  i('bamya', 'Bamya', 'Okra', 11278, 'sebze_meyve'),
  i('bezelye', 'Bezelye', 'Green peas', 11304, 'sebze_meyve', undefined, 145),
  i('kereviz', 'Kereviz', 'Celeriac', 11141, 'sebze_meyve'),
  i('enginar', 'Enginar', 'Artichoke', 11007, 'sebze_meyve', 128),
  i('mantar', 'Mantar', 'Mushrooms', 11260, 'sebze_meyve'),
  i('limon', 'Limon', 'Lemon', 9150, 'sebze_meyve', 84),
  i('dana-kusbasi', 'Dana kuşbaşı', 'Diced beef', 23093, 'et_balik'),
  i('kuzu-kusbasi', 'Kuzu kuşbaşı (yağsız)', 'Diced lamb (lean)', 17059, 'et_balik'),
  i('tavuk-but', 'Tavuk but (derisiz, kemiksiz)', 'Chicken thigh (skinless, boneless)', 5096, 'et_balik', 149),
  i('krema', 'Krema', 'Heavy cream', 1053, 'sut_yumurta', undefined, 238),
  i('irmik', 'İrmik', 'Semolina', 20066, 'bakliyat_tahil', undefined, 167),
  i('misir-unu', 'Mısır unu', 'Cornmeal', 20422, 'bakliyat_tahil', undefined, 157),
  i('ceviz', 'Ceviz içi', 'Walnuts', 12155, 'diger', undefined, 117),
  i('findik', 'Fındık içi', 'Hazelnuts', 12120, 'diger', undefined, 135),
  i('kuru-uzum', 'Kuru üzüm', 'Raisins', 9298, 'diger', undefined, 145),
  i('sirke', 'Sirke', 'Vinegar', 2053, 'yag_baharat', undefined, 238),
  i('bal', 'Bal', 'Honey', 19296, 'diger', undefined, 339),
  i('kakao', 'Kakao', 'Cocoa powder', 19165, 'diger', undefined, 86),
  i('karabiber', 'Karabiber', 'Black pepper', 2030, 'yag_baharat', undefined, 110),
  i('pul-biber', 'Pul biber', 'Red pepper flakes', 2031, 'yag_baharat', undefined, 86),
  i('toz-biber', 'Kırmızı toz biber', 'Paprika', 2028, 'yag_baharat', undefined, 110),
  i('kimyon', 'Kimyon', 'Cumin', 2014, 'yag_baharat', undefined, 101),
  i('kabartma-tozu', 'Kabartma tozu', 'Baking powder', 18369, 'yag_baharat', undefined, 221),
  i('maya', 'Kuru maya', 'Dried yeast', 18375, 'yag_baharat', undefined, 192),
];

export const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((x) => [x.id, x]));
