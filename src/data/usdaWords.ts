/**
 * USDA listesindeki adlar İngilizcedir. Türkçe yazılan aramada kelimenin kökü burada bulunursa karşılığı da aranır.
 * Kökler `normalizeTr` biçimindedir (küçük harf, aksansız); en uzun eşleşen kök kullanılır.
 */
const RAW = `
et:meat,beef|dana:beef,veal|kuzu:lamb|domuz:pork|tavuk:chicken|hindi:turkey|ordek:duck|biftek:steak|kofte:meatball,patty|kiyma:ground|sosis:sausage,frankfurter|sucuk:sausage|jambon:ham|pastirma:bacon,pastrami|salam:salami|ciger:liver
balik:fish|somon:salmon|ton:tuna|karides:shrimp|midye:mussels,clams|kalamar:squid,calamari|yengec:crab|sardalya:sardines|morina:cod|istakoz:lobster|alabalik:trout|uskumru:mackerel
yumurta:egg|omlet:omelet|haslanmis:boiled|haslama:boiled|cirpilmis:scrambled|kizarmis:fried|kizartma:fried,fries|izgara:grilled,broiled|firin:baked,roasted|cig:raw|buharda:steamed|dondurulmus:frozen|konserve:canned|kuru:dried|tutsulenmis:smoked|tutsulu:smoked
sut:milk|peynir:cheese|yogurt:yogurt|kefir:kefir|krema:cream|tereyag:butter|dondurma:ice cream|ayran:buttermilk|kasar:cheddar|lor:cottage,ricotta|eritme:processed
ekmek:bread|tost:toast,grilled|sandvic:sandwich|simit:bagel|corek:roll,bun|kruvasan:croissant|pogaca:roll|borek:pastry|pide:pita|lavas:wrap,tortilla|kraker:cracker|grisini:breadsticks|galeta:crackers
pirinc:rice|pilav:rice|bulgur:bulgur|makarna:pasta,macaroni|eriste:noodles|noodle:noodles|spagetti:spaghetti|lazanya:lasagna|yulaf:oatmeal,oats|misir:corn|gevrek:cereal|musli:muesli,granola|kinoa:quinoa|kuskus:couscous|patlamis:popcorn|irmik:semolina|un:flour
corba:soup|guvec:stew,casserole|salata:salad|sos:sauce|pizza:pizza|hamburger:hamburger|burger:burger|durum:wrap|taco:taco|cips:chips|sushi:sushi|kori:curry
domates:tomato|salatalik:cucumber|biber:pepper|patlican:eggplant|kabak:squash,zucchini|balkabagi:pumpkin|patates:potato|sogan:onion|sarimsak:garlic|havuc:carrot|ispanak:spinach|marul:lettuce|roka:arugula|lahana:cabbage|karnabahar:cauliflower|brokoli:broccoli|bezelye:peas|fasulye:beans|barbunya:beans|nohut:chickpeas|mercimek:lentils|bakla:fava|bamya:okra|pirasa:leek|kereviz:celery|turp:radish|pancar:beet|mantar:mushroom|enginar:artichoke|kuskonmaz:asparagus|sebze:vegetable|yesillik:greens|tursu:pickles|zeytin:olives|maydanoz:parsley|bruksel:brussels|misirli:corn
elma:apple|armut:pear|muz:banana|portakal:orange|mandalina:tangerine,clementine|limon:lemon|greyfurt:grapefruit|cilek:strawberries|kiraz:cherries|visne:cherries|uzum:grapes|karpuz:watermelon|kavun:cantaloupe,melon|seftali:peach|kayisi:apricot|erik:plum|incir:fig|nar:pomegranate|ananas:pineapple|mango:mango|kivi:kiwi|avokado:avocado|ahududu:raspberries|yabanmersini:blueberries|bogurtlen:blackberries|hurma:dates|hindistancevizi:coconut|meyve:fruit
badem:almonds|ceviz:walnuts|findik:hazelnuts|fistik:peanuts,pistachio|kaju:cashews|aycekirdegi:sunflower|cekirdek:seeds|kuruyemis:nuts|susam:sesame|chia:chia|keten:flax|tahin:tahini
cikolata:chocolate|kek:cake|kurabiye:cookie|biskuvi:cookie,biscuit|turta:pie|puding:pudding|sutlac:rice pudding|pankek:pancakes|waffle:waffle|krep:crepe|donut:doughnut|muffin:muffin|bal:honey|recel:jam,jelly|seker:sugar,candy|sekersiz:unsweetened,sugar free|tatli:dessert,sweet|surup:syrup|lokum:turkish,candy|pestil:fruit leather|jole:gelatin
su:water|cay:tea|kahve:coffee|meyvesuyu:juice|suyu:juice|kola:cola|gazoz:soft drink|limonata:lemonade|bira:beer|sarap:wine|raki:liqueur|viski:whiskey|votka:vodka|smoothie:smoothie|milkshake:milk shake|enerji:energy|protein:protein|soya:soy|bitkisel:plant,almond milk
zeytinyagi:olive oil|yag:oil,fat|mayonez:mayonnaise|ketcap:ketchup|hardal:mustard|sirke:vinegar|tuz:salt|margarin:margarine|humus:hummus|kirmizi:red|yesil:green|siyah:black|sari:yellow|yagsiz:nonfat,skim,fat free|yarimyagli:reduced fat|tam:whole|beyaz:white|esmer:brown|bugday:wheat|cavdar:rye|kepek:bran|glutensiz:gluten free|lifli:fiber|az:low
`;

export const USDA_WORDS: [root: string, english: string[]][] = RAW.trim()
  .split(/[\n|]/)
  .map((x) => x.split(':'))
  // Çoğul eki atılır: arama kelime başına bakar, "almond" hem "almonds" hem "almond milk" bulur
  .map(([root, en]) => [root, en.split(',').map((w) => w.replace(/(ie)?s$/, ''))] as [string, string[]])
  // Ünsüz yumuşaması: ekmek → ekmeği, şarap → şarabı, yoğurt → yoğurdu
  .flatMap(([root, en]) => {
    const soft = root.length > 3 && { k: 'g', p: 'b', t: 'd' }[root.slice(-1)];
    return soft ? ([[root, en], [root.slice(0, -1) + soft, en]] as [string, string[]][]) : ([[root, en]] as [string, string[]][]);
  })
  .sort((a, b) => b[0].length - a[0].length);
