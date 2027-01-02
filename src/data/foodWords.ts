/**
 * Yaygın ama yemek listesinde kendisi olmayan yiyecekler (`normalizeTr` biçiminde). Yazarak eklemede yazım hatası sayılmazlar ve yalnız adı
 * geçen başka bir yemeğe dönüşmezler: "salam" çoban salatası, "kabak" kabak mücveri değildir. Listeye böyle bir yemek eklenirse sözcük buradan çıkar.
 */
export const UNLISTED = new Set(
  `salam jambon fume kavurma rosto kokorec iskembe paca sirdan kelle kiyma kusbasi kaz ordek bildircin palamut lufer istavrit sardalya uskumru mezgit morina ton ahtapot yengec istakoz barbun kefal sazan turna kalkan bobrek dalak yurek kol
  labne kaymak krema cokelek hellim tulum lahana turp pancar kabak balkabagi patlican misir biber kapya sogan sarimsak kereviz semizotu pazi maydanoz dereotu nane brokoli brokkoli kuskonmaz borulce salgam
  ayva dut bogurtlen ahududu greyfurt limon mango kumkuat keciboynuzu fistik kek galeta grisini jelibon pismaniye sakiz pasta
  espresso raki viski votka cin likor boza sahlep salep hardal sirke margarin sos soslu un tuz nisasta kinoa karabugday musli tofu soya bar hashas keten chia susam
  salami ham sausage tuna cod trout mackerel sardine sardines crab lobster shrimp clam oyster scallop duck goose veal venison bison rabbit flank perch bear
  pickle pepper corn pea beet turnip radish leek celery cabbage kale chard mushroom zucchini eggplant pumpkin squash artichoke asparagus sprout garlic mint ginger onion fennel yam
  lemon lime grapefruit coconut cranberry cranberries raspberry raspberries blackberry blackberries mulberry guava papaya lychee passionfruit pearl cashew pecan macadamia peanut flax
  cake cupcake stew gravy cream custard jelly syrup candy gum marshmallow tortilla muesli mustard sauce dip batter bitter better macaroon slush tots puri pita powder shake cottage ricotta goat brie gouda provolone mozzarella parmesan
  noodle cider gin rum tequila whiskey vodka brandy champagne liqueur matcha mocha cappuccino soy margarine barley millet tempeh seitan miso seaweed wasabi seed nut flour starch vinegar salt`.split(/\s+/),
);

/** İkisi tek yiyecektir ve listede yoktur; sözcüklerinden biri listedeki başka bir yemeği çağırır */
export const UNLISTED_PAIRS = new Set([
  'tuna fish', 'domates sosu', 'tomato sauce', 'bal kabagi', 'yer elmasi', 'trabzon hurmasi', 'et suyu', 'fume et', 'kuru et', 'tarhana otu', 'krem peynir', 'krema peynir', 'yas pasta', 'kuru pasta', 'brussels sprouts', 'pot roast', 'sour cream', 'cream cheese', 'cottage cheese', 'goat cheese', 'blue cheese',
  'almond milk', 'soy milk', 'oat milk', 'rice milk', 'coconut milk', 'almond butter', 'cashew butter', 'banana bread', 'garlic bread', 'pita bread', 'egg salad', 'fruit salad', 'bean salad', 'tomato salad',
  'meyve suyu', 'fruit juice', 'dil peyniri', 'orgu peyniri', 'cecil peyniri', 'biber salcasi', 'sicak cikolata', 'soya kiymasi', 'misir cipsi', 'misir unu', 'domuz salami', 'ton balikli', 'tuna salad',
]);

/**
 * Listedeki bir yemeğin adının yalnız bir parçası olduğu hâlde tek başına da o yemeği anlatan sözcükler. Başka hiçbir parça yemeği çağırmaz:
 * "sebze" sebze çorbası, "beef" biftek değildir. Adında birkaç sözcük geçen yeni bir yemek eklenince bakılmalı.
 */
export const ENOUGH = new Set([
  'patates', 'pirinc', 'bulgur', 'helvasi', 'halva', 'ezogelin', 'tarhana', 'yayla', 'mercimek', 'adana', 'coban', 'mevsim', 'sezar', 'sarma', 'ispanak', 'midye', 'mucver', 'mucveri', 'musakka', 'pekmez', 'pekmezi', 'salca', 'salcasi', 'kurabiye', 'bolonez', 'kumpir', 'manti', 'karisik kuruyemis', 'kozlenmis patlican', 'roasted eggplant', 'kizartmasi',
  'ranch', 'tempura', 'teriyaki', 'wonton', 'miso', 'bors', 'kung pao', 'paella', 'pretzel', 'plantain', 'pho', 'kadayif', 'whole wheat',
  'blt', 'barbeku', 'barbecue', 'kebap', 'fries', 'kebab', 'kashar', 'lavash', 'pogaca', 'chili', 'dosa', 'calzone', 'lasagna', 'ramen', 'gnocchi', 'ravioli', 'minestrone', 'dumplings', 'bao', 'naan', 'gyro', 'tamale', 'smoothie', 'milkshake', 'pepperoni', 'nuggets', 'biryani', 'empanada', 'stroganoff', 'strudel', 'quiche', 'flan', 'eclair',
]);

/** Etin hangi hayvandan olduğu: "fish curry" tavuk körisi değildir. Kıyma ve "et" dana ya da kuzu olabilir. */
export const ANIMALS: Record<string, string> = {
  tavuk: 'tavuk', tavuklu: 'tavuk', pilic: 'tavuk', chicken: 'tavuk', hindi: 'hindi', turkey: 'hindi',
  et: 'et', etli: 'et', dana: 'et', kiyma: 'et', kiymali: 'et', kusbasili: 'et', beef: 'et', meat: 'et', steak: 'et', burger: 'et', hamburger: 'et', cheeseburger: 'et', cizburger: 'et', kuzu: 'kuzu', lamb: 'kuzu',
  balik: 'balik', balikli: 'balik', somon: 'balik', hamsi: 'balik', levrek: 'balik', ton: 'balik', fish: 'balik', salmon: 'balik', tuna: 'balik', cod: 'balik', karides: 'karides', karidesli: 'karides', shrimp: 'karides',
  domuz: 'domuz', pork: 'domuz', ham: 'domuz', bacon: 'domuz', sausage: 'domuz',
};

/** Önüne çeşidi gelen yemekler: "fish tacos", "kuzu güveç", "blueberry muffin" tek yemektir */
export const TYPED = new Set([
  'ciger', 'cigeri', 'pirzola', 'biftek', 'bonfile', 'liver', 'chop', 'steak', 'guvec', 'sote', 'doner', 'durum', 'pide', 'burger', 'pizza', 'lazanya', 'kebap', 'sis', 'tandir', 'kavurma', 'yahni', 'kapama', 'corba', 'kori', 'noodle', 'ramen', 'sushi', 'taco', 'burrito', 'sandvic', 'omlet', 'borek', 'pogaca', 'kek', 'turta', 'kurabiye', 'smoothie', 'milkshake', 'dondurma', 'pankek',
  'muffin', 'pancake', 'hamburger', 'cheeseburger', 'curry', 'omelet', 'wrap', 'quesadilla', 'enchilada', 'lasagna', 'pasta', 'dumpling', 'shake', 'cookie', 'brownie', 'donut', 'doughnut', 'waffle', 'crepe', 'quiche', 'kebab', 'casserole', 'risotto', 'roll', 'stick', 'finger', 'nugget', 'pudding', 'bagel', 'croissant', 'scone',
  'oatmeal', 'latte', 'tart', 'strudel', 'biryani', 'paella', 'tempura', 'chili', 'skewer', 'patty', 'ravioli', 'gnocchi', 'yogurt', 'chowder', 'empanada', 'tamale', 'samosa', 'parm', 'bite', 'bowl',
]);
