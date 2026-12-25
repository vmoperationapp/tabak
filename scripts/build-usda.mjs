// USDA FoodData Central (FNDDS / Survey Foods) verisinden ABD'de yaygın yemekleri seçip
// src/data/usda.json dosyasını üretir. Besin değerleri ve gramajlar kayıttan aynen alınır;
// burada yalnız seçim, ad çevirisi, kategori ve tipik alerjen bilgisi vardır.
//
// Veri kamu malıdır (CC0). Kaynak dosya depoya girmez; şuradan indirilir:
// https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip
// Kullanım: node scripts/build-usda.mjs <surveyDownload.json yolu>
import { readFile, writeFile } from 'node:fs/promises';

const src = process.argv[2];
if (!src) throw new Error('Kullanım: node scripts/build-usda.mjs <surveyDownload.json yolu>');
const RELEASE = '2024-10-31';

const G = 'gluten';
const S = 'sut';
const Y = 'yumurta';
const SOY = 'soya';
const CUP = ['1 cup', 'cup (240 ml)', 'cup'];
const TBSP = ['1 tablespoon', 'yemek kaşığı', 'tablespoon'];
const SANDWICH = ['1 sandwich, any size', 'adet', 'sandwich'];

// [FNDDS kodu, kimlik, Türkçe ad, İngilizce ad, kategori, ölçüler, { veg, a: alerjenler, al: aramada ek adlar }]
// Ölçü: [kayıttaki portionDescription, Türkçe etiket, İngilizce etiket]
const PICKS = [
  // Burger, sandviç, fast food
  [27510155, 'us-cheeseburger', 'Çizburger', 'Cheeseburger', 'ana_yemek', [['1 cheeseburger', 'adet', 'burger']], { a: [G, S], al: ['burger', 'cheeseburger'] }],
  [27510521, 'us-hamburger', 'Hamburger', 'Hamburger', 'ana_yemek', [['1 hamburger', 'adet', 'burger']], { a: [G], al: ['burger'] }],
  [27540146, 'us-tavuk-burger', 'Kızarmış tavuk burger', 'Fried chicken sandwich', 'ana_yemek', [['1 regular sandwich', 'adet', 'sandwich']], { a: [G, Y], al: ['chicken burger', 'tavuk sandvic'] }],
  [27540010, 'us-hindi-sandvic', 'Hindi sandviç', 'Turkey sandwich', 'ana_yemek', [['1 regular', 'adet', 'sandwich']], { a: [G], al: ['sandvic'] }],
  [27540123, 'us-club-sandvic', 'Kulüp sandviç', 'Club sandwich', 'ana_yemek', [SANDWICH], { a: [G, Y], al: ['club', 'sandvic'] }],
  [27550720, 'us-ton-sandvic', 'Ton balıklı sandviç', 'Tuna salad sandwich', 'ana_yemek', [['1 regular', 'adet', 'sandwich']], { a: [G, Y, 'balik'], al: ['tuna', 'sandvic'] }],
  [27520220, 'us-jambon-sandvic', 'Jambonlu peynirli sandviç', 'Ham and cheese sandwich', 'ana_yemek', [['1 regular', 'adet', 'sandwich']], { a: [G, S], al: ['ham', 'sandvic'] }],
  [27520610, 'us-blt', 'BLT sandviç (pastırma, marul, domates)', 'BLT sandwich', 'ana_yemek', [SANDWICH], { a: [G, Y], al: ['bacon', 'sandvic'] }],
  [14640100, 'us-peynirli-tost', 'Amerikan peynirli tost', 'Grilled cheese sandwich', 'ana_yemek', [['1 sandwich', 'adet', 'sandwich']], { veg: 1, a: [G, S], al: ['tost', 'grilled cheese'] }],
  [42302010, 'us-pbj', 'Fıstık ezmeli reçelli sandviç', 'Peanut butter and jelly sandwich', 'ana_yemek', [['1 sandwich', 'adet', 'sandwich']], { veg: 1, a: [G, 'yer_fistigi'], al: ['pbj', 'pb&j'] }],
  [27560300, 'us-corn-dog', 'Corn dog (mısır unlu sosis)', 'Corn dog', 'ana_yemek', [['1 regular', 'adet', 'corn dog']], { a: [G, S, Y] }],
  [24198729, 'us-nugget', 'Tavuk nugget', 'Chicken nuggets', 'et_balik', [['1 nugget', 'adet', 'nugget']], { a: [G], al: ['nugget'] }],
  [75415022, 'us-sogan-halkasi', 'Soğan halkası', 'Onion rings', 'sebze', [['1 ring', 'adet', 'ring'], ['1 fast food order', 'porsiyon', 'order']], { veg: 1, a: [G, S], al: ['onion rings'] }],

  // Pizza, makarna, Meksika mutfağı
  [58106225, 'us-peynirli-pizza', 'Peynirli pizza (orta kalın hamur)', 'Cheese pizza, medium crust', 'hamur_isi', [['1 piece, large pizza', 'dilim (büyük pizza)', 'slice (large pizza)'], ['1 medium pizza (11-12" diameter)', 'orta boy pizza', 'medium pizza']], { veg: 1, a: [G, S], al: ['margarita', 'margherita'] }],
  [58106514, 'us-pepperoni-pizza', 'Pepperonili pizza (dondurulmuş)', 'Pepperoni pizza, frozen', 'hamur_isi', [['1 piece, NFS', 'dilim', 'slice']], { a: [G, S], al: ['sucuklu pizza', 'pepperoni'] }],
  [58145110, 'us-mac-cheese', 'Peynirli makarna', 'Macaroni and cheese', 'tahil', [CUP], { veg: 1, a: [G, S], al: ['mac and cheese', 'macaroni'] }],
  [58146222, 'us-domatesli-makarna', 'Domates soslu makarna', 'Pasta with tomato sauce', 'tahil', [CUP], { veg: 1, a: [G], al: ['spagetti', 'spaghetti'] }],
  [58130011, 'us-lazanya', 'Kıymalı lazanya', 'Lasagna with meat', 'ana_yemek', [CUP], { a: [G, S], al: ['lasagna'] }],
  [58102000, 'us-taco', 'Taco', 'Taco', 'ana_yemek', [['1 small/regular', 'adet', 'taco']], { a: [S], al: ['tako'] }],
  [58102300, 'us-burrito', 'Burrito', 'Burrito', 'ana_yemek', [['1 small/regular', 'adet', 'burrito']], { a: [G, S], al: ['durum'] }],
  [58104700, 'us-quesadilla', 'Quesadilla', 'Quesadilla', 'ana_yemek', [['1 half circle', 'yarım', 'half']], { a: [G, S] }],
  [58104105, 'us-nachos', 'Nachos', 'Nachos', 'ana_yemek', [['1 order', 'porsiyon', 'order']], { a: [S, G], al: ['nacho'] }],
  [58102800, 'us-enchilada', 'Enchilada', 'Enchilada', 'ana_yemek', [['1 enchilada, any size', 'adet', 'enchilada']], { a: [S] }],
  [63409010, 'us-guacamole', 'Guacamole (avokado ezmesi)', 'Guacamole', 'salata_meze', [TBSP], { veg: 1, al: ['avokado'] }],
  [54401075, 'us-tortilla-cipsi', 'Tortilla cipsi', 'Tortilla chips', 'tahil', [CUP], { veg: 1, al: ['cips'] }],

  // Kahvaltı
  [55100005, 'us-pancake', 'Pancake', 'Pancakes', 'hamur_isi', [['1 large pancake', 'büyük boy', 'large pancake']], { veg: 1, a: [G, S, Y], al: ['pankek', 'krep'] }],
  [55200010, 'us-waffle', 'Waffle (sade)', 'Waffle', 'hamur_isi', [['1 medium waffle', 'orta boy', 'medium waffle']], { veg: 1, a: [G, S, Y] }],
  [55300010, 'us-yumurtali-ekmek', 'Yumurtalı ekmek (French toast)', 'French toast', 'hamur_isi', [['1 slice, any size', 'dilim', 'slice']], { veg: 1, a: [G, S, Y], al: ['french toast'] }],
  [51180010, 'us-bagel', 'Bagel', 'Bagel', 'tahil', [['1 regular', 'adet', 'bagel']], { veg: 1, a: [G, 'susam'] }],
  [56202960, 'us-yulaf-lapasi', 'Pişmiş yulaf lapası', 'Cooked oatmeal', 'tahil', [['1 cup, cooked', 'cup (240 ml)', 'cup']], { veg: 1, a: [G, S], al: ['oatmeal', 'porridge'] }],
  [32129990, 'us-cirpilmis-yumurta', 'Çırpılmış yumurta / omlet', 'Scrambled eggs / omelet', 'kahvalti', [['1 egg', 'yumurta', 'egg']], { veg: 1, a: [Y, S], al: ['omlet', 'scrambled eggs'] }],
  [32101500, 'us-egg-benedict', 'Egg Benedict', 'Eggs Benedict', 'kahvalti', [['1 egg', 'adet', 'egg']], { a: [G, S, Y] }],
  [22601000, 'us-bacon', 'Domuz pastırması (bacon)', 'Bacon, cooked', 'et_balik', [['1 medium slice (yield after cooking)', 'dilim', 'slice']], { al: ['bacon'] }],
  [25221405, 'us-domuz-sosisi', 'Domuz sosisi (kahvaltılık)', 'Pork sausage', 'et_balik', [['1 patty', 'adet', 'patty']], { al: ['sausage'] }],
  [58128000, 'us-biscuit-gravy', 'Biscuit ve et suyu sosu', 'Biscuits and gravy', 'hamur_isi', [['1 biscuit with gravy', 'adet', 'biscuit']], { a: [G, S] }],
  [57227000, 'us-granola', 'Granola', 'Granola', 'tahil', [CUP], { veg: 1, a: [G, 'sert_kabuklu'] }],
  [53712100, 'us-tahil-bari', 'Tahıl / granola barı', 'Cereal or granola bar', 'tahil', [['1 bar', 'adet', 'bar']], { veg: 1, a: [G, 'sert_kabuklu', 'yer_fistigi', S, SOY], al: ['granola bar'] }],
  [11411400, 'us-yunan-yogurdu', 'Süzme (Yunan tipi) yoğurt', 'Greek yogurt, whole milk', 'kahvalti', [['1 5.3 oz container', 'kap (150 g)', '5.3 oz container']], { veg: 1, a: [S], al: ['greek yogurt', 'suzme yogurt'] }],
  [42202000, 'us-fistik-ezmesi', 'Fıstık ezmesi', 'Peanut butter', 'kahvalti', [TBSP], { veg: 1, a: ['yer_fistigi'], al: ['peanut butter'] }],

  // Et, tavuk, balık
  [24127200, 'us-kizarmis-tavuk-gogsu', 'Kızarmış tavuk göğsü (kaplamalı)', 'Fried chicken breast, coated', 'et_balik', [['1 medium breast', 'orta boy', 'medium breast']], { a: [G, Y], al: ['fried chicken', 'citir tavuk'] }],
  [24147300, 'us-kizarmis-but', 'Kızarmış tavuk baget (kaplamalı)', 'Fried chicken drumstick, coated', 'et_balik', [['1 medium drumstick', 'orta boy', 'medium drumstick']], { a: [G, Y], al: ['drumstick', 'but'] }],
  [27146011, 'us-barbeku-tavuk', 'Barbekü soslu tavuk', 'Barbecue chicken', 'et_balik', [CUP], { al: ['bbq'] }],
  [21101000, 'us-biftek', 'Biftek', 'Beef steak', 'et_balik', [['1 regular', 'orta boy', 'regular steak']], { al: ['steak', 'bonfile'] }],
  [22701000, 'us-domuz-kaburga', 'Domuz kaburga', 'Pork ribs', 'et_balik', [['1 rib (yield after cooking, bone removed)', 'adet', 'rib']], { al: ['ribs'] }],
  [27214100, 'us-meatloaf', 'Rulo köfte (dana)', 'Meat loaf, beef', 'et_balik', [['1 medium slice', 'dilim', 'slice']], { a: [G, Y, S], al: ['meatloaf', 'dalyan kofte'] }],
  [26137120, 'us-somon', 'Fırında somon', 'Baked salmon', 'et_balik', [['1 small/regular fillet', 'fileto', 'fillet']], { a: ['balik', S], al: ['salmon'] }],
  [24201130, 'us-hindi', 'Fırında hindi (beyaz et)', 'Roast turkey, light meat', 'et_balik', [['1 medium slice', 'dilim', 'slice']], { al: ['turkey'] }],

  // Asya mutfağı
  [58150310, 'us-kizarmis-pirinc', 'Kızarmış pirinç', 'Fried rice', 'tahil', [CUP], { a: [Y, SOY, G], al: ['fried rice', 'cin pilavi'] }],
  [58136110, 'us-lo-mein', 'Lo mein (sebzeli erişte)', 'Lo mein', 'tahil', [CUP], { a: [G, SOY, Y], al: ['noodle', 'eriste'] }],
  [27146350, 'us-portakalli-tavuk', 'Portakallı tavuk', 'Orange chicken', 'et_balik', [CUP], { a: [G, SOY] }],
  [58110120, 'us-egg-roll', 'Karidesli Çin böreği', 'Egg roll with shrimp', 'hamur_isi', [['1 egg roll', 'adet', 'egg roll']], { a: [G, Y, SOY], al: ['cin boregi'], note: 'Kabuklu deniz ürünü içerir.' }],
  [58407034, 'us-ramen', 'Ramen', 'Ramen bowl', 'corba', [CUP], { a: [G, SOY, Y, 'balik'], al: ['noodle'] }],
  [58151100, 'us-sushi', 'Sushi', 'Sushi', 'et_balik', [['1 piece', 'parça', 'piece']], { a: ['balik', SOY, G, Y], al: ['susi'] }],

  // Çorba, garnitür, salata
  [58403040, 'us-tavuk-eriste-corbasi', 'Tavuklu erişte çorbası', 'Chicken noodle soup', 'corba', [CUP], { a: [G, Y], al: ['tavuk corbasi'] }],
  [28355110, 'us-clam-chowder', 'Midyeli kremalı çorba', 'New England clam chowder', 'corba', [CUP], { a: [G, S], al: ['clam chowder'], note: 'Kabuklu deniz ürünü içerir.' }],
  [27111420, 'us-chili', 'Etli chili', 'Chili with meat', 'ana_yemek', [CUP], { al: ['meksika fasulyesi'] }],
  [71501000, 'us-patates-puresi', 'Patates püresi', 'Mashed potatoes', 'sebze', [CUP], { veg: 1, a: [S], al: ['pure', 'mashed'] }],
  [71100100, 'us-firin-patates', 'Fırında bütün patates', 'Baked potato', 'sebze', [['1 medium', 'orta boy', 'medium potato']], { veg: 1, al: ['kumpir', 'baked potato'] }],
  [73403010, 'us-tatli-patates', 'Fırında tatlı patates', 'Baked sweet potato', 'sebze', [['1 medium', 'orta boy', 'medium']], { veg: 1, al: ['sweet potato'] }],
  [71603010, 'us-patates-salatasi', 'Mayonezli patates salatası', 'Potato salad with mayonnaise', 'salata_meze', [CUP], { veg: 1, a: [Y] }],
  [75141000, 'us-coleslaw', 'Lahana salatası (coleslaw)', 'Coleslaw', 'salata_meze', [CUP], { veg: 1, a: [Y], al: ['lahana'] }],
  [72116150, 'us-sezar-salata', 'Sezar salata (sossuz)', 'Caesar salad, no dressing', 'salata_meze', [CUP], { a: [G, S], al: ['caesar'], note: 'Sos ayrıca eklenmelidir.' }],
  [41201010, 'us-baked-beans', 'Tatlı soslu fırın fasulye', 'Baked beans', 'ana_yemek', [CUP], { al: ['baked beans'] }],
  [51182010, 'us-stuffing', 'Ekmek içi (stuffing)', 'Bread stuffing', 'tahil', [['1 cup, NFS', 'cup (240 ml)', 'cup']], { a: [G], al: ['stuffing'] }],
  [52201000, 'us-misir-ekmegi', 'Amerikan mısır ekmeği', 'Cornbread', 'tahil', [['1 piece', 'dilim', 'piece']], { veg: 1, a: [G, S, Y], al: ['cornbread'] }],
  [56205008, 'us-beyaz-pirinc', 'Haşlanmış beyaz pirinç (yağsız)', 'White rice, cooked', 'tahil', [['1 cup, cooked', 'cup (240 ml)', 'cup']], { veg: 1, al: ['pilav', 'rice'] }],
  [56205018, 'us-esmer-pirinc', 'Haşlanmış esmer pirinç (yağsız)', 'Brown rice, cooked', 'tahil', [['1 cup, cooked', 'cup (240 ml)', 'cup']], { veg: 1, al: ['pilav', 'brown rice'] }],

  // Peynir, sos
  [14104100, 'us-cheddar', 'Çedar peyniri', 'Cheddar cheese', 'kahvalti', [['1 slice', 'dilim', 'slice']], { veg: 1, a: [S], al: ['cheddar', 'peynir'] }],
  [14410110, 'us-amerikan-peyniri', 'Amerikan dilim peynir', 'American cheese', 'kahvalti', [['1 slice', 'dilim', 'slice']], { veg: 1, a: [S], al: ['eritme peynir'] }],
  [83113500, 'us-ranch', 'Ranch sos', 'Ranch dressing', 'yag_sos', [TBSP], { veg: 1, a: [S, Y], al: ['sos'], addon: 1 }],
  [74406010, 'us-barbeku-sos', 'Barbekü sos', 'Barbecue sauce', 'yag_sos', [TBSP], { veg: 1, al: ['bbq', 'sos'], addon: 1 }],

  // Tatlı, atıştırmalık
  [53520000, 'us-donut', 'Donut', 'Doughnut', 'tatli', [['1 doughnut', 'adet', 'doughnut']], { veg: 1, a: [G, S, Y, SOY], al: ['doughnut'] }],
  [52301000, 'us-muffin', 'Muffin', 'Muffin', 'tatli', [['1 medium', 'orta boy', 'medium muffin']], { veg: 1, a: [G, S, Y, SOY] }],
  [53206000, 'us-cikolatali-kurabiye', 'Damla çikolatalı kurabiye', 'Chocolate chip cookie', 'tatli', [['1 medium cookie', 'orta boy', 'medium cookie']], { veg: 1, a: [G, S, Y, SOY], al: ['cookie'] }],
  [53204000, 'us-brownie', 'Brownie', 'Brownie', 'tatli', [['1 medium', 'orta boy', 'medium brownie']], { veg: 1, a: [G, S, Y, SOY] }],
  [53301000, 'us-elmali-turta', 'Elmalı turta', 'Apple pie', 'tatli', [['1 regular slice', 'dilim', 'slice']], { veg: 1, a: [G, S], al: ['apple pie', 'tart'] }],
  [53104500, 'us-cheesecake', 'Cheesecake', 'Cheesecake', 'tatli', [['1 piece/slice, any size', 'dilim', 'slice']], { veg: 1, a: [G, S, Y] }],
  [13110100, 'us-vanilyali-dondurma', 'Vanilyalı dondurma', 'Vanilla ice cream', 'tatli', [['1 scoop', 'top', 'scoop']], { veg: 1, a: [S], al: ['ice cream'] }],
  [54403051, 'us-patlamis-misir', 'Mikrodalga patlamış mısır', 'Microwave popcorn', 'tahil', [['1 regular microwave bag', 'paket', 'bag']], { veg: 1, a: [S], al: ['popcorn'] }],
  [71200010, 'us-patates-cipsi', 'Patates cipsi', 'Potato chips', 'sebze', [['1 medium single serving bag', 'paket (57 g)', 'single-serving bag'], CUP], { veg: 1, al: ['cips', 'chips'] }],
  [42500000, 'us-trail-mix', 'Karışık kuruyemiş ve kuru meyve', 'Trail mix', 'kuruyemis', [['1 package', 'paket (50 g)', 'package']], { veg: 1, a: ['sert_kabuklu', 'yer_fistigi'] }],
  [42100100, 'us-badem', 'Badem', 'Almonds', 'kuruyemis', [['1 nut', 'adet', 'almond'], ['1 oz', 'avuç (28 g)', 'ounce']], { veg: 1, a: ['sert_kabuklu'], al: ['almond'] }],

  // Meyve, içecek
  [63105010, 'us-avokado', 'Avokado', 'Avocado', 'meyve', [['1 slice', 'dilim', 'slice']], { veg: 1, al: ['avocado'] }],
  [63203010, 'us-yaban-mersini', 'Yaban mersini', 'Blueberries', 'meyve', [CUP], { veg: 1, al: ['blueberry'] }],
  [63223020, 'us-cilek', 'Çilek', 'Strawberries', 'meyve', [['1 fruit', 'adet', 'strawberry'], CUP], { veg: 1, al: ['strawberry'] }],
  [92101900, 'us-latte', 'Latte', 'Latte', 'icecek', [['1 medium', 'orta boy (480 g)', 'medium'], ['1 cup (8 fl oz)', 'küçük boy (240 g)', 'cup (8 fl oz)']], { veg: 1, a: [S], al: ['kahve', 'sutlu kahve'] }],
  [11541110, 'us-milkshake', 'Çikolatalı milkshake (ev yapımı)', 'Chocolate milkshake, homemade', 'icecek', [['1 milkshake (10 fl oz)', 'bardak (300 ml)', 'milkshake']], { veg: 1, a: [S], al: ['milkshake'] }],
  [11553100, 'us-smoothie', 'Meyveli smoothie', 'Fruit smoothie', 'icecek', [CUP], { veg: 1, a: [S] }],
];

const NUTRIENT = { kcal: '208', protein: '203', carb: '205', fat: '204', fiber: '291' };
const r1 = (n) => Math.round(n * 10) / 10;

const raw = JSON.parse(await readFile(src, 'utf8'));
const byCode = new Map(raw.SurveyFoods.map((f) => [String(f.foodCode), f]));
const problems = [];
const foods = [];

// Alerjen denetimi: malzemeler (iç içe tarifler dahil) açılır; kaynakta görünen alerjen seçimde
// işaretli değilse betik durur. Yanlış alarm için yemeğe { ok: ['alerjen'] } yazılır.
const ALLERGEN_WORDS = {
  gluten: /\b(wheat|bread|pasta|macaroni|spaghetti|noodles?|cracker|bun|roll|biscuit|barley|semolina)\b|\bflour\b(?!.*(corn|rice|tortilla, corn))/i,
  sut: /\b(milk|cheese|butter|cream|yogurt|whey)\b/i,
  yumurta: /\beggs?\b/i,
  sert_kabuklu: /\b(almonds?|walnuts?|pecans?|cashews?|hazelnuts?|pistachios?)\b/i,
  yer_fistigi: /\bpeanuts?\b/i,
  susam: /\bsesame\b/i,
  balik: /\b(fish|salmon|tuna|anchov\w*|cod|surimi)\b/i,
  soya: /\b(soy sauce|soybeans?(?!,? oil)|tofu)\b/i,
};
// Tam rafine soya yağı AB ve ABD etiket kurallarında alerjen sayılmaz
const NOT_ALLERGEN = /oil, soybean|soybean oil|peanut butter|cocoa butter|coconut milk|almond milk|cream of tartar|egg ?plant|without|not included|cornbread|corn bread|rice noodle|corn flour|rice flour|butter, no|nondairy/i;
function ingredients(f, seen = new Set()) {
  return (f.inputFoods ?? []).flatMap((i) => {
    const text = i.ingredientDescription ?? i.foodDescription ?? '';
    const code = String(i.ingredientCode ?? '');
    const nested = byCode.get(code);
    if (!nested || seen.has(code)) return [text];
    seen.add(code);
    return [text, ...ingredients(nested, seen)];
  });
}
function checkAllergens(id, f, marked, ok) {
  const list = ingredients(f).filter((x) => !NOT_ALLERGEN.test(x));
  for (const [a, re] of Object.entries(ALLERGEN_WORDS)) {
    if (marked.includes(a) || ok.includes(a)) continue;
    const hit = list.find((x) => re.test(x));
    if (hit) problems.push(`${id}: "${a}" işaretli değil ama malzemede var: ${hit}`);
  }
}

for (const [code, id, name, nameEn, category, measures, o = {}] of PICKS) {
  const f = byCode.get(String(code));
  if (!f) {
    problems.push(`${id}: ${code} kodu veri dosyasında yok`);
    continue;
  }
  const amount = (key) => f.foodNutrients.find((n) => String(n.nutrient.number) === NUTRIENT[key])?.amount;
  const v = Object.fromEntries(Object.keys(NUTRIENT).map((k) => [k, amount(k)]));
  const absent = Object.keys(v).filter((k) => typeof v[k] !== 'number');
  if (absent.length) problems.push(`${id}: eksik besin değeri (${absent.join(', ')})`);

  checkAllergens(id, f, o.a ?? [], o.ok ?? []);

  const outMeasures = [];
  for (const [desc, label, labelEn] of measures) {
    const p = f.foodPortions.find((x) => x.portionDescription === desc);
    if (!p) {
      const available = f.foodPortions.map((x) => `${x.portionDescription}=${x.gramWeight}`).join(' | ');
      problems.push(`${id}: "${desc}" ölçüsü yok. Var olanlar: ${available}`);
      continue;
    }
    outMeasures.push({ label, labelEn, grams: p.gramWeight });
  }

  foods.push({
    id,
    name,
    nameEn,
    category,
    // USDA karbonhidratı lif dahildir; katalogla aynı olsun diye lif çıkarılır
    per100: { kcal: Math.round(v.kcal), protein: r1(v.protein), carb: r1(Math.max(0, v.carb - v.fiber)), fat: r1(v.fat) },
    measures: outMeasures,
    ...(o.al ? { aliases: o.al } : {}),
    ...(o.a?.length ? { allergens: o.a } : {}),
    vegetarian: !!o.veg,
    ...(o.addon ? { addon: true } : {}),
    ...(o.note ? { note: o.note } : {}),
    fdcId: f.fdcId,
  });
}

const ids = new Set(foods.map((f) => f.id));
if (ids.size !== foods.length) problems.push('Yinelenen kimlik var');
if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} sorun; dosya yazılmadı.`);
  process.exit(1);
}
await writeFile('src/data/usda.json', `${JSON.stringify({ source: 'USDA FoodData Central, FNDDS', release: RELEASE, foods }, null, 1)}\n`);
console.log(`${foods.length} yemek yazıldı → src/data/usda.json`);
