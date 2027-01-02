// Modelin söylediği yemek adını uygulamanın listesine bağlar. Ad kesin tutmuyorsa null döner ve yiyecek kendi adıyla kalır: en yakın yemeğe ZORLANMAZ
// (salçalı tavuğa "levrek" denmesi böyle çıkmıştı). Tavuk, kırmızı et ve deniz ürünü birbirine bağlanmaz. Ölçüm: docs/hibrit-mimari.md.
import { CATALOG } from '../src/data/catalog.ts';
import { FOOD_NAMES_EN } from '../src/locales/foods-en.ts';
import usda from '../src/data/usda.json' with { type: 'json' };

const FOLD = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
/** @param {string} s */
const plain = (s) => s.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => FOLD[c]).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Ekler ve çoğul: çorbası → corba, böreği → borek, domatesler → domates, tomatoes → tomato */
const stem = (w) => {
  let x = w.replace(/(?<=.{3})(?:lari|leri|lar|ler)$/, '').replace(/(?<=.{2})ies$/, 'y').replace(/(?<=.{2})oes$/, 'o').replace(/(?<=.{3}[^s])s$/, '');
  if (x.length > 4) x = x.replace(/(?<=[aeiou])(?:si|su)$/, '').replace(/(?<=.{3}[^aeiou])[iu]$/, '');
  return x.replace(/g$/, 'k').replace(/b$/, 'p');
};

/** Adı değiştirmeyen sözcükler: iki tarafta da atılır */
const FILLER = new Set('zeytinyagli ev yapimi usulu yemegi yemek tabagi sade porsiyon sicak ile ve veya bir adet with and in of a the or dish style traditional homemade fresh plain cooked served'.split(' ').map(stem));
/**
 * Ad ancak bunlar atılınca tutuyorsa yine aynı yemektir: sos ve doğrama. Kaloriyi ya da yemeği değiştiren sözcük (tereyağlı, sarımsaklı, biberli, çiğ,
 * etli, peynirli…) burada yoktur: "tereyağlı ekmek" ekmek sayılmaz.
 */
const LIGHT = new Set(('soslu salcali domatesli baharatli otlu maydanozlu limonlu dilim dilimi dilimleri dilimlenmis dogranmis parcalari taze haslanmis demlenmis bardak bardakta kase ' +
  'sliced slices chopped diced raw whole piece pieces boiled steamed glass cup bowl sauce spicy seasoned hot turkish').split(' ').map(stem));

const keyOf = (words) => [...new Set(words)].sort().join(' ');
const words = (s) => plain(s).split(' ').filter(Boolean).map(stem);
/** @param {string} s */
const light = (s) => [...new Set(heavy(plain(s).replace(/\bdomates soslu\b/g, 'soslu').replace(/\b(?:in|with) (?:a )?tomato sauce\b/g, '')).filter((x) => !LIGHT.has(x)))];
const heavy = (s) => { const w = words(s), k = w.filter((x) => !FILLER.has(x)); return k.length ? k : w; };

/**
 * Listedeki adın dışında, aynı yemeğe verilen adlar. Yalnız gerçekten aynı yemek olanlar; "tavuk", "balık", "börek" gibi türü belli etmeyen adlar
 * bilerek yoktur, onlar modelin kendi adıyla kalır.
 */
export const SAID = {
  'tavuk-sote': 'tavuk sote, biberli tavuk, mantarlı tavuk sote, sebzeli tavuk, sebzeli tavuk sote, tavuklu sebze sote, tavuk kavurma, tavuk sac kavurma, tavuk tava, salçalı tavuk, soslu tavuk, soslu tavuk parçaları, domates soslu tavuk, chicken sauté with vegetables, chicken saute, sauteed chicken, chicken stir fry, chicken stir fry with vegetables, chicken with peppers, chicken stew, chicken in tomato sauce, chicken and vegetable stew',
  'tavuk-izgara': 'ızgara tavuk, tavuk ızgara, tavuk göğsü, tavuk pirzola, tavuk şiş, ızgara tavuk fileto, tavuk fileto, grilled chicken, chicken breast, grilled chicken fillet, chicken skewers, chicken shish',
  'tavuk-kanat': 'tavuk kanadı, kanat ızgara, ızgara kanat, kanat, chicken wings',
  'us-tavuk-but': 'tavuk but, fırın tavuk but, tavuk baget, fırında tavuk, fırın tavuk, roast chicken, roasted chicken, roast chicken leg, chicken drumstick, baked chicken',
  'et-sote': 'et sote, sebzeli et sote, biberli et, biberli et sote, dana sote, kuzu sote, tas kebabı, et kavurma, sac kavurma, çoban kavurma, kavurma, soslu et, et yahni, dana yahni, sebzeli et, beef saute, beef sauté, sauteed meat, sauteed beef, sauteed meat with peppers, beef sauté with peppers, meat saute, beef stew, meat stew',
  'etli-guvec': 'güveç, etli sebze güveç, etli sebze güveci, etli sebze yemeği, sebzeli güveç etli, meat casserole, meat and vegetable stew, beef and vegetable stew',
  'kuru-fasulye': 'white bean stew, white beans in tomato sauce, bean stew',
  'etli-kuru-fasulye': 'kuru fasulye etli, white bean stew with beef, bean stew with meat',
  nohut: 'nohut, chickpea stew, chickpeas in tomato sauce',
  'etli-nohut': 'nohut yemeği etli, chickpea stew with beef, chickpea and meat stew',
  'taze-fasulye': 'green bean stew, green beans in tomato sauce, green beans, green beans with tomatoes, braised green beans',
  'barbunya-pilaki': 'barbunya, barbunya pilaki, barbunya yemeği, fasulye pilaki, pilaki, borlotti beans, kidney bean stew, borlotti bean stew',
  turlu: 'türlü, sebze türlüsü, sebzeli türlü, karışık sebze yemeği, sebze yemeği, mixed vegetable stew, vegetable stew',
  'ispanak-yemegi': 'ıspanak, pirinçli ıspanak, ıspanaklı pirinç, ıspanaklı pirinçli yemek, ıspanak kavurma, sauteed spinach, spinach stew, spinach with rice, braised spinach, cooked spinach',
  'zeytinyagli-pirasa': 'pırasa, pırasa yemeği, braised leeks, leek stew',
  'bezelye-yemegi': 'bezelye, bezelye yemeği, pea stew, peas with carrots, green pea stew',
  bamya: 'bamya, bamya yemeği, okra stew, okra in tomato sauce, okra',
  enginar: 'enginar, artichoke, artichoke hearts, artichokes',
  'imam-bayildi': 'imambayıldı, stuffed eggplant with vegetables',
  karniyarik: 'karnıyarık, kıymalı patlıcan dolması, stuffed eggplant, stuffed eggplant with meat, eggplant stuffed with minced meat',
  musakka: 'musakka, patlıcan musakka, moussaka, eggplant moussaka, eggplant and minced meat stew, kıymalı patlıcan, kıymalı patlıcan yemeği',
  'hunkar-begendi': 'hünkar beğendi, etli hünkar beğendi, beğendi, etli beğendi, patlıcan beğendi, lamb on eggplant puree, eggplant puree with meat',
  'izmir-kofte': 'izmir köfte, izmir köftesi, patatesli köfte, köfteli patates, köfteli patates yemeği, fırında köfte patates, fırın köfte patates, fırında patatesli köfte, köfte patates, meatballs with potatoes, meatballs and potatoes, meatball and potato stew',
  'izgara-kofte': 'köfte, ızgara köfte, tekirdağ köfte, inegöl köfte, akçaabat köfte, meatballs, grilled meatballs, kofte, turkish meatballs, grilled meat patties',
  'icli-kofte': 'içli köfte, kibbeh, stuffed bulgur balls',
  'dolma-biber': 'biber dolması, biber dolma, etli dolma, dolma, kıymalı biber dolması, stuffed peppers, stuffed bell peppers, stuffed green peppers',
  sarma: 'yaprak sarma, yaprak sarması, sarma, yaprak dolması, zeytinyağlı sarma, stuffed grape leaves, stuffed vine leaves, dolmades',
  'dy-lahana-sarmasi': 'lahana sarma, lahana sarması, etli lahana sarması, lahana dolması, stuffed cabbage',
  mucver: 'mücver, sebze mücver, kabak mücver, zucchini fritters, vegetable fritters, zucchini pancakes',
  saksuka: 'şakşuka, fried eggplant and peppers with tomato sauce',
  menemen: 'menemen, domatesli yumurta, eggs with tomatoes and peppers',
  'sahanda-yumurta': 'sahanda yumurta, göz yumurta, yağda yumurta, tavada yumurta, fried egg, fried eggs, sunny side up eggs',
  'yumurta-haslama': 'haşlanmış yumurta, rafadan yumurta, katı yumurta, poşe yumurta, boiled eggs, hard boiled egg, soft boiled egg, poached egg, boiled egg halves',
  'us-cirpilmis-yumurta': 'omlet, sade omlet, çırpılmış yumurta, omelet, omelette, scrambled eggs',
  levrek: 'levrek, ızgara levrek, çipura, ızgara çipura, levrek ızgara, çipura ızgara, sea bass, grilled sea bass, sea bream, grilled sea bream',
  hamsi: 'hamsi, hamsi tava, kızarmış hamsi, fried anchovies, anchovies',
  'us-somon': 'somon, ızgara somon, fırın somon, salmon, grilled salmon, salmon fillet, baked salmon',
  'us-alabalik': 'alabalık, ızgara alabalık, trout, grilled trout',
  'us-ton-baligi': 'ton balığı, tuna, canned tuna',
  'pirinc-pilavi': 'pilav, pirinç pilavı, şehriyeli pilav, şehriyeli pirinç pilavı, sade pilav, tereyağlı pilav, beyaz pilav, pirinç, rice, rice pilaf, steamed rice, buttered rice, rice with orzo',
  'bulgur-pilavi': 'bulgur, bulgur pilavı, domatesli bulgur pilavı, sebzeli bulgur pilavı, bulgur pilaf, bulgur wheat',
  'tavuklu-pilav': 'tavuklu pilav, nohutlu tavuklu pilav, nohutlu tavuk pilav, tavuk pilav, chicken and rice, rice with chicken, chicken pilaf, chicken rice pilaf',
  makarna: 'makarna, spagetti, sade makarna, erişte, pasta, spaghetti, noodles, boiled pasta',
  'us-domatesli-makarna': 'salçalı makarna, soslu makarna, domatesli makarna, spaghetti with tomato sauce, pasta in tomato sauce',
  'dy-bolonez': 'kıymalı makarna, bolonez soslu makarna, spagetti bolonez, spaghetti bolognese, pasta bolognese, pasta with minced meat',
  'patates-kizartmasi': 'patates kızartması, kızarmış patates, kızartılmış patates, patates, patates tava, french fries, fries, fried potatoes, potato fries',
  'us-haslanmis-patates': 'haşlanmış patates, boiled potato',
  'us-patates-puresi': 'patates püresi, püre, mashed potato',
  'mercimek-corbasi': 'mercimek çorbası, kırmızı mercimek çorbası, süzme mercimek çorbası, lentil soup, red lentil soup',
  'domates-corbasi': 'domates çorbası, kremalı domates çorbası, tomato soup, creamy tomato soup',
  'tavuk-corbasi': 'tavuk çorbası, tavuk suyu çorba, tavuk suyuna çorba, chicken soup',
  'sebze-corbasi': 'sebze çorbası, vegetable soup',
  yayla: 'yayla çorbası, yoğurt çorbası, yoğurtlu çorba, yogurt soup',
  'beyaz-peynir': 'beyaz peynir, feta, feta peyniri, peynir, feta cheese, white cheese, cheese, cheese cubes',
  kasar: 'kaşar, kaşar peyniri, sarı peynir, yellow cheese, kashar, sliced yellow cheese',
  'siyah-zeytin': 'siyah zeytin, black olive, black olives',
  'yesil-zeytin': 'yeşil zeytin, green olive, green olives',
  'beyaz-ekmek': 'ekmek, beyaz ekmek, ekmek dilimi, somun ekmek, kızarmış ekmek, bread, white bread, bread slices, toasted bread, toast, bread roll, baguette, crusty bread',
  'tam-bugday-ekmegi': 'kepekli ekmek, tam buğday ekmeği, esmer ekmek, köy ekmeği, tam tahıllı ekmek, brown bread, whole wheat bread, whole grain bread, wholemeal bread',
  lavas: 'lavaş, yufka, yufka ekmek, flatbread, lavash, pita bread, pide ekmeği, tortilla',
  bazlama: 'bazlama, thick flatbread',
  recel: 'reçel, çilek reçeli, vişne reçeli, kayısı reçeli, gül reçeli, jam, fruit jam, strawberry jam, cherry jam, apricot jam',
  bal: 'bal, honey',
  tereyagi: 'tereyağı, butter',
  'coban-salatasi': 'çoban salatası, çoban salata, domates salatalık salatası, domatesli salatalık salatası, shepherd salad, shepherd s salad, tomato cucumber salad, tomato and cucumber salad',
  'mevsim-salata': 'mevsim salatası, mevsim salata, yeşil salata, karışık salata, salata, yeşillik salatası, marul salatası, green salad, mixed salad, salad, garden salad, side salad, lettuce salad, mixed green salad',
  cacik: 'cacık, yogurt with cucumber, tzatziki',
  haydari: 'haydari, yoğurtlu meze, süzme yoğurt mezesi, yogurt dip',
  yogurt: 'yoğurt, sarımsaklı yoğurt, yoğurt sosu, yogurt, yogurt sauce, garlic yogurt, plain yogurt, strained yogurt',
  'acili-ezme': 'acılı ezme, ezme, antep ezme, ezme salata, spicy tomato dip, spicy tomato paste dip',
  'patlican-salatasi': 'patlıcan salatası, köz patlıcan salatası, közlenmiş patlıcan, babagannuş, roasted eggplant salad, eggplant salad, eggplant dip, baba ganoush',
  humus: 'humus, hummus',
  'us-coleslaw': 'lahana salatası, mayonezli lahana salatası, coleslaw, cabbage salad',
  'us-salatalik-tursusu': 'salatalık turşusu, kornişon turşu, kornişon, pickled cucumbers, pickles, gherkins',
  'us-biber-tursusu': 'biber turşusu, acı biber turşusu, pickled peppers',
  domates: 'domates, çeri domates, domates dilimi, tomatoes, cherry tomatoes, tomato slices, sliced tomatoes, grilled tomato, közlenmiş domates',
  salatalik: 'salatalık, hıyar, salatalık dilimi, cucumbers, cucumber slices, sliced cucumber',
  'us-marul': 'marul, yeşillik, lettuce, leafy greens',
  havuc: 'havuç, rendelenmiş havuç, carrot, carrots, grated carrot, carrot slices',
  'us-mantar-sote': 'mantar, mantar sote, kavrulmuş mantar, mushrooms, sauteed mushrooms, fried mushrooms',
  'us-brokoli': 'brokoli, haşlanmış brokoli, broccoli, steamed broccoli',
  'us-kirmizi-biber': 'kırmızı biber, red pepper, red bell pepper',
  'et-doner': 'döner, et döner, döner kebap, doner kebab, beef doner, doner meat',
  'tavuk-doner': 'tavuk döner, chicken doner',
  'et-doner-durum': 'döner dürüm, et döner dürüm, dürüm, beef doner wrap',
  'tavuk-doner-durum': 'tavuk döner dürüm, tavuk dürüm, chicken wrap, chicken doner wrap',
  adana: 'adana kebap, adana kebabı, adana, urfa kebap, urfa kebabı, adana kebab, urfa kebab',
  iskender: 'iskender, iskender kebap, iskender kebab',
  'kuzu-sis': 'kuzu şiş, çöp şiş, şiş kebap, et şiş, dana şiş, shish kebab, lamb shish, beef skewers, lamb skewers, meat skewers',
  'kuzu-pirzola': 'kuzu pirzola, pirzola, lamb chops',
  'us-biftek': 'biftek, bonfile, antrikot, steak, beef steak',
  'dana-cigeri': 'ciğer, arnavut ciğeri, ciğer tava, fried liver, liver',
  lahmacun: 'lahmacun',
  'kiymali-pide': 'kıymalı pide, pide with minced meat',
  manti: 'mantı, kayseri mantısı, turkish dumplings, turkish manti, dumplings with yogurt',
  kisir: 'kısır, bulgur salatası, bulgur salad',
  'cig-kofte': 'çiğ köfte, çiğköfte, cig kofte',
  'mercimek-koftesi': 'mercimek köfte, mercimek köftesi, lentil balls, lentil patties, red lentil patties',
  'su-boregi': 'su böreği, peynirli su böreği',
  'sigara-boregi': 'sigara böreği, peynirli sigara böreği, kalem böreği, cheese rolls, fried cheese rolls',
  'ispanakli-borek': 'ıspanaklı börek, spinach borek, spinach pastry',
  'kiymali-borek': 'kıymalı börek, kol böreği kıymalı, meat borek',
  'patatesli-borek': 'patatesli börek, potato borek',
  gozleme: 'gözleme, peynirli gözleme, gozleme',
  pogaca: 'poğaça, peynirli poğaça, pogaca',
  simit: 'simit, sesame bagel, turkish bagel',
  'kasarli-tost': 'tost, kaşarlı tost, peynirli tost, toasted cheese sandwich, cheese toast',
  cay: 'çay, siyah çay, türk çayı, demli çay, tea, black tea, turkish tea, glass of tea',
  'turk-kahvesi': 'türk kahvesi, turkish coffee',
  'us-filtre-kahve': 'kahve, filtre kahve, sade kahve, americano, coffee, black coffee, filter coffee',
  'us-latte': 'sütlü kahve, latte, cappuccino, kapuçino, milk coffee, coffee with milk',
  ayran: 'ayran, yogurt drink',
  kola: 'kola, cola, coke, coca cola',
  'maden-suyu': 'maden suyu, soda, mineral water, sparkling water',
  'portakal-suyu': 'portakal suyu, orange juice',
  limonata: 'limonata, lemonade',
  bira: 'bira, beer',
  'kirmizi-sarap': 'kırmızı şarap, red wine',
  baklava: 'baklava, fıstıklı baklava, cevizli baklava',
  kunefe: 'künefe, kunafa',
  sutlac: 'sütlaç, fırın sütlaç, rice pudding',
  muhallebi: 'muhallebi, kazandibi, milk pudding',
  'irmik-helvasi': 'irmik helvası, semolina halva',
  'tahin-helvasi': 'helva, tahin helvası, halva, tahini halva',
  kadayif: 'kadayıf, tel kadayıf, cevizli kadayıf',
  sucuk: 'sucuk, kızarmış sucuk, ızgara sucuk, sujuk, turkish sausage, fried sausage slices',
  // Türü yazılmamış sosis ve salam dana sayılmaz: kendi adıyla kalır, domuz bilgisi "bilinmiyor" olur
  'us-dana-sosis': 'dana sosis, ızgara dana sosis, beef sausage, beef sausages',
  'us-dana-salam': 'dana salam, beef salami',
  'us-hindi-fume': 'hindi füme, turkey slices',
  pastirma: 'pastırma, cured beef',
  mandalina: 'mandalina, tangerines, mandarin, mandarins, mandarin oranges',
  portakal: 'portakal, portakal dilimi, orange, oranges, orange slices',
  elma: 'elma, elma dilimi, apple, apples, apple slices',
  muz: 'muz, banana, bananas',
  ceviz: 'ceviz, ceviz içi, walnut, walnuts',
  findik: 'fındık, hazelnut, hazelnuts',
  'us-badem': 'badem, almond, almonds',
  'us-vanilyali-dondurma': 'dondurma, vanilyalı dondurma, ice cream, vanilla ice cream',
  'us-sade-kek': 'kek, sade kek, cake, sponge cake',
  'us-kakaolu-kek': 'kakaolu kek, çikolatalı kek, chocolate cake',
  'us-cheeseburger': 'çizburger, cheeseburger',
  'us-hamburger': 'hamburger, burger',
  'us-nugget': 'tavuk nugget, nugget, chicken nugget',
  'us-kizarmis-tavuk-gogsu': 'tavuk şinitzel, şinitzel, kızarmış tavuk, çıtır tavuk, breaded chicken, fried chicken, chicken schnitzel, crispy chicken',
  'us-peynirli-pizza': 'pizza, peynirli pizza, margarita pizza, margherita pizza, cheese pizza',
  'dy-teriyaki': 'teriyaki tavuk, tavuk teriyaki, teriyaki chicken',
  'dy-tavuk-kori': 'körili tavuk, tavuk köri, curry chicken, chicken curry',
  'dy-krep': 'krep, crepe, crepes',
  'dy-kruvasan': 'kruvasan, croissants',
  'dy-kalamar': 'kalamar, kalamar tava, fried squid, calamari',
};

/** Listedeki adın söylenebilecek parçaları: "Çırpılmış yumurta / omlet", "Gnocchi (patatesli makarna)" → ayraç içi sayılmaz @param {string} s */
export const spoken = (s) => s.replace(/\([^)]*\)/g, ' ').split('/').map((x) => x.trim()).filter(Boolean);
/** Modele söylenen adlar: bütün katalog ve Türkiye'de sık yenen öteki yiyecekler. Kimlik verilmez; dünya mutfağının kalanını model kendi adıyla yazar */
const ALSO = 'us-cirpilmis-yumurta us-somon us-ton-baligi us-marul us-roka us-kirmizi-biber us-mantar-sote us-brokoli us-patates-puresi us-haslanmis-patates us-haslanmis-misir us-salatalik-tursusu us-biber-tursusu us-coleslaw us-domatesli-makarna us-hamburger us-cheeseburger us-peynirli-pizza us-kizarmis-tavuk-gogsu us-tavuk-but us-nugget us-dana-sosis us-dana-salam us-hindi-fume us-biftek us-filtre-kahve us-latte us-sade-kek us-kakaolu-kek us-cheesecake us-vanilyali-dondurma us-kivi us-badem us-kayisi us-kuru-incir us-findik-kremasi dy-bolonez dy-teriyaki dy-tavuk-kori dy-krep dy-kruvasan dy-kalamar dy-midye dy-lahana-sarmasi dy-krem-karamel dy-falafel';
export const DIARY_NAMES = [...CATALOG, ...usda.foods.filter((f) => ALSO.split(' ').includes(f.id)).sort((a, b) => ALSO.indexOf(a.id) - ALSO.indexOf(b.id))].map((f) => spoken(f.name)[0]);
/** Hangi hayvan: söylenen ve listedeki yemek çelişirse eşleşme kabul edilmez */
const CHICKEN = /chicken|poultry|turkey\b|hen\b|tavuk|pilic|hindi\b/;
const FISH = /\bfish|salmon|anchov|sea ?bass|bream|trout|tuna|mackerel|shrimp|prawn|squid|calamari|mussel|seafood|balig|balik|levrek|hamsi|somon|karides|kalamar|midye/;
const RED = /\b(?:beef|lamb|mutton|veal|meat|meatballs?|steak|kofte|kofteli|kiyma|kiymali|etli|et|dana|kuzu)\b/;
/** @param {string} s */
const meatOf = (s) => (CHICKEN.test(s) ? 'tavuk' : FISH.test(s) ? 'deniz' : RED.test(s.replace(/\b(?:no|without) meat\b/g, '')) ? 'et' : '');

/** Domuz: görüldüyse ya da söylendiyse domuzsuz yemeğe bağlanmaz, uyarı gizlenmez */
const PORK = /\b(?:pork|ham|bacon|pepperoni|prosciutto|chorizo|domuz|jambon|pancetta)\b/;

/** @type {Map<string, { id: string, meat: string, pork: boolean }>} */
const exact = new Map();
/** @type {Map<string, { id: string, meat: string, pork: boolean }>} */
const loose = new Map();
const LIST = [...CATALOG, ...usda.foods].map((f) => {
  const all = [...spoken(f.name), ...spoken(f.nameEn ?? FOOD_NAMES_EN[f.id] ?? '')];
  return { id: f.id, all, pork: f.pork === true, meat: f.diet === 'deniz' ? 'deniz' : f.diet === 'et' ? { tavuk: 'tavuk', deniz: '' }[meatOf(plain(all.join(' ')))] ?? 'et' : '' };
});
// Listedeki adlar önce, sonra elle yazılanlar: biri ötekinin adını alamaz
for (const said of [false, true]) for (const f of LIST) for (const s of said ? (SAID[f.id] ?? '').split(',') : f.all) {
  const k = keyOf(heavy(s)), rest = light(s);
  if (k && !exact.has(k)) exact.set(k, f);
  // Tek sözcük kalıyorsa yalın ad başka yemeğin olabilir: "soslu tavuk" → "tavuk"
  if (rest.length > 1 && !loose.has(keyOf(rest))) loose.set(keyOf(rest), f);
}

/** Etsiz yemeğin etlisi ayrı kayıttır: fotoğrafta et görülüyorsa o yazılır */
const WITH_MEAT = { 'kuru-fasulye': 'etli-kuru-fasulye', nohut: 'etli-nohut', sarma: 'etli-sarma' };

/**
 * @param {string} name  modelin söylediği ad (Türkçe ya da uygulamanın dili)
 * @param {string} [en]  İngilizce adı
 * @param {string} [seen]  modelin fotoğrafta gördüğü: çelişkiyi yakalar
 * @returns {string | null}
 */
export function foodId(name, en = '', seen = '') {
  // Rengi söylenmeyen zeytin: gördüğünü yazdığı yerden
  if (/^(?:zeytin|zeytinler|olives?)$/.test(plain(name))) return /green|yesil/.test(plain(`${en} ${seen}`)) ? 'yesil-zeytin' : 'siyah-zeytin';
  const [tr, eng] = [meatOf(plain(name)), meatOf(plain(en))];
  if (tr && eng && tr !== eng) return null;
  const said = tr || eng || meatOf(plain(seen));
  const pork = PORK.test(plain(`${name} ${en} ${seen}`).replace(/\b(?:no|without) (?:pork|ham|bacon)\b/g, ''));
  const ok = (hit) => {
    if (!hit || (pork && !hit.pork)) return null;
    if (WITH_MEAT[hit.id] && said === 'et' && !/sausage|sucuk|sosis/.test(plain(`${name} ${en} ${seen}`))) return WITH_MEAT[hit.id];
    return !said || !hit.meat || said === hit.meat ? hit.id : null;
  };
  for (const wide of [false, true]) for (const s of [name, en]) {
    // Türkçede "pasta" kektir; makarnaysa İngilizcesi söyler
    if (s === name && en && /\bpasta/.test(plain(s))) continue;
    const k = keyOf(wide ? light(s) : heavy(s)), id = k && ok(exact.get(k) ?? (wide ? loose.get(k) : undefined));
    if (id) return id;
  }
  return null;
}
