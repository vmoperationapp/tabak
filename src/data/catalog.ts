import { t } from '../lib/i18n.ts';
import { localizeFood } from '../lib/foodLang.ts';
import type { AllergenId, Food, FoodCategory, Measure } from '../lib/types';

/**
 * Türk mutfağından küçük yemek kataloğu.
 *
 * Değerler 100 g yenebilir kısım içindir ve YAKLAŞIKTIR: standart ev tarifleri ile
 * genel besin bileşim tablolarından (USDA FoodData Central, TürKomp gibi) derlenmiş,
 * yuvarlanmış tahminlerdir; laboratuvar ölçümü değildir. Ev tarifleri yağ ve porsiyona
 * göre %20–30 farklı olabilir. Alerjen işaretleri temkinlidir: tarifte sık görülen alerjen de yazılır
 * (ör. pilavda şehriye için gluten).  Ölçü gramajları yaygın ev ölçüsü varsayımlarıdır.
 */

type Opts = {
  aliases?: string[];
  allergens?: AllergenId[];
  veg?: boolean;
  addon?: boolean;
  note?: string;
};

const m = (label: string, grams: number): Measure => ({ label, grams });

function f(
  id: string,
  name: string,
  category: FoodCategory,
  [kcal, protein, carb, fat]: [number, number, number, number],
  measures: Measure[],
  o: Opts = {},
): Food {
  return {
    id,
    name,
    category,
    per100: { kcal, protein, carb, fat },
    measures,
    aliases: o.aliases,
    allergens: o.allergens,
    vegetarian: o.veg ?? true,
    addon: o.addon,
    note: o.note,
    source: 'katalog',
  };
}

const BASE: Food[] = [
  // Kahvaltılıklar
  f('beyaz-peynir', 'Beyaz peynir (tam yağlı)', 'kahvalti', [280, 17, 2, 22], [m('kibrit kutusu', 30), m('dilim', 25)], {
    aliases: ['peynir', 'feta'],
    allergens: ['sut'],
    note: '1 kibrit kutusu ≈ 30 g kabul edildi.',
  }),
  f('kasar', 'Kaşar peyniri', 'kahvalti', [360, 26, 2, 28], [m('dilim', 20)], { aliases: ['peynir'], allergens: ['sut'] }),
  f('lor', 'Lor peyniri', 'kahvalti', [100, 11, 4, 4], [m('yemek kaşığı', 20)], { aliases: ['peynir'], allergens: ['sut'] }),
  f('siyah-zeytin', 'Siyah zeytin', 'kahvalti', [265, 2, 4, 27], [m('adet', 4)], { aliases: ['zeytin', 'gemlik'], note: '1 adet ≈ 4 g (çekirdeksiz).' }),
  f('yesil-zeytin', 'Yeşil zeytin', 'kahvalti', [145, 1, 4, 15], [m('adet', 5)], { aliases: ['zeytin'] }),
  f('yumurta-haslama', 'Haşlanmış yumurta', 'kahvalti', [155, 13, 1, 11], [m('adet', 50)], {
    aliases: ['yumurta', 'rafadan', 'kati yumurta'],
    allergens: ['yumurta'],
    note: '1 orta boy yumurta ≈ 50 g yenebilir kısım.',
  }),
  f('sahanda-yumurta', 'Sahanda yumurta (tereyağlı)', 'kahvalti', [200, 12, 1, 16], [m('porsiyon (2 yumurta)', 115)], {
    aliases: ['yumurta', 'sahan'],
    allergens: ['yumurta', 'sut'],
  }),
  f('menemen', 'Menemen', 'kahvalti', [115, 5.5, 4.5, 8.5], [m('porsiyon', 200)], {
    aliases: ['yumurta', 'domates'],
    allergens: ['yumurta'],
    note: '1 porsiyon ≈ 200 g; 2 yumurta, domates, biber ve 1 yemek kaşığı yağ varsayıldı.',
  }),
  f('simit', 'Simit', 'hamur_isi', [295, 10, 52, 6], [m('adet', 110), m('yarım', 55)], { allergens: ['gluten', 'susam'] }),
  f('beyaz-ekmek', 'Beyaz ekmek', 'tahil', [265, 8.5, 46.7, 2.5], [m('dilim', 30)], {
    aliases: ['ekmek', 'somun'],
    allergens: ['gluten'],
    addon: true,
    note: '1 dilim ≈ 30 g.',
  }),
  f('tam-bugday-ekmegi', 'Tam buğday ekmeği', 'tahil', [245, 10, 36.7, 3.5], [m('dilim', 30)], {
    aliases: ['ekmek', 'kepekli'],
    allergens: ['gluten'],
    addon: true,
  }),
  f('bazlama', 'Bazlama', 'tahil', [275, 9, 54, 2.5], [m('adet', 150), m('çeyrek', 40)], { aliases: ['ekmek'], allergens: ['gluten', 'sut'] }),
  f('yulaf', 'Yulaf ezmesi (kuru)', 'tahil', [380, 13, 57.6, 7], [m('yemek kaşığı', 10), m('yarım su bardağı', 40)], {
    aliases: ['yulaf', 'oat'],
    allergens: ['gluten'],
  }),
  f('bal', 'Bal', 'kahvalti', [304, 0.3, 82, 0], [m('tatlı kaşığı', 10), m('yemek kaşığı', 20)], { addon: true }),
  f('recel', 'Reçel', 'kahvalti', [250, 0.4, 62, 0.1], [m('tatlı kaşığı', 10), m('yemek kaşığı', 20)], { addon: true }),
  f('tahin', 'Tahin', 'kahvalti', [595, 17, 11.9, 54], [m('yemek kaşığı', 15)], { allergens: ['susam'], addon: true }),
  f('pekmez', 'Üzüm pekmezi', 'kahvalti', [290, 0.5, 72, 0], [m('yemek kaşığı', 20)], { addon: true }),
  f('tereyagi', 'Tereyağı', 'yag_sos', [717, 0.9, 0.1, 81], [m('tatlı kaşığı', 5), m('yemek kaşığı', 14)], {
    allergens: ['sut'],
    addon: true,
  }),
  f('pogaca', 'Peynirli poğaça', 'hamur_isi', [350, 8, 38, 18], [m('adet', 70)], {
    aliases: ['pogaca'],
    allergens: ['gluten', 'sut', 'yumurta'],
  }),
  f('su-boregi', 'Peynirli su böreği', 'hamur_isi', [250, 10, 24, 13], [m('dilim', 150)], {
    aliases: ['borek'],
    allergens: ['gluten', 'sut', 'yumurta'],
  }),
  f('gozleme', 'Peynirli gözleme', 'hamur_isi', [220, 9, 28, 8], [m('adet', 200)], { allergens: ['gluten', 'sut'] }),

  // Süt ürünleri ve içecekler
  f('yogurt', 'Yoğurt (tam yağlı)', 'kahvalti', [63, 3.5, 4.7, 3.3], [m('kase', 150), m('yemek kaşığı', 20)], {
    allergens: ['sut'],
    addon: true,
  }),
  f('sut', 'Süt (yarım yağlı)', 'icecek', [46, 3.3, 4.8, 1.5], [m('su bardağı', 200)], { allergens: ['sut'] }),
  f('ayran', 'Ayran', 'icecek', [37, 1.7, 2.5, 1.8], [m('su bardağı', 200), m('kutu (300 ml)', 300)], {
    allergens: ['sut'],
    addon: true,
  }),
  f('cay', 'Çay (şekersiz)', 'icecek', [1, 0, 0.2, 0], [m('ince belli bardak', 100)], { addon: true }),
  f('turk-kahvesi', 'Türk kahvesi (şekersiz)', 'icecek', [2, 0.1, 0.3, 0], [m('fincan', 65)], { aliases: ['kahve'], addon: true }),
  f('seker', 'Toz şeker', 'icecek', [387, 0, 100, 0], [m('küp', 3), m('çay kaşığı', 4)], { aliases: ['seker'], addon: true }),
  f('portakal-suyu', 'Portakal suyu', 'icecek', [45, 0.7, 10.4, 0.2], [m('su bardağı', 200)], { aliases: ['meyve suyu'] }),
  f('kola', 'Kola', 'icecek', [42, 0, 10.6, 0], [m('kutu (330 ml)', 330)], { aliases: ['gazli icecek'], addon: true }),

  // Çorbalar
  f('mercimek-corbasi', 'Mercimek çorbası', 'corba', [70, 3.5, 9.5, 2], [m('kase', 250), m('kepçe', 130)], {
    allergens: ['sut', 'gluten'],
    aliases: ['corba', 'mercimek'],
    note: '1 kase ≈ 250 g; kırmızı mercimek, sebze ve az yağla.',
  }),
  f('ezogelin', 'Ezogelin çorbası', 'corba', [65, 2.8, 9.5, 1.8], [m('kase', 250)], { aliases: ['corba', 'mercimek', 'bulgur'], allergens: ['gluten', 'sut'] }),
  f('tarhana', 'Tarhana çorbası', 'corba', [55, 2, 8, 1.6], [m('kase', 250)], { aliases: ['corba'], allergens: ['gluten', 'sut'] }),
  f('yayla', 'Yayla çorbası', 'corba', [60, 2.6, 7, 2.4], [m('kase', 250)], {
    aliases: ['corba', 'yogurt', 'pirinc'],
    allergens: ['sut', 'yumurta', 'gluten'],
  }),

  // Sebze ve baklagil yemekleri
  f('kuru-fasulye', 'Kuru fasulye (etsiz)', 'ana_yemek', [110, 6, 15, 3], [m('porsiyon', 220), m('kepçe', 150)], {
    aliases: ['fasulye', 'baklagil'],
    note: '1 porsiyon ≈ 220 g; salçalı, az yağlı ev tarifi.',
  }),
  f('nohut', 'Nohut yemeği (etsiz)', 'ana_yemek', [120, 6, 16, 3.5], [m('porsiyon', 220)], { aliases: ['nohut', 'baklagil'] }),
  f('taze-fasulye', 'Zeytinyağlı taze fasulye', 'sebze', [85, 1.8, 7, 5.5], [m('porsiyon', 200)], { aliases: ['fasulye', 'zeytinyagli'] }),
  f('imam-bayildi', 'İmam bayıldı', 'sebze', [120, 1.5, 8, 9.5], [m('porsiyon', 200)], { aliases: ['patlican', 'zeytinyagli'] }),
  f('karniyarik', 'Karnıyarık', 'ana_yemek', [140, 5.5, 7, 10], [m('porsiyon', 250)], { aliases: ['patlican', 'kiyma'], veg: false }),
  f('sarma', 'Zeytinyağlı yaprak sarma', 'sebze', [165, 3, 20, 8], [m('adet', 20)], { aliases: ['dolma', 'yaprak'], allergens: ['sert_kabuklu'], note: '1 adet ≈ 20 g.' }),
  f('dolma-biber', 'Etli biber dolması', 'ana_yemek', [120, 6, 10, 6], [m('adet', 130)], { aliases: ['dolma', 'biber'], veg: false }),
  f('mercimek-koftesi', 'Mercimek köftesi', 'salata_meze', [150, 6, 25, 3.5], [m('adet', 30)], {
    aliases: ['kofte', 'mercimek'],
    allergens: ['gluten'],
  }),

  // Tahıllar
  f('pirinc-pilavi', 'Pirinç pilavı (tereyağlı)', 'tahil', [170, 3, 30, 4], [m('porsiyon', 150), m('yemek kaşığı', 20)], {
    aliases: ['pilav', 'pirinc'],
    allergens: ['sut', 'gluten'],
    addon: true,
    note: '1 porsiyon ≈ 150 g (yaklaşık 1 kepçe).',
  }),
  f('bulgur-pilavi', 'Bulgur pilavı', 'tahil', [140, 3.5, 23, 3.8], [m('porsiyon', 150), m('yemek kaşığı', 20)], {
    aliases: ['pilav', 'bulgur'],
    allergens: ['gluten', 'sut'],
    addon: true,
  }),
  f('makarna', 'Makarna (haşlanmış, sade)', 'tahil', [158, 5.8, 29.1, 0.9], [m('porsiyon', 180)], {
    aliases: ['spagetti'],
    allergens: ['gluten'],
    note: 'Sos ve yağ ayrıca eklenmelidir.',
  }),
  f('patates-kizartmasi', 'Patates kızartması', 'sebze', [312, 3.4, 37.6, 15], [m('porsiyon', 120)], { aliases: ['patates', 'cips'], addon: true }),

  // Et, tavuk, balık
  f('tavuk-izgara', 'Izgara tavuk göğsü', 'et_balik', [165, 31, 0, 3.6], [m('porsiyon', 150)], { aliases: ['tavuk'], veg: false }),
  f('tavuk-sote', 'Tavuk sote', 'et_balik', [140, 16, 4, 7], [m('porsiyon', 200)], { aliases: ['tavuk'], veg: false }),
  f('izgara-kofte', 'Izgara köfte', 'et_balik', [230, 18, 5, 15], [m('adet', 30), m('porsiyon (6 adet)', 180)], {
    aliases: ['kofte', 'kiyma'],
    allergens: ['gluten', 'yumurta'],
    veg: false,
  }),
  f('adana', 'Adana kebap (yalnız et)', 'et_balik', [280, 17, 2, 23], [m('porsiyon', 180)], { aliases: ['kebap', 'kebab'], veg: false }),
  f('tavuk-doner', 'Tavuk döner (yalnız et)', 'et_balik', [190, 20, 3, 11], [m('porsiyon', 120)], { aliases: ['doner'], allergens: ['sut'], veg: false }),
  f('et-doner', 'Et döner (yalnız et)', 'et_balik', [250, 18, 3, 19], [m('porsiyon', 120)], { aliases: ['doner'], veg: false }),
  f('iskender', 'İskender', 'et_balik', [200, 11, 12, 12], [m('porsiyon', 350)], {
    aliases: ['doner', 'kebap'],
    allergens: ['gluten', 'sut'],
    veg: false,
    note: 'Pide, yoğurt, domates sosu ve tereyağı dahil 1 porsiyon ≈ 350 g.',
  }),
  f('levrek', 'Izgara levrek / çipura', 'et_balik', [130, 23.5, 0, 3.8], [m('porsiyon', 200)], { aliases: ['balik', 'cipura'], allergens: ['balik'], veg: false }),
  f('hamsi', 'Hamsi tava', 'et_balik', [250, 18, 9, 16], [m('porsiyon', 150)], { aliases: ['balik'], allergens: ['balik', 'gluten'], veg: false }),

  // Hamur işleri, fast food
  f('lahmacun', 'Lahmacun', 'hamur_isi', [230, 10, 30, 8], [m('adet', 160)], { aliases: ['kiyma'], allergens: ['gluten'], veg: false }),
  f('kiymali-pide', 'Kıymalı pide', 'hamur_isi', [260, 12, 32, 9], [m('adet', 280), m('dilim', 60)], {
    aliases: ['pide'],
    allergens: ['gluten'],
    veg: false,
  }),
  f('manti', 'Mantı (yoğurtlu, soslu)', 'hamur_isi', [180, 8, 22, 7], [m('porsiyon', 250)], {
    allergens: ['gluten', 'sut', 'yumurta'],
    veg: false,
  }),

  // Salata ve mezeler
  f('coban-salatasi', 'Çoban salatası', 'salata_meze', [55, 1, 4.5, 3.8], [m('porsiyon', 200)], {
    aliases: ['salata', 'domates', 'salatalik'],
    addon: true,
    note: '1 porsiyonda 1 yemek kaşığı zeytinyağı varsayıldı.',
  }),
  f('kisir', 'Kısır', 'salata_meze', [150, 3.5, 22, 5.5], [m('porsiyon', 150)], { aliases: ['bulgur'], allergens: ['gluten'] }),
  f('cacik', 'Cacık', 'salata_meze', [45, 2.5, 3.5, 2.2], [m('kase', 200)], { aliases: ['yogurt', 'salatalik'], allergens: ['sut'], addon: true }),
  f('humus', 'Humus', 'salata_meze', [180, 7.5, 14, 10], [m('yemek kaşığı', 20)], { aliases: ['nohut'], allergens: ['susam'], addon: true }),
  f('domates', 'Domates', 'sebze', [18, 0.9, 2.7, 0.2], [m('orta boy', 120)], { addon: true }),
  f('salatalik', 'Salatalık', 'sebze', [15, 0.7, 3.1, 0.1], [m('adet', 100)], { aliases: ['hiyar'], addon: true }),

  // Tatlılar
  f('baklava', 'Fıstıklı baklava', 'tatli', [430, 7, 45, 25], [m('dilim', 40)], {
    aliases: ['tatli', 'fistik'],
    allergens: ['gluten', 'sert_kabuklu', 'sut', 'yumurta'],
  }),
  f('sutlac', 'Sütlaç', 'tatli', [130, 3.5, 22, 3], [m('kase', 180)], { aliases: ['tatli', 'sut'], allergens: ['sut'] }),
  f('kunefe', 'Künefe', 'tatli', [330, 8, 38, 16], [m('porsiyon', 150)], { aliases: ['tatli'], allergens: ['gluten', 'sut', 'sert_kabuklu'] }),

  // Meyve ve kuruyemiş
  f('elma', 'Elma', 'meyve', [52, 0.3, 11.4, 0.2], [m('orta boy', 180)], { aliases: ['meyve'] }),
  f('muz', 'Muz', 'meyve', [89, 1.1, 20.2, 0.3], [m('orta boy (soyulmuş)', 120)], { aliases: ['meyve'] }),
  f('portakal', 'Portakal', 'meyve', [47, 0.9, 9.4, 0.1], [m('orta boy (soyulmuş)', 150)], { aliases: ['meyve'] }),
  f('mandalina', 'Mandalina', 'meyve', [53, 0.8, 11.5, 0.3], [m('adet (soyulmuş)', 80)], { aliases: ['meyve'] }),
  f('kuru-kayisi', 'Kuru kayısı', 'kuruyemis', [240, 3.4, 55, 0.5], [m('adet', 8)], { aliases: ['kayisi', 'kuru meyve'] }),
  f('ceviz', 'Ceviz içi', 'kuruyemis', [654, 15, 7, 65], [m('adet (bütün iç)', 5), m('avuç', 30)], {
    aliases: ['kuruyemis'],
    allergens: ['sert_kabuklu'],
  }),
  f('findik', 'Fındık içi', 'kuruyemis', [628, 15, 7, 61], [m('adet', 1.5), m('avuç', 30)], {
    aliases: ['kuruyemis'],
    allergens: ['sert_kabuklu'],
  }),
  f('leblebi', 'Leblebi', 'kuruyemis', [370, 21, 58, 5.8], [m('avuç', 30)], { aliases: ['nohut', 'kuruyemis'] }),

  // Yağ ve soslar (ekler)
  f('zeytinyagi', 'Zeytinyağı', 'yag_sos', [884, 0, 0, 100], [m('tatlı kaşığı', 5), m('yemek kaşığı', 13)], { aliases: ['yag'], addon: true }),
  f('aycicek-yagi', 'Ayçiçek yağı', 'yag_sos', [884, 0, 0, 100], [m('tatlı kaşığı', 5), m('yemek kaşığı', 13)], { aliases: ['yag', 'sivi yag'], addon: true }),
  f('salca', 'Domates salçası', 'yag_sos', [82, 4.3, 15, 0.5], [m('yemek kaşığı', 16)], { aliases: ['sos'], addon: true }),
  f('ketcap', 'Ketçap', 'yag_sos', [101, 1, 27, 0.1], [m('yemek kaşığı', 15)], { aliases: ['sos', 'ketchup'], addon: true }),
  f('mayonez', 'Mayonez', 'yag_sos', [680, 1, 0.6, 75], [m('yemek kaşığı', 14)], { aliases: ['sos'], allergens: ['yumurta'], addon: true }),
  f('nar-eksisi', 'Nar ekşisi', 'yag_sos', [260, 0.5, 65, 0], [m('yemek kaşığı', 15)], { aliases: ['sos'], addon: true }),
];

export const CATALOG: Food[] = BASE.map((f) => localizeFood(f));

export const CATALOG_BY_ID = new Map(CATALOG.map((x) => [x.id, x]));

/** Öğün ekranındaki hızlı "ekler" listesi: yağ, sos, ekmek ve yan ürünler */
export const QUICK_ADDONS: { foodId: string; measureIndex: number; quantity: number }[] = [
  { foodId: 'zeytinyagi', measureIndex: 0, quantity: 1 },
  { foodId: 'tereyagi', measureIndex: 0, quantity: 1 },
  { foodId: 'beyaz-ekmek', measureIndex: 0, quantity: 1 },
  { foodId: 'yogurt', measureIndex: 1, quantity: 2 },
  { foodId: 'ayran', measureIndex: 0, quantity: 1 },
  { foodId: 'coban-salatasi', measureIndex: 0, quantity: 1 },
  { foodId: 'ketcap', measureIndex: 0, quantity: 1 },
  { foodId: 'mayonez', measureIndex: 0, quantity: 1 },
  { foodId: 'seker', measureIndex: 0, quantity: 1 },
];

export const CATEGORY_LABELS: Record<FoodCategory, string> = {
  kahvalti: t('Kahvaltılık'),
  corba: t('Çorba'),
  ana_yemek: 'Ana yemek',
  sebze: 'Sebze',
  tahil: t('Tahıl ve ekmek'),
  et_balik: t('Et, tavuk, balık'),
  hamur_isi: t('Hamur işi'),
  salata_meze: 'Salata ve meze',
  tatli: t('Tatlı'),
  meyve: 'Meyve',
  kuruyemis: t('Kuruyemiş'),
  icecek: t('İçecek'),
  yag_sos: t('Yağ ve sos'),
};

export const ALLERGEN_LABELS: Record<AllergenId, string> = {
  gluten: 'Gluten',
  sut: t('Süt'),
  yumurta: t('Yumurta'),
  sert_kabuklu: t('Sert kabuklu yemiş'),
  yer_fistigi: t('Yer fıstığı'),
  susam: t('Susam'),
  balik: t('Balık'),
  soya: t('Soya'),
};
