/**
 * Yaygın ama yemek listesinde kendisi olmayan yiyecekler (`normalizeTr` biçiminde). Yazarak eklemede yazım hatası sayılmazlar ve yalnız adı
 * geçen başka bir yemeğe dönüşmezler: "salam" çoban salatası, "kabak" kabak mücveri değildir. Listeye böyle bir yemek eklenirse sözcük buradan çıkar.
 */
export const UNLISTED = new Set(
  `salam jambon fume kavurma rosto kokorec iskembe paca sirdan kelle kiyma kusbasi kaz ordek bildircin palamut lufer istavrit sardalya uskumru alabalik mezgit morina ton ahtapot yengec istakoz barbun kefal sazan turna kalkan bobrek dalak yurek kol
  labne kaymak krema cokelek hellim tulum tursu lahana turp pancar kabak balkabagi patlican misir biber kapya mantar sogan sarimsak kereviz semizotu pazi marul roka maydanoz dereotu nane brokoli brokkoli kuskonmaz borulce salgam
  ayva dut bogurtlen ahududu greyfurt limon ananas mango kivi kumkuat keciboynuzu kestane kaju fistik kek kraker galeta grisini gofret jelibon pismaniye sakiz puding pasta
  nescafe espresso raki viski votka cin likor boza sahlep salep gazoz ihlamur adacayi hardal sirke margarin sos un tuz nisasta kinoa karabugday musli tofu soya bar hashas keten chia susam
  salami ham tuna cod trout mackerel sardine sardines crab lobster shrimp clam oyster scallop duck goose veal venison bison rabbit flank perch bear
  pickle pepper corn pea beet turnip radish leek celery cabbage kale chard lettuce arugula mushroom zucchini eggplant pumpkin squash artichoke asparagus sprout garlic mint ginger onion fennel yam
  lemon lime grapefruit pineapple coconut cranberry cranberries raspberry raspberries blackberry blackberries mulberry guava papaya lychee passionfruit pearl prune cashew pecan macadamia peanut flax
  cake cupcake stew gravy cream custard jelly syrup candy gum marshmallow tortilla cracker muesli mustard sauce dip batter bitter better macaroon slush tots puri pita powder shake cottage ricotta goat brie gouda provolone mozzarella parmesan
  cider gin rum tequila whiskey vodka brandy champagne liqueur sprite matcha mocha cappuccino soy margarine barley millet tempeh seitan miso seaweed wasabi seed nut flour starch vinegar salt`.split(/\s+/),
);

/** İkisi tek yiyecektir ve listede yoktur; sözcüklerinden biri listedeki başka bir yemeği çağırır */
export const UNLISTED_PAIRS = new Set([
  'ton baligi', 'tuna fish', 'domates sosu', 'tomato sauce', 'bal kabagi', 'tavuk but', 'tavuk budu', 'yer elmasi', 'yer fistigi', 'trabzon hurmasi', 'et suyu', 'fume et', 'kuru et', 'tarhana otu', 'krem peynir', 'yas pasta', 'kuru pasta', 'brussels sprouts', 'hot dog', 'pot roast', 'sour cream', 'cream cheese', 'cottage cheese', 'goat cheese', 'blue cheese',
  'chocolate milk', 'almond milk', 'soy milk', 'oat milk', 'rice milk', 'coconut milk', 'almond butter', 'cashew butter', 'banana bread', 'garlic bread', 'pita bread', 'egg salad', 'fruit salad', 'bean salad', 'tomato salad',
]);
