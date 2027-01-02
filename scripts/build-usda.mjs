// USDA FoodData Central (FNDDS / Survey Foods) verisinden ABD'de yaygın yemekleri ve dünya mutfağını seçip
// src/data/usda.json dosyasını üretir. Besin değerleri ve gramajlar kayıttan aynen alınır;
// burada yalnız seçim, ad çevirisi, kategori ve tipik alerjen bilgisi vardır.
//
// Veri kamu malıdır (CC0). Kaynak dosya depoya girmez; şuradan indirilir:
// https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip
// Kaydı tutarsız olan tek yemek (falafel) SR Legacy'den alınır:
// https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_json_2018-04.zip
// Kullanım: node scripts/build-usda.mjs <surveyDownload.json> <sr_legacy.json>
import { ingredientsOf, isPork, MEAT, NOT_MEAT, PORK, SEA } from './usda-diet.mjs';
import { readFile, writeFile } from 'node:fs/promises';

const [src, srSrc] = process.argv.slice(2);
if (!src || !srSrc) throw new Error('Kullanım: node scripts/build-usda.mjs <surveyDownload.json> <sr_legacy.json>');
const RELEASE = '2024-10-31';

const G = 'gluten';
const S = 'sut';
const Y = 'yumurta';
const SOY = 'soya';
const CUP = ['1 cup', 'cup (240 ml)', 'cup'];
const TBSP = ['1 tablespoon', 'yemek kaşığı', 'tablespoon'];
const SANDWICH = ['1 sandwich, any size', 'adet', 'sandwich'];

const SHELL = 'Kabuklu deniz ürünü içerir.';

// Alerjenler temkinlidir: burger ekmeğinde susam ve süt, burger sosunda yumurta, sezar sosunda ançüez sık görüldüğü için kaynakta yazmasa da işaretlenir.

// [FNDDS kodu, kimlik, Türkçe ad, İngilizce ad, kategori, ölçüler, { veg, a: alerjenler, al: aramada ek adlar }]
// Ölçü: [kayıttaki portionDescription, Türkçe etiket, İngilizce etiket]. 'sr:<no>' SR Legacy kaydıdır; orada lif yoksa { fiber } verilir.
const PICKS = [
  // Burger, sandviç, fast food
  [27510155, 'us-cheeseburger', 'Çizburger', 'Cheeseburger', 'ana_yemek', [['1 cheeseburger', 'adet', 'burger']], { a: [G, S, Y, 'susam'], al: ['burger', 'cheeseburger'] }],
  [27510521, 'us-hamburger', 'Hamburger', 'Hamburger', 'ana_yemek', [['1 hamburger', 'adet', 'burger']], { a: [G, S, Y, 'susam'], al: ['burger'] }],
  [27540146, 'us-tavuk-burger', 'Kızarmış tavuk burger', 'Fried chicken sandwich', 'ana_yemek', [['1 regular sandwich', 'adet', 'sandwich']], { a: [G, S, Y, 'susam'], al: ['chicken burger', 'tavuk sandvic'] }],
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
  [58106514, 'us-pepperoni-pizza', 'Pepperonili pizza (dondurulmuş)', 'Pepperoni pizza, frozen', 'hamur_isi', [['1 piece, NFS', 'dilim', 'slice']], { a: [G, S], al: ['pepperoni'] }],
  [58145110, 'us-mac-cheese', 'Peynirli makarna', 'Macaroni and cheese', 'tahil', [CUP], { veg: 1, a: [G, S], al: ['mac and cheese', 'macaroni'] }],
  [58146222, 'us-domatesli-makarna', 'Domates soslu makarna', 'Pasta with tomato sauce', 'tahil', [CUP], { veg: 1, a: [G], al: ['spagetti', 'spaghetti'] }],
  [58130011, 'us-lazanya', 'Kıymalı lazanya', 'Lasagna with meat', 'ana_yemek', [CUP], { a: [G, S], al: ['lasagna'] }],
  [58102000, 'us-taco', 'Taco', 'Taco', 'ana_yemek', [['1 small/regular', 'adet', 'taco']], { a: [S], al: ['tako'] }],
  [58102300, 'us-burrito', 'Burrito', 'Burrito', 'ana_yemek', [['1 small/regular', 'adet', 'burrito']], { a: [G, S], al: ['durum'] }],
  [58104700, 'us-quesadilla', 'Quesadilla', 'Quesadilla', 'ana_yemek', [['1 half circle', 'yarım', 'half']], { a: [G, S] }],
  [58104105, 'us-nachos', 'Nachos', 'Nachos', 'ana_yemek', [['1 order', 'porsiyon', 'order']], { a: [S, G], al: ['nacho'] }],
  [58102800, 'us-enchilada', 'Enchilada', 'Enchilada', 'ana_yemek', [['1 enchilada, any size', 'adet', 'enchilada']], { a: [S] }],
  [63409010, 'us-guacamole', 'Guacamole (avokado ezmesi)', 'Guacamole', 'salata_meze', [TBSP], { veg: 1, al: ['avokado'] }],
  [54401075, 'us-tortilla-cipsi', 'Tortilla cipsi', 'Tortilla chips', 'tahil', [CUP, ['1 chip', 'adet', 'chip']], { veg: 1, al: ['cips'] }],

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
  [26137120, 'us-somon', 'Fırında somon', 'Baked salmon', 'et_balik', [['1 small/regular fillet', 'fileto', 'fillet']], { a: ['balik', S], al: ['salmon', 'izgara somon', 'grilled salmon'] }],
  [24201130, 'us-hindi', 'Fırında hindi (beyaz et)', 'Roast turkey, light meat', 'et_balik', [['1 medium slice', 'dilim', 'slice']], { al: ['turkey', 'hindi gogsu', 'turkey breast'] }],

  // Asya mutfağı
  [58150310, 'us-kizarmis-pirinc', 'Kızarmış pirinç', 'Fried rice', 'tahil', [CUP], { a: [Y, SOY, G], al: ['fried rice', 'cin pilavi'] }],
  [58136110, 'us-lo-mein', 'Lo mein (sebzeli erişte)', 'Lo mein', 'tahil', [CUP], { a: [G, SOY, Y], al: ['noodle', 'eriste'] }],
  [27146350, 'us-portakalli-tavuk', 'Portakallı tavuk', 'Orange chicken', 'et_balik', [CUP], { a: [G, SOY] }],
  [58110120, 'us-egg-roll', 'Karidesli Çin böreği', 'Egg roll with shrimp', 'hamur_isi', [['1 egg roll', 'adet', 'egg roll']], { a: [G, Y, SOY], al: ['cin boregi', 'egg roll'], note: 'Kabuklu deniz ürünü içerir.' }],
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
  [72116150, 'us-sezar-salata', 'Sezar salata (sossuz)', 'Caesar salad, no dressing', 'salata_meze', [CUP], { a: [G, S, 'balik'], al: ['caesar'], note: 'Sos ayrıca eklenmelidir.' }],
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
  [71200010, 'us-patates-cipsi', 'Patates cipsi', 'Potato chips', 'sebze', [['1 medium single serving bag', 'paket (57 g)', 'single-serving bag'], CUP, ['1 chip', 'adet', 'chip']], { veg: 1, al: ['cips', 'chips'] }],
  [42500000, 'us-trail-mix', 'Karışık kuruyemiş ve kuru meyve', 'Trail mix', 'kuruyemis', [['1 package', 'paket (50 g)', 'package']], { veg: 1, a: ['sert_kabuklu', 'yer_fistigi'] }],
  [42100100, 'us-badem', 'Badem', 'Almonds', 'kuruyemis', [['1 nut', 'adet', 'almond'], ['1 oz', 'avuç (28 g)', 'ounce']], { veg: 1, a: ['sert_kabuklu'], al: ['almond'] }],

  // Meyve, içecek
  [63105010, 'us-avokado', 'Avokado', 'Avocado', 'meyve', [['1 slice', 'dilim', 'slice']], { veg: 1, al: ['avocado'] }],
  [63203010, 'us-yaban-mersini', 'Yaban mersini', 'Blueberries', 'meyve', [CUP, ['1 berry', 'adet', 'berry']], { veg: 1, al: ['blueberry'] }],
  [63223020, 'us-cilek', 'Çilek', 'Strawberries', 'meyve', [['1 fruit', 'adet', 'strawberry'], CUP], { veg: 1, al: ['strawberry'] }],
  [92101900, 'us-latte', 'Latte', 'Latte', 'icecek', [['1 medium', 'orta boy (480 g)', 'medium'], ['1 cup (8 fl oz)', 'küçük boy (240 g)', 'cup (8 fl oz)']], { veg: 1, a: [S], al: ['kahve', 'sutlu kahve'] }],
  [11541110, 'us-milkshake', 'Çikolatalı milkshake (ev yapımı)', 'Chocolate milkshake, homemade', 'icecek', [['1 milkshake (10 fl oz)', 'bardak (300 ml)', 'milkshake']], { veg: 1, a: [S], al: ['milkshake'] }],
  [11553100, 'us-smoothie', 'Meyveli smoothie', 'Fruit smoothie', 'icecek', [CUP], { veg: 1, a: [S] }],

  // Dünya mutfağı. Domuz eti USDA tarifinde varsa adda yazar.
  // İtalya
  [58122220, 'dy-gnocchi', 'Gnocchi (patatesli makarna)', 'Potato gnocchi', 'tahil', [CUP, ['1 piece', 'adet', 'piece']], { veg: 1, a: [G, S, Y], al: ['nyoki'] }],
  [58131520, 'dy-ravioli', 'Peynirli ravioli (domates soslu)', 'Cheese ravioli with tomato sauce', 'tahil', [CUP, ['1 piece', 'adet', 'piece']], { a: [G, S, Y], al: ['ravyoli'] }],
  [58146322, 'dy-bolonez', 'Bolonez makarna (kıymalı domates soslu)', 'Pasta with meat sauce', 'ana_yemek', [CUP], { a: [G], al: ['bolognese', 'spagetti', 'kiymali makarna'] }],
  [58146382, 'dy-kremali-makarna', 'Kremalı makarna', 'Pasta with cream sauce', 'tahil', [CUP], { a: [G, S, Y], al: ['alfredo', 'carbonara', 'spagetti'] }],
  [75651000, 'dy-minestrone', 'Minestrone (İtalyan sebze çorbası)', 'Minestrone soup', 'corba', [CUP], { a: [G], al: ['sebze corbasi'] }],
  [51136000, 'dy-bruschetta', 'Bruschetta (domatesli kızarmış ekmek)', 'Bruschetta', 'hamur_isi', [['1 medium or regular slice', 'dilim', 'slice']], { veg: 1, a: [G], al: ['brusketta'] }],
  [58108010, 'dy-calzone', 'Calzone (kapalı pizza, domuz sosisli)', 'Calzone with sausage and cheese', 'hamur_isi', [['1 Calizza', 'küçük boy', 'small'], ['1 calzone or stromboli', 'büyük boy', 'large']], { a: [G, S, Y], al: ['kapali pizza'] }],
  [13252600, 'dy-tiramisu', 'Tiramisu', 'Tiramisu', 'tatli', [['1 piece', 'dilim', 'piece']], { a: [G, S, Y] }],

  // Japonya, Çin
  [75440200, 'dy-tempura', 'Sebze tempura', 'Vegetable tempura', 'sebze', [CUP, ['1 piece', 'parça', 'piece']], { veg: 1, a: [G, Y] }],
  [41601070, 'dy-miso', 'Miso çorbası', 'Miso soup', 'corba', [CUP], { a: [SOY, 'balik'] }],
  [27145000, 'dy-teriyaki', 'Teriyaki soslu tavuk', 'Chicken teriyaki', 'et_balik', [CUP, ['1 chicken thigh with sauce', 'but', 'thigh']], { a: [SOY, G] }],
  [41420020, 'dy-edamame', 'Edamame (haşlanmış taze soya)', 'Edamame, cooked', 'sebze', [['1 cup', 'cup (ayıklanmış)', 'cup, shelled'], ['1 pod, yields', 'bakla', 'pod']], { veg: 1, a: [SOY, S], al: ['soya fasulyesi'] }],
  [58112510, 'dy-cin-mantisi', 'Çin mantısı (buharda, domuz etli)', 'Steamed dumplings with pork', 'hamur_isi', [['1 item, any size', 'adet', 'dumpling']], { a: [G, SOY, 'susam', Y], al: ['dumpling', 'gyoza', 'dim sum'] }],
  [58408010, 'dy-wonton-corbasi', 'Wonton çorbası (domuz etli)', 'Wonton soup with pork', 'corba', [CUP], { a: [G, SOY, 'susam', Y] }],
  [58123110, 'dy-bao', 'Bao (buharda çörek, domuz etli)', 'Bao bun with pork', 'hamur_isi', [['1 item, any size', 'adet', 'bun']], { a: [G, SOY, 'susam'], al: ['baozi'] }],
  [27445220, 'dy-kung-pao', 'Kung pao tavuk', 'Kung pao chicken', 'et_balik', [CUP], { a: ['yer_fistigi', SOY, G], al: ['cin tavugu'] }],
  [27415110, 'dy-brokolili-dana', 'Brokolili dana (soya soslu)', 'Beef and broccoli', 'ana_yemek', [CUP], { a: [SOY, G], al: ['cin usulu et'] }],

  // Hindistan
  [27146150, 'dy-tavuk-kori', 'Körili tavuk', 'Chicken curry', 'et_balik', [CUP], { a: [S], al: ['kori', 'curry'] }],
  [58124500, 'dy-samosa', 'Samosa (patatesli)', 'Samosa', 'hamur_isi', [['1 regular/large', 'büyük boy', 'large'], ['1 small/individual', 'küçük boy', 'small']], { veg: 1, a: [G, S], al: ['hint boregi'] }],
  [51108100, 'dy-naan', 'Naan (Hint pidesi)', 'Naan bread', 'tahil', [['1 Naan (10" dia)', 'adet', 'naan'], ['1 piece (1/4 of 10" dia)', 'çeyrek', 'quarter']], { veg: 1, a: [G, S, Y], al: ['nan', 'pide'] }],
  [72125310, 'dy-palak-paneer', 'Palak paneer (peynirli ıspanak)', 'Palak paneer', 'ana_yemek', [CUP], { veg: 1, a: [S], al: ['ispanak'] }],
  [27243100, 'dy-biryani', 'Tavuklu biryani', 'Chicken biryani', 'ana_yemek', [CUP], { a: [S], al: ['biryani', 'hint pilavi'] }],
  [41305050, 'dy-dal', 'Dal (Hint mercimeği)', 'Dal', 'corba', [CUP], { veg: 1, a: [S], al: ['mercimek', 'daal'] }],
  [58174100, 'dy-dosa', 'Dosa (içi sebzeli)', 'Dosa with filling', 'hamur_isi', [['1 small', 'küçük boy', 'small'], ['1 medium', 'orta boy', 'medium']], { veg: 1 }],
  [55702000, 'dy-idli', 'Idli (buharda pirinç keki)', 'Idli', 'tahil', [['1 item', 'adet', 'idli']], { veg: 1 }],

  // Güneydoğu Asya, Kore
  [58137230, 'dy-pad-thai', 'Tavuklu pad thai', 'Chicken pad thai', 'ana_yemek', [CUP], { a: ['yer_fistigi', Y, 'balik', SOY], al: ['tay eristesi', 'noodle'] }],
  [28310330, 'dy-pho', 'Pho (etli Vietnam çorbası)', 'Pho with meat', 'corba', [CUP], { a: ['balik'], al: ['vietnam', 'noodle'] }],
  [58150100, 'dy-bibimbap', 'Bibimbap (Kore usulü pirinç)', 'Bibimbap', 'ana_yemek', [CUP], { a: ['susam', SOY, G, Y], al: ['kore'] }],
  [75502520, 'dy-kimchi', 'Kimchi (Kore turşusu)', 'Kimchi', 'salata_meze', [CUP], { a: ['balik'], al: ['kimci'] }],

  // Orta Doğu, Yunanistan
  ['sr:16138', 'dy-falafel', 'Falafel', 'Falafel', 'ana_yemek', [['patty (approx 2-1/4" dia)', 'adet', 'patty']], { veg: 1, a: [G, 'susam'], fiber: 4.8 }],
  [58175110, 'dy-tabbule', 'Tabbule (maydanozlu bulgur salatası)', 'Tabbouleh', 'salata_meze', [CUP], { veg: 1, a: [G], al: ['tabule'] }],
  [56207160, 'dy-kuskus', 'Haşlanmış kuskus (sade)', 'Couscous, cooked', 'tahil', [['1 cup, cooked', 'cup (240 ml)', 'cup']], { veg: 1, a: [G], al: ['couscous'] }],
  [27516010, 'dy-gyro', 'Gyro (Yunan döneri, pide içinde)', 'Gyro sandwich', 'ana_yemek', [['1 sandwich, any size', 'adet', 'sandwich']], { a: [G, S], al: ['yunan doneri'] }],
  [75146000, 'dy-yunan-salatasi', 'Yunan salatası (sossuz)', 'Greek salad, no dressing', 'salata_meze', [CUP], { a: [S, 'balik'], al: ['feta'], note: 'Sos ayrıca eklenmelidir.' }],
  [58124250, 'dy-spanakopita', 'Spanakopita (Yunan ıspanaklı böreği)', 'Spanakopita', 'hamur_isi', [['1 regular/large', 'dilim', 'piece'], ['1 small/individual', 'küçük boy', 'small']], { veg: 1, a: [G, S, Y], al: ['ispanakli borek'] }],

  // İspanya, Latin Amerika
  [27350020, 'dy-paella', 'Deniz ürünlü paella (domuz salamlı)', 'Seafood paella with salami', 'ana_yemek', [CUP], { a: ['balik'], al: ['ispanyol pilavi'], note: SHELL }],
  [32131200, 'dy-patatesli-omlet', 'Patatesli omlet (İspanyol tortillası)', 'Omelet with potatoes', 'kahvalti', [['1 egg', 'yumurta', 'egg'], CUP], { veg: 1, a: [Y, S], al: ['tortilla', 'omlet'] }],
  [75604600, 'dy-gazpacho', 'Gazpacho (soğuk domates çorbası)', 'Gazpacho', 'corba', [CUP], { veg: 1, a: [G], al: ['gaspaco'] }],
  [53520200, 'dy-churros', 'Churros', 'Churros', 'tatli', [['1 regular', 'adet', 'churro']], { veg: 1, a: [G, S, Y], al: ['curos', 'halka tatli'] }],
  [13210350, 'dy-krem-karamel', 'Krem karamel', 'Flan (creme caramel)', 'tatli', [CUP], { veg: 1, a: [S, Y], al: ['flan', 'creme caramel'] }],
  [27151030, 'dy-ceviche', 'Ceviche (limonlu çiğ balık)', 'Ceviche', 'et_balik', [CUP], { a: ['balik'], al: ['sevice'] }],
  [58116117, 'dy-empanada', 'Dana etli empanada', 'Beef empanada', 'hamur_isi', [['1 regular/large', 'büyük boy', 'large'], ['1 small/individual', 'küçük boy', 'small']], { a: [G, S, Y], al: ['etli borek'] }],
  [58103125, 'dy-tamale', 'Tamale (mısır hamuru, domuz etli)', 'Pork tamale', 'ana_yemek', [['1 item, any size', 'adet', 'tamale']], {}],
  [71900200, 'dy-plantain', 'Kızarmış plantain (pişirmelik muz)', 'Fried plantain', 'sebze', [['1 slice', 'dilim', 'slice'], CUP], { veg: 1, al: ['tostones', 'muz kizartmasi'] }],

  // Fransa
  [51166000, 'dy-kruvasan', 'Kruvasan', 'Croissant', 'hamur_isi', [['1 medium croissant', 'orta boy', 'medium'], ['1 large croissant', 'büyük boy', 'large']], { veg: 1, a: [G, S, Y], al: ['croissant'] }],
  [58125180, 'dy-kis', 'Kiş (peynirli, etsiz)', 'Cheese quiche', 'hamur_isi', [['1 piece (1/8 of 9" dia)', 'dilim', 'slice'], ['1 individual quiche', 'küçük boy', 'individual quiche']], { veg: 1, a: [G, S, Y], al: ['quiche'] }],
  [55401000, 'dy-krep', 'Krep (sade)', 'Crepe, plain', 'hamur_isi', [['1 crepe, any size', 'adet', 'crepe']], { veg: 1, a: [G, S, Y], al: ['crepe', 'akitma'] }],
  [75608100, 'dy-sogan-corbasi', 'Fransız soğan çorbası', 'French onion soup', 'corba', [CUP], { a: [G, S], al: ['onion soup'] }],
  [75316050, 'dy-ratatouille', 'Ratatouille (Fransız sebze yemeği)', 'Ratatouille', 'sebze', [CUP], { veg: 1, al: ['ratatuy', 'turlu'] }],
  [53420200, 'dy-ekler', 'Ekler', 'Eclair', 'tatli', [['1 eclair (5" x 2" x 1-3/4")', 'adet', 'eclair']], { veg: 1, a: [G, S, Y], al: ['eclair', 'profiterol'] }],

  // Doğu Avrupa, Almanya, Britanya
  [75601100, 'dy-borscht', 'Borş çorbası (pancar)', 'Borscht', 'corba', [CUP], { a: [S], al: ['borsc', 'pancar corbasi'] }],
  [58121610, 'dy-pierogi', 'Pierogi (Polonya mantısı)', 'Pierogi', 'hamur_isi', [['1 item, any size', 'adet', 'pierogi']], { a: [G, S, Y], al: ['piyerogi', 'varenik'] }],
  [27113100, 'dy-stroganof', 'Dana stroganof (kremalı mantarlı)', 'Beef stroganoff', 'ana_yemek', [CUP], { a: [G, S], al: ['stroganoff', 'mantarli et'] }],
  [25220350, 'dy-bratwurst', 'Bratwurst (Alman domuz sosisi)', 'Bratwurst', 'et_balik', [['1 bun-size or griller link', 'adet', 'link']], { al: ['alman sosisi'] }],
  [75230000, 'dy-lahana-tursusu', 'Lahana turşusu (sauerkraut)', 'Sauerkraut', 'salata_meze', [CUP], { veg: 1, a: [S], al: ['eksi lahana'] }],
  [54408410, 'dy-pretzel', 'Yumuşak pretzel (tuzlu, tereyağlı)', 'Soft pretzel, buttered', 'hamur_isi', [['1 medium/regular', 'orta boy', 'medium'], ['1 small', 'küçük boy', 'small']], { veg: 1, a: [G, S], al: ['brezel', 'alman simidi'] }],
  [53440000, 'dy-elmali-strudel', 'Elmalı strudel', 'Apple strudel', 'tatli', [['1 piece', 'dilim', 'piece']], { veg: 1, a: [G, S, Y], al: ['strudel'] }],
  [71701000, 'dy-patates-mucveri', 'Patates mücveri', 'Potato pancake', 'sebze', [['1 medium pancake', 'orta boy', 'medium'], ['1 small pancake', 'küçük boy', 'small']], { veg: 1, a: [Y, G], al: ['latke', 'mucver'] }],
  [27315250, 'dy-lahana-sarmasi', 'Etli lahana sarması', 'Stuffed cabbage rolls', 'ana_yemek', [['1 cabbage roll', 'adet (büyük)', 'roll']], { a: [Y], al: ['lahana dolmasi', 'golabki', 'cabbage rolls', 'stuffed cabbage'] }],
  [27311510, 'dy-coban-turtasi', 'Çoban turtası (kıymalı, patates püreli)', "Shepherd's pie", 'ana_yemek', [CUP, ['1 individual pie', 'adet', 'individual pie']], { a: [S, G], al: ['shepherds pie', 'cottage pie'] }],
  [26109140, 'dy-kizarmis-balik', 'Kaplamalı kızarmış morina', 'Fried cod, battered', 'et_balik', [['1 small/regular fillet', 'fileto', 'fillet']], { a: ['balik', G, Y, S], al: ['fish and chips', 'balik tava', 'fried fish'] }],
  [52105100, 'dy-scone', 'Scone', 'Scone', 'hamur_isi', [['1 regular', 'adet', 'scone']], { veg: 1, a: [G, S, Y], al: ['skon', 'ingiliz corek'] }],

  // Deniz ürünü
  [26213140, 'dy-kalamar', 'Kalamar tava', 'Fried calamari', 'et_balik', [CUP, ['1 item', 'halka', 'ring']], { a: [G, Y, S], al: ['calamari'], note: SHELL }],
  [26313110, 'dy-midye', 'Pişmiş midye (ayıklanmış)', 'Mussels, cooked', 'et_balik', [['1 mussel', 'adet', 'mussel'], CUP], { al: ['mussel'], note: SHELL }],

  // Listede eksik kalan yaygın yiyecekler. Salam ve sosisin domuzsuz kaydı seçildi; tost ekmeği, kraker ve gofrette sık görülen süt, soya ve yumurta kaynakta yazmasa da işaretlidir.
  // Kahvaltılık, şarküteri, ekmek
  ['sr:7068', 'us-dana-salam', 'Dana salam', 'Beef salami, cooked', 'kahvalti', [['slice', 'kalın dilim', 'thick slice']], { a: [SOY, S], al: ['salam', 'salami', 'sigir salam'] }],
  ['sr:7070', 'us-hindi-salam', 'Hindi salam', 'Turkey salami, cooked', 'kahvalti', [['serving', 'kalın dilim', 'thick slice']], { a: [SOY, S], al: ['pilic salam', 'tavuk salam', 'turkey salami'] }],
  [25210210, 'us-dana-sosis', 'Dana sosis', 'Beef hot dog', 'kahvalti', [['1 regular', 'adet', 'link'], ['1 cocktail/miniature', 'kokteyl sosis', 'cocktail sausage']], { a: [SOY, S], al: ['sosis', 'hot dog', 'frankfurter', 'sigir sosis'] }],
  ['sr:7024', 'us-tavuk-sosis', 'Tavuk sosis', 'Chicken hot dog', 'kahvalti', [['link', 'adet', 'link']], { a: [SOY, S], al: ['pilic sosis', 'chicken frankfurter', 'chicken sausage'] }],
  [25230780, 'us-hindi-fume', 'Hindi füme (dilimli)', 'Deli turkey slices', 'kahvalti', [['1 slice, NFS', 'kalın dilim', 'thick slice']], { a: [SOY, S], al: ['hindi fume', 'fume hindi', 'hindi jambon', 'smoked turkey', 'deli turkey'] }],
  [91304090, 'us-findik-kremasi', 'Çikolatalı fındık kreması', 'Chocolate hazelnut spread', 'kahvalti', [TBSP], { veg: 1, a: ['sert_kabuklu', S, SOY], al: ['findik kremasi', 'findik ezmesi', 'surulebilir cikolata', 'nutella', 'cokokrem'] }],
  [31108110, 'us-yumurta-beyazi', 'Haşlanmış yumurta beyazı', 'Egg white, cooked', 'kahvalti', [['1 egg white', 'adet', 'egg white']], { veg: 1, a: [Y], al: ['yumurta beyazi', 'yumurta aki', 'egg white'] }],
  [51101000, 'us-tost-ekmegi', 'Tost ekmeği', 'White sandwich bread', 'tahil', [['1 medium or regular slice', 'dilim', 'slice']], { veg: 1, a: [G, S, SOY], al: ['dilimli beyaz ekmek', 'sandvic ekmegi', 'toast bread'] }],
  [51401010, 'us-cavdar-ekmegi', 'Çavdar ekmeği', 'Rye bread', 'tahil', [['1 medium or regular slice', 'dilim', 'slice']], { veg: 1, a: [G], al: ['cavdar', 'cavdarli ekmek'] }],
  // Et, balık
  [21500100, 'us-kiyma', 'Pişmiş kıyma (dana)', 'Ground beef, cooked', 'et_balik', [CUP], { al: ['kiyma', 'dana kiyma', 'kavrulmus kiyma', 'minced beef'] }],
  [24132230, 'us-tavuk-but', 'Fırında tavuk but (derili)', 'Roast chicken leg, with skin', 'et_balik', [['1 medium leg', 'bütün but', 'leg']], { al: ['tavuk but', 'tavuk budu', 'pilic but', 'chicken leg', 'chicken thigh'] }],
  ['sr:15119', 'us-ton-baligi', 'Ton balığı (konserve, yağı süzülmüş)', 'Tuna, canned in oil, drained', 'et_balik', [['can', 'büyük kutu (süzülmüş)', 'can, drained'], ['cup, solid or chunks', 'cup (240 ml)', 'cup']], { a: ['balik'], al: ['ton baligi', 'konserve ton baligi', 'ton', 'canned tuna'] }],
  ['sr:15241', 'us-alabalik', 'Alabalık (pişmiş, yağsız)', 'Rainbow trout, cooked', 'et_balik', [['fillet', 'fileto', 'fillet']], { a: ['balik'], al: ['izgara alabalik', 'firinda alabalik', 'trout', 'grilled trout'] }],
  // Sebze, baklagil, turşu
  [75113000, 'us-marul', 'Marul', 'Lettuce', 'sebze', [['1 leaf', 'yaprak', 'leaf'], CUP], { veg: 1, al: ['gobek marul', 'gobek salata'] }],
  [75122200, 'us-kirmizi-biber', 'Kırmızı biber (çiğ)', 'Red bell pepper, raw', 'sebze', [['1 regular', 'adet', 'pepper']], { veg: 1, al: ['kirmizi biber', 'kapya biber', 'kapya', 'red pepper', 'kozlenmis biber', 'roasted pepper'] }],
  [75113080, 'us-roka', 'Roka', 'Arugula', 'sebze', [CUP, ['1 leaf', 'yaprak', 'leaf']], { veg: 1, al: ['rocket'] }],
  [75219033, 'us-mantar-sote', 'Mantar sote (yağlı)', 'Sautéed mushrooms', 'sebze', [CUP, ['1 whole', 'adet', 'mushroom']], { veg: 1, al: ['mantar', 'mantar kavurma', 'mushroom', 'sauteed mushrooms'] }],
  [72201211, 'us-brokoli', 'Haşlanmış brokoli', 'Broccoli, cooked', 'sebze', [CUP, ['1 floweret', 'çiçek', 'floret']], { veg: 1, al: ['brokoli', 'broccoli'] }],
  ['sr:11367', 'us-haslanmis-patates', 'Haşlanmış patates', 'Boiled potatoes', 'sebze', [['medium (2-1/4" to 3-1/4" dia.)', 'orta boy', 'medium'], ['small (1-3/4" to 2-1/2" dia.)', 'küçük boy', 'small']], { veg: 1, al: ['patates haslama', 'boiled potato'] }],
  [75216111, 'us-haslanmis-misir', 'Haşlanmış mısır', 'Boiled corn', 'sebze', [['1 regular ear', 'koçan (yenen kısım)', 'ear'], CUP], { veg: 1, al: ['misir', 'koz misir', 'kozde misir', 'sweet corn', 'corn on the cob', 'corn'] }],
  [75503010, 'us-salatalik-tursusu', 'Salatalık turşusu', 'Dill pickles', 'salata_meze', [['1 miniature', 'kornişon', 'small pickle'], ['1 regular', 'orta boy', 'pickle'], ['1 slice', 'dilim', 'slice']], { veg: 1, al: ['tursu', 'hiyar tursusu', 'kornison', 'pickle', 'pickles'] }],
  [75511040, 'us-biber-tursusu', 'Biber turşusu', 'Pickled hot peppers', 'salata_meze', [['1 whole', 'adet', 'pepper']], { veg: 1, al: ['aci biber tursusu'] }],
  [41302020, 'us-haslanmis-nohut', 'Haşlanmış nohut (yağsız)', 'Chickpeas, boiled', 'sebze', [CUP], { veg: 1, al: ['nohut haslama', 'boiled chickpeas'] }],
  [41305000, 'us-haslanmis-mercimek', 'Haşlanmış yeşil mercimek', 'Lentils, boiled', 'sebze', [CUP], { veg: 1, al: ['yesil mercimek', 'mercimek haslama', 'boiled lentils'] }],
  // Meyve, kuruyemiş
  [63103010, 'us-kayisi', 'Kayısı', 'Apricot', 'meyve', [['1 apricot', 'adet', 'apricot']], { veg: 1, al: ['taze kayisi'] }],
  [63126500, 'us-kivi', 'Kivi', 'Kiwi', 'meyve', [['1 fruit', 'adet', 'kiwi']], { veg: 1, al: ['kiwifruit'] }],
  [63141010, 'us-ananas', 'Ananas', 'Pineapple', 'meyve', [['1 slice', 'dilim', 'slice'], CUP], { veg: 1 }],
  [42111200, 'us-yer-fistigi', 'Yer fıstığı (kavrulmuş, tuzlu)', 'Peanuts, roasted, salted', 'kuruyemis', [['1 oz, NFS', 'avuç (28 g)', 'handful (1 oz)'], ['1 package', 'küçük paket (50 g)', 'small bag']], { veg: 1, a: ['yer_fistigi'], al: ['yer fistigi', 'tuzlu fistik', 'peanut'] }],
  [42104100, 'us-kaju', 'Kaju (tuzlu)', 'Cashews, salted', 'kuruyemis', [['1 oz', 'avuç (28 g)', 'handful (1 oz)'], ['1 nut', 'adet', 'nut']], { veg: 1, a: ['sert_kabuklu'], al: ['kaju', 'cashew'] }],
  [62113100, 'us-kuru-incir', 'Kuru incir', 'Dried figs', 'kuruyemis', [['1 fig', 'küçük boy', 'small fig']], { veg: 1, al: ['dried fig'] }],
  [62122100, 'us-kuru-erik', 'Kuru erik', 'Prunes', 'kuruyemis', [['1 prune', 'adet', 'prune']], { veg: 1, al: ['dried plum', 'prune'] }],
  [42105000, 'us-kestane', 'Kestane (kavrulmuş)', 'Roasted chestnuts', 'kuruyemis', [['1 nut', 'adet', 'chestnut']], { veg: 1, a: ['sert_kabuklu'], al: ['kestane kebap', 'chestnut'] }],
  // Atıştırmalık, tatlı
  [54408016, 'us-cubuk-kraker', 'Çubuk kraker', 'Hard pretzel sticks', 'tahil', [['1 small single serving bag', 'küçük paket (28 g)', 'small bag'], ['1 pretzel stick', 'çubuk', 'stick']], { veg: 1, a: [G, 'susam'], al: ['tuzlu cubuk', 'hard pretzels'] }],
  [54325000, 'us-tuzlu-kraker', 'Tuzlu kraker', 'Saltine crackers', 'tahil', [['1 cracker', 'adet', 'cracker']], { veg: 1, a: [G, S, SOY], al: ['kraker', 'saltines', 'cracker'] }],
  [91705010, 'us-sutlu-cikolata', 'Sütlü çikolata', 'Milk chocolate bar', 'tatli', [['1 pouch/regular size', 'bar (45 g)', 'bar (45 g)'], ['1 piece', 'parça', 'piece']], { veg: 1, a: [S, SOY, 'sert_kabuklu'], al: ['cikolata', 'milk chocolate', 'chocolate bar'] }],
  [91705300, 'us-bitter-cikolata', 'Bitter çikolata', 'Dark chocolate', 'tatli', [['1 pouch/regular size', 'bar (45 g)', 'bar (45 g)'], ['1 piece', 'parça', 'piece']], { veg: 1, a: [S, SOY, 'sert_kabuklu'], al: ['cikolata', 'siyah cikolata'] }],
  [53209010, 'us-cikolatali-gofret', 'Çikolatalı gofret', 'Chocolate wafer bar', 'tatli', [['1 Little Debbie Cookie Bar', 'adet (33 g)', 'bar (33 g)'], ['1 wafer', 'parça', 'piece']], { veg: 1, a: [G, S, Y, SOY, 'sert_kabuklu'], al: ['gofret', 'wafer'] }],
  [53121275, 'us-sade-kek', 'Sade kek', 'Plain cake, no icing', 'tatli', [['1 regular or small piece/slice', 'dilim', 'slice']], { veg: 1, a: [G, S, Y], al: ['kek', 'ev keki', 'plain cake', 'cake'] }],
  [53105275, 'us-kakaolu-kek', 'Kakaolu kek', 'Chocolate cake, no icing', 'tatli', [['1 regular or small piece/slice', 'dilim', 'slice']], { veg: 1, a: [G, S, Y], al: ['cikolatali kek', 'chocolate cake'] }],
  [13220120, 'us-cikolatali-puding', 'Çikolatalı puding', 'Chocolate pudding', 'tatli', [CUP], { veg: 1, a: [S], al: ['puding', 'kakaolu puding', 'pudding'] }],
  [13110110, 'us-cikolatali-dondurma', 'Çikolatalı dondurma', 'Chocolate ice cream', 'tatli', [['1 scoop', 'top', 'scoop']], { veg: 1, a: [S], al: ['kakaolu dondurma'] }],
  // İçecek
  [92101000, 'us-filtre-kahve', 'Filtre kahve (şekersiz)', 'Brewed coffee, unsweetened', 'icecek', [['1 cup (8 fl oz)', 'kupa (240 ml)', 'mug (8 fl oz)']], { veg: 1, al: ['filtre kahve', 'americano', 'filter coffee'] }],
  [92103000, 'us-hazir-kahve', 'Hazır kahve (şekersiz)', 'Instant coffee, unsweetened', 'icecek', [['1 cup (8 fl oz)', 'kupa (240 ml)', 'mug (8 fl oz)']], { veg: 1, al: ['hazir kahve', 'nescafe', 'granul kahve', 'instant coffee'] }],
  [92410320, 'us-sekersiz-kola', 'Şekersiz kola', 'Diet cola', 'icecek', [['1 can (12 fl oz)', 'kutu (355 ml)', 'can (12 fl oz)']], { veg: 1, al: ['diyet kola', 'light kola', 'zero kola', 'kola zero', 'kola light', 'zero cola', 'diet coke', 'diet cola', 'unsweetened cola', 'unsweetened coke'] }],
  [92410510, 'us-gazoz', 'Gazoz', 'Lemon lime soda', 'icecek', [['1 can (12 fl oz)', 'kutu (355 ml)', 'can (12 fl oz)']], { veg: 1, al: ['sprite', 'fanta', 'meyveli gazoz', 'limonlu gazoz', 'portakalli gazoz', 'orange soda'] }],
  [92303010, 'us-yesil-cay', 'Yeşil çay (şekersiz)', 'Green tea, unsweetened', 'icecek', [['1 cup', 'kupa (240 ml)', 'mug (8 fl oz)']], { veg: 1, al: ['yesil cay', 'green tea'] }],
  [92306000, 'us-bitki-cayi', 'Bitki çayı (şekersiz)', 'Herbal tea, unsweetened', 'icecek', [['1 cup', 'kupa (240 ml)', 'mug (8 fl oz)']], { veg: 1, al: ['bitki cayi', 'ihlamur', 'adacayi', 'papatya cayi', 'nane limon', 'herbal tea'] }],
  [64104010, 'us-elma-suyu', 'Elma suyu', 'Apple juice', 'icecek', [['1 juice box/pouch (6.75 fl oz)', 'küçük kutu (200 ml)', 'juice box (200 ml)']], { veg: 1 }],
  [11113000, 'us-yagsiz-sut', 'Yağsız süt', 'Skim milk', 'icecek', [CUP], { veg: 1, a: [S], al: ['light sut', 'fat free milk', 'nonfat milk'] }],
  [11511100, 'us-kakaolu-sut', 'Kakaolu süt', 'Chocolate milk', 'icecek', [CUP], { veg: 1, a: [S], al: ['cikolatali sut', 'cokolatali sut'] }],
];

const NUTRIENT = { kcal: '208', protein: '203', carb: '205', fat: '204', fiber: '291' };
const r1 = (n) => Math.round(n * 10) / 10;

const raw = JSON.parse(await readFile(src, 'utf8'));
const byCode = new Map(raw.SurveyFoods.map((f) => [String(f.foodCode), f]));
for (const f of JSON.parse(await readFile(srSrc, 'utf8')).SRLegacyFoods) {
  if (PICKS.some(([code]) => code === `sr:${f.ndbNumber}`)) byCode.set(`sr:${f.ndbNumber}`, { ...f, foodPortions: f.foodPortions.map((p) => ({ ...p, portionDescription: p.modifier })) });
}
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
const ingredients = ingredientsOf(byCode);
function checkAllergens(id, f, marked, ok) {
  const list = ingredients(f).filter((x) => !NOT_ALLERGEN.test(x));
  for (const [a, re] of Object.entries(ALLERGEN_WORDS)) {
    if (marked.includes(a) || ok.includes(a)) continue;
    const hit = list.find((x) => re.test(x));
    if (hit) problems.push(`${id}: "${a}" işaretli değil ama malzemede var: ${hit}`);
  }
}

// Domuz eti içeren yemeğin adında yazmalıdır (dünya mutfağı)
function checkPork(id, f, name) {
  const hit = ingredients(f).find((x) => PORK.test(x) && !/without|beef sausage|turkey/i.test(x));
  if (hit && id.startsWith('dy-') && !/domuz/i.test(name)) problems.push(`${id}: adında domuz geçmiyor ama malzemede var: ${hit}`);
}

// Beslenme biçimi: kaynaktaki malzemelerden. Et suyu ve jelatin et sayılır; şüpheli malzeme daha kısıtlayıcı yöne yazılır.
// Kaynak malzemesi ayrıntı vermediğinde ya da tarifte sık görüldüğünde temkinli karar (alerjenlerdeki kuralın aynısı)
const DIET = {
  'us-corn-dog': 'et', 'us-quesadilla': 'et', 'us-kizarmis-pirinc': 'et', 'us-lo-mein': 'et', 'us-stuffing': 'et', 'dy-ravioli': 'et', 'dy-kremali-makarna': 'et',
  'dy-minestrone': 'et', 'dy-tiramisu': 'et', 'dy-sogan-corbasi': 'et', 'dy-borscht': 'et', 'dy-pierogi': 'et', 'us-egg-roll': 'et', 'us-clam-chowder': 'et',
  'us-sezar-salata': 'deniz', 'dy-kimchi': 'deniz', 'us-granola': 'vejetaryen', 'us-trail-mix': 'vejetaryen', 'us-barbeku-sos': 'vejetaryen', 'us-fistik-ezmesi': 'vegan',
};
const MAY_PORK = new Set(['us-corn-dog', 'us-kizarmis-pirinc', 'us-lo-mein', 'us-egg-roll', 'us-ramen', 'us-clam-chowder', 'dy-minestrone', 'dy-lahana-sarmasi', 'dy-pierogi']);
function dietOf(id, f, o) {
  const list = [f.description, ...ingredients(f)].filter((x) => !NOT_MEAT.test(x));
  const has = (re) => list.find((x) => re.test(x));
  const pork = list.some(isPork) || MAY_PORK.has(id);
  const meat = has(MEAT);
  const sea = has(SEA);
  if (o.veg && (meat || sea)) problems.push(`${id}: vejetaryen işaretli ama malzemede var: ${meat ?? sea}`);
  if (!o.veg && !meat && !sea && !DIET[id]) problems.push(`${id}: vejetaryen değil diye işaretli ama malzemede et ya da balık yok`);
  const animal = o.a?.includes('sut') || o.a?.includes('yumurta') || has(/\b(honey|milk|cheese|butter(?!nut)|cream|whey|eggs?)\b(?!.*(nondairy|peanut|cocoa|coconut|almond|plant))/i);
  const diet = DIET[id] ?? (o.veg ? (animal ? 'vejetaryen' : 'vegan') : meat ? 'et' : 'deniz');
  return { diet, ...(pork ? { pork: true } : {}) };
}

for (const [code, id, name, nameEn, category, measures, o = {}] of PICKS) {
  const f = byCode.get(String(code));
  if (!f) {
    problems.push(`${id}: ${code} kodu veri dosyasında yok`);
    continue;
  }
  const amount = (key) => f.foodNutrients.find((n) => String(n.nutrient.number) === NUTRIENT[key])?.amount;
  const v = Object.fromEntries(Object.keys(NUTRIENT).map((k) => [k, amount(k)]));
  if (typeof v.fiber !== 'number' && o.fiber !== undefined) v.fiber = o.fiber;
  const absent = Object.keys(v).filter((k) => typeof v[k] !== 'number');
  if (absent.length) problems.push(`${id}: eksik besin değeri (${absent.join(', ')})`);

  checkAllergens(id, f, o.a ?? [], o.ok ?? []);
  checkPork(id, f, name);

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
    ...dietOf(id, f, o),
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
await writeFile('src/data/usda.json', `${JSON.stringify({ source: 'USDA FoodData Central, FNDDS (dy-falafel: SR Legacy 2018-04)', release: RELEASE, foods }, null, 1)}\n`);
console.log(`${foods.length} yemek yazıldı → src/data/usda.json`);
