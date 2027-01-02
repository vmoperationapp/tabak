import { ANIMALS, ENOUGH, EVERYDAY, TYPED, UNLISTED, UNLISTED_PAIRS } from '../data/foodWords';
import { typicalPortion } from '../data/typical';
import { lang, type Lang } from './i18n';
import { asGuess, makeItem, resizeGuess } from './portions';
import { GENERIC, genericKey, normalizeTr, PORK_SAID, SYNONYMS } from './search';
import type { Food, MealItem, PortionGuess } from './types';
import { editDistance, stem, wordScore } from './words';

/**
 * Serbest metinden öğün: "2 yumurta, 1 dilim ekmek ve bir bardak çay". Dikteyle yazılan metinde virgül
 * olmayabilir; sayılar ve yemek adları da ayırıcı sayılır. Tamamı cihazda, kurala dayalı çalışır.
 * Sonuç her zaman kullanıcı onayından geçer; anlaşılamayan sözcükler gizlenmez.
 */
export interface ParsedItem {
  item: MealItem;
  food: Food;
  /** Aynı sözcüklere uyan başka yemekler */
  alternatives: Food[];
  /** Miktar söylenmedi ya da kesin değil; tipik porsiyondan hesaplandı */
  assumed: boolean;
}

export interface ParsedText {
  items: ParsedItem[];
  unknown: string[];
  /** İçilen su da söylendi; öğün kalemi değildir */
  water?: true;
}

const NUMBERS: Record<string, number> = {
  bir: 1, bi: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10,
  yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90, yuz: 100, duzine: 12,
  birer: 1, ikiser: 2, ucer: 3, dorder: 4, beser: 5, altisar: 6, yarimsar: 0.5,
  yarim: 0.5, ceyrek: 0.25, twenty: 20, thirty: 30, fifty: 50, hundred: 100, dozen: 12,
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, quarter: 0.25,
};
/** Tartı ve hacim: bir birimin gramı (1 ml = 1 g sayılır) */
const WEIGHT: Record<string, number> = {
  g: 1, gr: 1, gram: 1, grams: 1, ml: 1, mililitre: 1, cl: 10, dl: 100,
  kg: 1000, kilo: 1000, kilogram: 1000, litre: 1000, lt: 1000, l: 1000, liter: 1000,
  oz: 28.35, ounce: 28.35, ounces: 28.35, floz: 29.57, lb: 453.6, lbs: 453.6, pound: 453.6, pounds: 453.6,
};
/** Ölçü sözcüğü → ölçü adında aranacak kökler (Türkçe ve İngilizce adlar için) */
const UNITS: Record<string, string[]> = {
  dilim: ['dilim', 'slice'], slice: ['slice', 'dilim'], slices: ['slice', 'dilim'],
  kup: ['kup', 'cube'], cube: ['cube', 'kup'], cubes: ['cube', 'kup'], top: ['top', 'scoop'], scoop: ['scoop', 'top'], scoops: ['scoop', 'top'], halka: ['halka', 'ring'], ring: ['ring', 'halka'], rings: ['ring', 'halka'],
  fileto: ['fileto', 'fillet'], fillet: ['fillet', 'fileto'], fillets: ['fillet', 'fileto'], kibrit: ['kibrit', 'matchbox'],
  kase: ['kase', 'bowl'], bowl: ['bowl', 'kase'], bowls: ['bowl', 'kase'],
  bardak: ['bardak', 'bardag', 'glass', 'cup'], bardagi: ['bardag', 'glass', 'cup'], glass: ['glass', 'bardag'], glasses: ['glass', 'bardag'], cup: ['cup', 'bardag', 'glass', 'mug'], cups: ['cup', 'bardag', 'glass', 'mug'], kupa: ['kupa', 'mug'], mug: ['mug', 'kupa'], mugs: ['mug', 'kupa'],
  porsiyon: ['porsiyon', 'serving', 'portion'], serving: ['serving', 'portion', 'porsiyon'], servings: ['serving', 'portion', 'porsiyon'], portion: ['serving', 'portion', 'porsiyon'], portions: ['serving', 'portion', 'porsiyon'], tabak: ['tabak', 'porsiyon', 'plate', 'serving', 'portion'], plate: ['plate', 'serving', 'portion', 'porsiyon'], plates: ['plate', 'serving', 'portion', 'porsiyon'],
  adet: ['adet', 'piece', 'orta', 'medium'], tane: ['adet', 'piece', 'orta', 'medium'], piece: ['piece', 'adet'], pieces: ['piece', 'adet'],
  kasik: ['kasig', 'spoon'], kasigi: ['kasig', 'spoon'], spoon: ['spoon', 'kasig'], spoons: ['spoon', 'kasig'], tbsp: ['tablespoon'], tsp: ['teaspoon'], tablespoon: ['tablespoon', 'yemek kasig'], tablespoons: ['tablespoon', 'yemek kasig'], teaspoon: ['teaspoon', 'cay kasig', 'tatli kasig'], teaspoons: ['teaspoon', 'cay kasig', 'tatli kasig'], dessertspoon: ['dessert spoon', 'tatli kasig'],
  parca: ['parca', 'adet', 'dilim', 'piece', 'slice'], kare: ['kare', 'parca', 'adet', 'dilim', 'piece', 'slice'], square: ['square', 'piece', 'slice', 'parca', 'dilim'], squares: ['square', 'piece', 'slice', 'parca', 'dilim'],
  dis: ['dis', 'clove'], clove: ['clove', 'dis'], cloves: ['clove', 'dis'], demet: ['demet', 'bunch'], bunch: ['bunch', 'demet'], tutam: ['tutam', 'pinch'], pinch: ['pinch', 'tutam'],
  avuc: ['avuc', 'handful'], handful: ['handful', 'avuc'], handfuls: ['handful', 'avuc'], kepce: ['kepce', 'ladle'], ladle: ['ladle', 'kepce'], ladles: ['ladle', 'kepce'], fincan: ['fincan', 'cup'], paket: ['paket', 'pack'], pack: ['pack', 'bag', 'paket'], packs: ['pack', 'bag', 'paket'], packet: ['pack', 'bag', 'paket'], packets: ['pack', 'bag', 'paket'], bag: ['bag', 'pack', 'paket'], bags: ['bag', 'pack', 'paket'], kutu: ['kutu', 'can', 'carton'], sise: ['sise', 'bottle'],
  yaprak: ['yaprak', 'leaf'], leaf: ['leaf', 'yaprak'], leaves: ['leaf', 'yaprak'],
  can: ['can', 'kutu'], cans: ['can', 'kutu'], bottle: ['bottle', 'sise'], bottles: ['bottle', 'sise'], kadeh: ['kadeh', 'glass'],
};
/** "yemek kaşığı", "su bardağı" gibi ikili ölçülerin ilk sözcüğü */
const UNIT_PREFIX = new Set(['yemek', 'tatli', 'cay', 'su', 'corba']);
/** Kaşık ve bardakların birbirine oranı: yemeğin yalnız öbür boyda ölçüsü varsa kullanılır */
const SPOON: Record<string, number> = { yemek: 15, corba: 15, tatli: 10, cay: 5 };
const GLASS: Record<string, number> = { su: 200, cay: 100 };
/** Yemekte böyle bir ölçü yoksa kullanılan yaklaşık gram */
const ABOUT: Record<string, number> = { kasik: 15, kasigi: 15, spoon: 15, spoons: 15, tbsp: 15, tablespoon: 15, tablespoons: 15, tsp: 5, teaspoon: 5, teaspoons: 5, dessertspoon: 10, avuc: 30, handful: 30, handfuls: 30, kepce: 130, ladle: 130, ladles: 130 };
const PIECE = /^(adet|tane|pieces?|parca)$/;
/** Yemekte yoksa sayısı porsiyonla çarpılmayan ölçüler: "3 dilim tost" üç tost değildir */
const PART = /^(parca|kare|squares?|pieces?|dilim|slices?|kup|cubes?|top|scoops?|halka|rings?|fileto|fillets?|kibrit|yaprak|leaf|leaves)$/;
/** Taneyi değil kabı ya da birkaç taneyi anlatan ölçü adları */
const BULK = /porsiyon|portion|serving|order|kase|bowl|tabak|plate|cup|barda[kg]|glass|avuc|handful|ounce|paket|pack|bag|kap\b|container|kutu|can\b|carton|sise|bottle|kadeh|fincan|kepce|ladle|kasig|spoon|tutam|pinch|demet|bunch|yarim|half|ceyrek|quarter/;
/** Taneyle sayılan ama USDA'da bizim yediğimiz biçimin tane ağırlığı bulunmayanlar: çok sayıda söylenirse tek tipik porsiyon, tahmin işaretiyle */
const COUNTED = new Set(['manti', 'hamsi', 'bamya', 'kuzu-sis', 'izmir-kofte', 'leblebi', 'aycekirdegi', 'kabak-cekirdegi']);
/** Dilimle ölçülen ama bütün ya da yarım diye söylenenlerin bütünü (g); yaklaşıktır */
const WHOLE: Record<string, number> = { 'beyaz-ekmek': 200, 'tam-bugday-ekmegi': 200, 'us-avokado': 150, 'us-peynirli-pizza': 800, 'us-pepperoni-pizza': 800 };
const SIZES: Record<string, PortionGuess> = { az: 'small', azicik: 'small', birazcik: 'small', little: 'small', bol: 'large', bolca: 'large', cok: 'large', lots: 'large', plenty: 'large' };
/** Ölçüden önce gelince ölçünün parçasıdır: "ince dilim", "large slice" */
const UNIT_ADJ = new Set(['ince', 'kalin', 'buyuk', 'kucuk', 'dolu', 'thin', 'thick', 'large', 'small', 'big', 'full']);
/** Söylenen boy, yemeğin öyle bir ölçüsü varsa onu seçer: "small latte" */
const BOY: Record<string, 'small' | 'medium' | 'large'> = { kucuk: 'small', small: 'small', orta: 'medium', medium: 'medium', buyuk: 'large', large: 'large', big: 'large' };
const BOYS = { small: /\b(kucuk|small)\b/, medium: /\b(orta|medium|regular)\b/, large: /\b(buyuk|large)\b/ };
/** Yemeği değiştirmeyen nitelik: Türk kahvesi ve çay listede zaten şekersizdir */
const PLAIN = new Set(['sade', 'sekersiz', 'plain', 'black', 'unsweetened', 'cig', 'taze', 'raw', 'fresh', 'pan', 'deep', 'stir', 'air', 'oven']);
/** Ardından yemek gelince tek başına yemek olmayan nitelik: "yeşil elma" zeytin ve elma değildir. Uyan yemek yoksa anlaşılamayan diye bildirilir. */
const QUALITY = new Set(['karisik', 'mixed', 'beyaz', 'siyah', 'yesil', 'kirmizi', 'esmer', 'kuru', 'butun', 'dana', 'white', 'green', 'red', 'brown', 'whole', 'full', 'dried', 'light', 'sweet']);
/**
 * Pişirme sözcükleri. Tek başına yemek değil, yanındaki yemeğin niteliğidir; aynı satırdakiler birbirinin yerine geçer.
 */
const COOKING = [
  ['izgara', 'izgarada', 'mangalda', 'grilled', 'broiled'],
  ['kozlenmis', 'kozleme', 'kozde', 'roasted'],
  ['haslanmis', 'haslama', 'pismis', 'buharda', 'bugulama', 'boiled', 'cooked', 'poached', 'steamed'],
  ['firinda', 'firin', 'firinlanmis', 'baked', 'roast', 'roasted'],
  ['kizarmis', 'kizartma', 'kizartmasi', 'kizartilmis', 'sahanda', 'tavada', 'tava', 'fried'],
  ['kavrulmus', 'roasted', 'toasted'],
];
const COOK = new Set(COOKING.flat());
const RAW = /^(cig|raw)$/;
/** Söylenmezse hangi yiyecek olduğu bilinmeyen renk: "biber" kırmızı biber de karabiber de olabilir */
const COLOUR = /^(beyaz|siyah|yesil|kirmizi|white|black|green|red)$/;
const FRIED = new Set(COOKING[4]);
/** Yemekten sonra da söylenenler: "somon ızgara", "ciğer tava" */
const COOK_AFTER = new Set(['izgara', 'kozleme', 'haslama', 'bugulama', 'firin', 'kizartma', 'tava']);
/** Adın söylenmeyen kısmında bunlar varsa yemek yine aynıdır: "ekmek" → Beyaz ekmek */
const SAME = new Set([
  'butun', 'beyaz', 'siyah', 'yesil', 'kirmizi', 'esmer', 'tam', 'bugday', 'kuru', 'taze', 'toz', 'sade', 'ici', 'et', 'dana', 'kuzu', 'tavuk', 'gogsu', 'cipura', 'peyniri', 'haslanmis', 'pismis',
  'white', 'black', 'green', 'red', 'brown', 'whole', 'wheat', 'plain', 'dried', 'dry', 'rolled', 'shelled', 'beef', 'lamb', 'chicken', 'breast', 'light', 'meat', 'only', 'or', 'bream', 'boiled', 'cooked', 'coated', 'raw', 'fresh',
]);
/**
 * Yağ oranı niteliktir, miktar değildir: "yarım yağlı süt" yarım süt değil. Her söylenişi cümlede de yemek adında da aynı tek sözcük olur;
 * listede o oran varsa adla tutar, yoksa anlaşılamayan diye bildirilir.
 */
const FAT: [string, RegExp][] = [
  ['yagsiz', /^(yagsiz|skim(med)?|(non|zero) ?fat|fat ?free)(?= |$)/],
  ['azyagli', /^(az yagli|low ?fat)(?= |$)/],
  ['yarimyagli', /^(yarim? ?yagli|semi ?skim(med)?|(half|reduced) ?fat)(?= |$)/],
  ['ortayagli', /^(orta yagli|medium fat)(?= |$)/],
  ['tamyagli', /^((tam ?)?yagli|full ?(fat|cream)|whole(?= (milk|yogh?urts?)( |$)))(?= |$)/],
];
const FAT_WORDS = new Set(FAT.map(([n]) => n));
function fatLevel(words: string[]): { n: string; size: number } | undefined {
  const s = words.slice(0, 3).join(' ');
  for (const [n, form] of FAT) {
    const m = form.exec(s);
    if (m) return { n, size: m[0].split(' ').length };
  }
  return undefined;
}
const WATER = new Set(['su', 'water', 'waters']);
const WATER_ADJ = new Set(['sicak', 'soguk', 'ilik', 'kaynar', 'hot', 'cold', 'warm', 'boiling', 'icme', 'tap', 'still']);
const CALORIES = /^(kcal|kalori\w*|cal|calories?)$/;
const STOP = new Set([
  'biraz', 'x', 'birkac', 'few', 'icinde', 'bide', 'de', 'da', 'icin', 'tam',
  'ekle', 'kaydet', 'boy', 'dogranmis', 'rendelenmis', 'kiyilmis', 'dovulmus', 'eritilmis', 'silme', 'tepeleme', 'dolusu',
  'bugun', 'dun', 'sabah', 'oglen', 'ogle', 'oglenleyin', 'aksam', 'kahvaltida', 'kahvalti', 'ogun', 'ara', 'ogunde', 'ana', 'iftar', 'iftarda', 'sahur', 'sahurda', 'sadece', 'yalnizca', 'yalniz',
  'falan', 'filan', 'iste', 'sey', 'seyler', 'hani', 'yani', 'galiba', 'sanirim', 'herhalde', 'belki', 'yaklasik', 'gec', 'erken', 'erkenden', 'gunde', 'kere', 'kez', 'defa', 'suda', 'late', 'early', 'later', 'maybe', 'about', 'around', 'roughly', 'stuff', 'times',
  'dir', 'tanesi', 'kadar', 'did', 'do', 'eat', 'any', 'just', 'only', 'of', 'some', 'the', 'i', 'for', 'breakfast', 'lunch', 'dinner', 'supper', 'brunch', 'today', 'instead',
]);
/** Bu sözcükler yeni bir yemeğe geçildiğini gösterir */
const BREAKS = new Set(['ve', 'and', 'ile', 'with', 'arti', 'plus', 'yaninda', 'yanina', 'icine', 'uzerine', 'ustune', 'just', 'had', 'drank', 'then', 'also', 'ayrica', 'ama', 'fakat', 'ancak']);
/** Cümlenin bittiği yer: sonraki olumsuzluk öncekileri etkilemez */
const CLAUSE_END = new Set([
  'sadece', 'yalnizca', 'yalniz', 'just', 'only', 'yedim', 'yedik', 'yemisim', 'yiyip', 'yiyorum', 'ictim', 'ictik', 'icmisim', 'icip', 'iciyorum', 'aldim', 'bitirdim', 'koydum', 'ekledim', 'surdum', 'vardi', 'sonra',
  'ate', 'had', 'drank', 'then', 'ama', 'fakat', 'ancak',
]);
for (const w of CLAUSE_END) BREAKS.add(w);
/** "yemedim", "içmiyorum", "almadan": önündeki yemek yenmemiştir */
const NOT_EATEN = /^(ye|yiye|ic|ice|al|ala|at|koy|yap|et|iste|kat|kullan|tuket|ekle|sur|dok|serp)(m[ea]d[iea]\w*|m[ea]m|m[iu]yor\w*)$/;
/** Kendinden önceki yemeği çıkarır: "ekmek yok", "şeker olmadan" */
const NOT_BEFORE = new Set(['yok', 'yoktu', 'degil', 'degildi', 'haric', 'olmadan', 'yerine']);
/** Ardından gelen yemekleri çıkarır */
const NOT_AFTER = new Set(['hic', 'hicbir', 'no', 'not', 'without', 'neither', 'nor', 'never', 'didnt', 'dont', 'havent', 'hadnt', 'skipped', 'skip']);
const OR = new Set(['or', 'veya', 'ya', 'yahut']);
/** Bunlar fiili değil yalnız ardındaki yemeği olumsuz yapar */
const NOT_ONE = new Set(['hic', 'hicbir', 'no', 'without', 'neither', 'nor', 'ne']);
/** Bir yemek türünün adı: o türden yemeğin adının yanında ayrıca söylenirse ikinci yemek değildir ("spaghetti bolognese", "pizza margarita") */
const KIND = /^(corba|soup|salata|salad|makarna|pasta|spaghetti|spagetti|penne|macaroni|pizza|burger|kofte|borek|pilav|rice|tost|sandvic|sandwich|noodles?|kebap|kebab|doner|durum|tatli|kahve|coffee|peynir|cheese|ekmek|bread)$/;
const PASTA = ['pasta', 'makarna', 'spaghetti', 'spagetti', 'penne', 'macaroni'];

/** Görevi belli sözcükler: eki atılıp yemeğe çevrilmez */
const RESERVED = new Set([...Object.keys(NUMBERS), ...Object.keys(WEIGHT), ...Object.keys(UNITS), ...Object.keys(SIZES), ...Object.keys(BOY), ...PLAIN, ...QUALITY, ...STOP, ...BREAKS, ...NOT_BEFORE, ...NOT_AFTER]);

interface Token {
  raw: string;
  n: string;
  num?: number;
  /** Adında "with", "and" ya da "ve" geçen yemek, tek parça */
  food?: Food;
}

/** "2-3 köfte" ikisinin ortasıdır; "3-1" gibi aralık olmayan yazımda sonuncusu geçerli */
const range = (a: string, b: string) => String(Number(b) > Number(a) ? (Number(a) + Number(b)) / 2 : Number(b));

/** Yönelme, bulunma ve iyelik eki: "süte", "ekmeğe", "çorbada", "kahvem". Yalnız geriye bilinen bir sözcük kalıyorsa atılır. */
function bare(word: string, known: Set<string>): string {
  if (known.has(word) || unlisted(word) || COOK.has(word) || Object.hasOwn(GENERIC, word)) return word;
  for (const end of ['nda', 'nde', 'na', 'ne', 'imi', 'umu', 'ime', 'ima', 'uma', 'mi', 'mu', 'me', 'ma', 'da', 'de', 'ta', 'te', 'ya', 'ye', 'im', 'um', 'in', 'un', 'm', 'a', 'e']) {
    if (!word.endsWith(end) || word.length - end.length < 3) continue;
    const base = word.slice(0, -end.length);
    const hit = [base, base.replace(/g$/, 'k').replace(/b$/, 'p').replace(/d$/, 't')].find((w) => known.has(w) || Object.hasOwn(GENERIC, w));
    if (hit) return hit;
  }
  return word;
}

function tokenize(text: string, language: Lang, foods: Food[]): Token[] {
  const prepared = text
    .replace(language === 'en' ? /\b(\d{1,3}),(\d{3})\b/g : /\b([1-9]\d{0,2})\.(\d{3})\b/g, '$1$2')
    .replace(/(\d)[,.](\d)/g, '$1.$2')
    .replace(/(\d)\s*½/g, '$1.5')
    .replace(/½/g, ' yarım ')
    .replace(/¼/g, ' çeyrek ')
    .replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, (_, w: string, a: string, b: string) => String(Number(w) + Number(a) / Math.max(1, Number(b))))
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_, a: string, b: string) => String(Number(a) / Math.max(1, Number(b))))
    .replace(/(\d+(?:\.\d+)?)\s*(?:[-–]|\bto\b|\bor\b|\bveya\b|\bya da\b)\s*(\d+(?:\.\d+)?)/gi, (_, a: string, b: string) => range(a, b))
    .replace(/göz kararı|aldığı kadar/gi, ' ')
    .replace(/(\S+)\s*\((\S+l[ıiuü])\)/gi, '$2 $1')
    .replace(/\bfish (?:and|&) chips\b/gi, ' fried fish, french fries ')
    .replace(/\bcorn on (?:the )?cob\b/gi, 'corn')
    .replace(/\b(mac (?=\S+ cheese)|ham (?=\S+ cheese sandwich)|biscuits? (?=\S+ gravy))(?:and|&) /gi, '$1')
    .replace(/(\d)\s*['’]?\s*ş?[ea]r(?![a-zçğıöşü])/gi, '$1 ')
    .replace(/\b(?:instead of|rather than)\b/gi, ' without ')
    .replace(/\bsugar[- ]free\b/gi, 'sugarfree')
    .replace(/(?:%|(^|\s)yüzde)\s*(?=\d+(?:\.\d+)?\s*ya[gğ]l[ıi])/gi, '$1%')
    .replace(/(\d)\s*(?:%|percent\b)/gi, '$1% ')
    .replace(/\b(?:(tea|table|dessert)[ -]?)?spoon(?:ful)?s?\b/gi, (_, k = '') => ` ${k}spoon `)
    .replace(/\bfl\.?\s*oz\b|\bfluid ounces?\b/gi, ' floz ')
    .replace(/(?:\band|&) (?:a )?half\b/gi, ' buçuk ')
    .replace(language === 'en' ? /&| n(?= )/g : /&/g, language === 'en' ? ' and ' : ' ve ')
    .replace(/\b(half|quarter) (?:of )?(?:an?|the) /gi, '$1 ')
    .replace(/\ba (?:little(?: bit)?|bit)(?: of)?\b/gi, ' az ')
    .replace(/\b(?:a lot|lots|plenty) of\b/gi, ' bol ')
    .replace(/\ba (few|couple|dozen|handful)\b/gi, ' $1 ')
    .replace(/\bcouple\b/gi, '2')
    .replace(/(^|\s)[x×](?=\s*\d)/gi, '$1')
    .replace(/[()[\]:=*•×]/g, ' ')
    .replace(/(\d)(?=[a-zçğıöşü])/gi, '$1 ')
    .replace(/([a-zçğıöşü])(?=\d)/gi, '$1 ')
    .replace(/[,;+\n]|\.(?!\d)/g, ' | ');
  const known = vocabulary(foods);
  return prepared
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => {
      if (raw === '|') return { raw, n: '|' };
      if (/^\d+(\.\d+)?$/.test(raw)) return { raw: language === 'tr' ? raw.replace('.', ',') : raw, n: raw, num: Number(raw) };
      const word = normalizeTr(raw).replace(/\s/g, '');
      // İngilizce "butter on toast" on tane değildir, iki ayrı yemektir
      if (word === 'on' && language === 'en') return { raw, n: 'with' };
      // Türkçede "but" tavuk butudur
      if (word === 'but' && language === 'en') return { raw, n: 'ama' };
      // "balık ızgarası", "patates haşlaması"
      const n = Object.hasOwn(SYNONYMS, word) ? SYNONYMS[word] : !COOK.has(word) && COOK.has(stem(word)) ? stem(word) : language === 'tr' && !RESERVED.has(word) && !everyday(word) ? bare(word, known) : word;
      return { raw: language === 'tr' ? raw.replace(/(\d)\.(\d)/, '$1,$2') : raw, n, num: Object.hasOwn(NUMBERS, n) ? NUMBERS[n] : undefined };
    })
    .filter((x) => x.n !== '');
}

interface Indexed {
  food: Food;
  /** Adın ve ek adların her biri ayrı sözcük dizisidir; `core` virgülden önceki sözcük sayısı ("Carrot, raw": 1), `head` yemeğin türünü söyleyen sözcük ("Green beans in olive oil": beans) */
  names: { words: string[]; core: number; head: number; main: boolean }[];
}
const cache = new WeakMap<Food, Indexed>();
function indexed(food: Food): Indexed {
  let x = cache.get(food);
  if (!x) {
    const split = (s: string) => {
      const out: string[] = [];
      for (let rest = normalizeTr(s).split(' ').filter(Boolean); rest.length; ) {
        const fat = fatLevel(rest);
        out.push(fat?.n ?? rest[0]);
        rest = rest.slice(fat?.size ?? 1);
      }
      return out;
    };
    const count = (s: string) => split(s).length;
    const names = [food.name, ...(food.aliases ?? []), food.nameEn ?? ''].flatMap((n, i) => {
      const name = n.replace(/\(.*?\)/g, ' ');
      // "Süt (yarım yağlı)" yağ oranıyla da söylenir
      const noted = n.replace(/\((.*?)\)/g, ', $1');
      // "Çırpılmış yumurta / omlet" iki addır, "Tahıl / granola barı" tek
      return [...(/^\S+ \S+ \/ /.test(name) ? name.split(' / ') : [name]), ...(noted !== n && split(noted).some((w) => FAT_WORDS.has(w)) ? [noted] : [])].map((one) => {
        const core = one.split(',')[0];
        return { words: split(one), core: count(core), head: count(core.split(/ (?:with|in) /)[0]) - 1, main: i === 0 };
      });
    });
    x = { food, names: names.filter((n, i) => n.words.length && names.findIndex((m) => m.words.join(' ') === n.words.join(' ')) === i) };
    cache.set(food, x);
  }
  return x;
}

/** Yağ oranını tek parça yapar */
function joinFat(tokens: Token[], foods: Food[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const ahead = tokens.slice(i, i + 6).map((x) => x.n);
    const fat = fatLevel(ahead);
    // "yarım yağlı ekmek" yağlı ekmeğin yarısıdır: içinde süt olmayan yemeğin yarım yağlısı olmaz
    const food = fat && fat.size > 1 && tokens[i].num !== undefined ? matchFoods(ahead.slice(fat.size), foods)[0]?.food : undefined;
    if (fat && !(food?.allergens && !food.allergens.includes('sut'))) {
      out.push({ raw: tokens.slice(i, i + fat.size).map((x) => x.raw).join(' '), n: fat.n });
      i += fat.size - 1;
    } else out.push(tokens[i]);
  }
  return out;
}

const gluedNames = new WeakMap<Food[], Map<string, string[]>>();
/** Ayrı yazılan bitişik ad ("karnı yarık", "pan cakes") tek sözcük, bitişik yazılan ayrı ad ("imambayıldı") sözcükleri olur */
function respace(tokens: Token[], foods: Food[]): Token[] {
  const known = vocabulary(foods);
  let glued = gluedNames.get(foods);
  if (!glued) {
    // Adın bir parçası da olur: "sigaraböreği", Peynirli sigara böreği
    glued = new Map(foods.flatMap((f) => indexed(f).names.flatMap(({ words, core }) => words.slice(0, core).flatMap((_, i) => words.slice(i + 1, core).map((_x, k) => words.slice(i, i + k + 2))))).map((w) => [w.join(''), w]));
    gluedNames.set(foods, glued);
  }
  const plain = (x: Token | undefined) => !!x && x.num === undefined && /^\p{L}{2,}$/u.test(x.raw) && !BREAKS.has(x.n);
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const [a, b] = [tokens[i], tokens[i + 1]];
    if (plain(a) && plain(b)) {
      const one = normalizeTr(a.raw + b.raw);
      // "portakalsuyu" kökü "portakal"dır: ikinci sözcük de adın içinde kalmalı
      const n = !glued.has(one) && [one, stem(one)].find((w) => w.length > Math.max(6, normalizeTr(a.raw).length + 2) && known.has(w));
      if (n) {
        out.push({ raw: `${a.raw} ${b.raw}`, n });
        i++;
        continue;
      }
    }
    const words = plain(a) && !known.has(a.n) ? glued.get(a.n) : undefined;
    if (words) out.push(...words.map((n, k) => ({ raw: k ? '' : a.raw, n })));
    else out.push(a);
  }
  return out;
}

const joinable = new WeakMap<Food[], { words: string[]; food: Food }[]>();
/** Adında bağlaç geçen yemekler cümledeki bağlaçta bölünmez: "macaroni and cheese", "chili with meat" */
function joinNames(tokens: Token[], foods: Food[]): Token[] {
  let names = joinable.get(foods);
  if (!names) {
    names = foods.flatMap((food) => indexed(food).names.filter((n) => n.words.slice(1, -1).some((w) => /^(and|with|in|or|ve|ile)$/.test(w))).map((n) => ({ words: n.words, food }))).sort((a, b) => b.words.length - a.words.length);
    joinable.set(foods, names);
  }
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const hit = names.find(({ words }) => words.every((w, j) => tokens[i + j] && (tokens[i + j].n === w || wordScore(tokens[i + j].n, w) > 0.9)));
    if (!hit) {
      out.push(tokens[i]);
      continue;
    }
    const raw = tokens.slice(i, i + hit.words.length).map((x) => x.raw).join(' ');
    out.push({ raw, n: hit.words.join(' '), food: hit.food });
    i += hit.words.length - 1;
  }
  return out;
}

interface Match {
  food: Food;
  score: number;
  /** Baştan kaç sözcüğü karşıladığı */
  covered: number;
  /** Kullanıcının kendi yemeğinin tam adı söylendi */
  ownExact: boolean;
  /** Her sözcüğü aynen ya da ekiyle tuttu; yazım hatası payı ve "tavuk" → tavuklu kullanılmadı */
  sure: boolean;
  /** Adın söylenmeyen kısmı yemeği değiştirmiyor: "ekmek" için beyaz ekmek; "patates" için patates kızartması değil */
  same: boolean;
  /** Ek adıyla değil kendi adıyla bulundu */
  main: boolean;
  /** Adlarından biri eksiksiz söylendi */
  full: boolean;
  /** İlk iki sözcük adda da yan yana: "kızarmış tavuk" → Kızarmış tavuk burger */
  near: boolean;
  /** Söylenen pişirilişi de adında: "ızgara köfte" */
  cooked?: boolean;
}

const MIN_SCORE = 0.45;

/** Öğünde çoğu kez ayrıca sayılanlar */
const STAPLE = /^(ekme[kg]i?|pilavi?|salata|makarna)$/;

/** "şekerli", "kıymalı": yemeğin kendisi değil niteliği. Bu ekle bitmeyen adlar listede. */
const NOT_ADJ = new Set(['ravioli', 'brokoli', 'broccoli', 'chili', 'idli']);
const isAdj = (w: string) => /l[iu]$/.test(w) && !NOT_ADJ.has(w);

/** "hamsi" ham değildir: üç harfli kök sayılmaz */
const unlisted = (w: string) => UNLISTED.has(w) || (stem(w).length > 3 && UNLISTED.has(stem(w))) || UNLISTED.has(w.replace(/s$/, ''));

/** Öğün listesine açılan malzeme (`OPEN_INGREDIENTS`): yalnız tam adıyla ve eksiz söylenince eklenir, "limonlu çay" limon değildir. Tarif yazarken böyle değildir. */
const isOpen = (f: Food) => f.id.startsWith('malz-') && f.category !== 'ana_yemek';
/** Kişinin kendi yemeği, okuttuğu ürün ya da tarif malzemesi: adı ne olursa olsun bulunur */
const isOwn = (f: Food) => f.source === 'ozel' || f.source === 'off' || (f.id.startsWith('malz-') && !isOpen(f));

/** Günlük sözcük yazım hatası değildir, yemeğin ekli hâli de sayılmaz */
const everyday = (w: string) => EVERYDAY.has(w) || EVERYDAY.has(stem(w)) || EVERYDAY.has(bare(w, EVERYDAY));

const vocabularies = new WeakMap<Food[], Set<string>>();
/** Yemek adlarında aynen geçen sözcükler: bunlar yazım hatası değildir */
function vocabulary(foods: Food[]): Set<string> {
  let v = vocabularies.get(foods);
  if (!v) vocabularies.set(foods, (v = new Set(foods.flatMap((f) => indexed(f).names.flatMap((n) => n.words)))));
  return v;
}

/**
 * Sözcük dizisinin BAŞINDAN başlayarak eşleşen yemekler. Baştan ve kesintisiz bakmak, "yarım simit beyaz
 * peynir" cümlesinde miktarın doğru yemeğe gitmesini sağlar. Domuz içerdiği söylenmeden eşleşenler sonuca girmez, `held` listesine yazılır.
 */
function matchFoods(words: string[], foods: Food[], held?: Match[]): Match[] {
  const out: Match[] = [];
  // Yazım hatası payı, sözcük bir yemek adında aynen geçmiyorsa verilir: "salatası" salçası, "pie" pide olmasın
  const least = words.map((w) => (everyday(w) ? 0.95 : unlisted(w) || (w.length < 5 && vocabulary(foods).has(w)) ? 0.9 : vocabulary(foods).has(w) ? 0.7 : 0));
  for (const food of foods) {
    let best: Match | undefined;
    let named = !food.pork || isOwn(food);
    for (const { words: name, core, head, main } of indexed(food).names) {
      const free = new Set(name.keys());
      let covered = 0;
      let sum = 0;
      let low = 1;
      let hit = '';
      let other = false;
      const spots: number[] = [];
      for (const [i, w] of words.entries()) {
        let top = 0;
        let at = -1;
        for (const j of free) {
          let s = w === 'toast' && name[j] === 'bread' ? 0.92 : wordScore(w, name[j]);
          // Yalnız başı tutan başka sözcüktür: "bakla" baklava, "dil" dilim, "blue" yaban mersini değildir
          if (s > 0.7 && s < 0.9) s = w.length > 4 && editDistance(w, name[j], 1) <= 1 ? 0.65 : 0;
          if (s > top && s > least[i]) [top, at] = [s, j];
        }
        if (!top) break;
        covered++;
        free.delete(at);
        sum += top;
        low = Math.min(low, top);
        hit = name[at];
        spots.push(at);
        other ||= hit !== w && isAdj(hit) && stem(hit) !== hit;
      }
      if (!covered) continue;
      // Yalnız niteleyen sözcük tuttuysa yemek o değildir: "sucuklu yumurta" → sucuklu pizza olmasın
      if (covered === 1 && free.size > 0 && isAdj(words[0])) continue;
      // "peynirsiz tost" peynirli tost değildir
      if (spots.some((at, i) => /s[iu]z$/.test(words[i]) && name[at] !== words[i])) continue;
      // "şekerli çay" → şekerpare, "kıymalı ıspanak" → lahmacun olmasın; "peynirli" içindeki peynir kalır
      if (covered === 1 && isAdj(words[0]) && (sum < 0.9 || (words.length > 1 && !main && !indexed(food).names[0].words.includes(hit)))) continue;
      // Adda yalnız niteleyen sözcük tuttuysa da öyle: "vanilya" → vanilyalı dondurma olmasın
      if (covered === 1 && free.size > 0 && isAdj(hit) && stem(hit) !== hit && words[0] !== hit) continue;
      // "pilav tavuk", "yumurta ekmek" virgülsüz söylenmiş iki yemektir; tavuklu pilav ve yumurtalı ekmek değil
      if (covered > 1 && spots.some((at, i) => isAdj(name[at]) && stem(name[at]) !== name[at] && !isAdj(words[i]) && (STAPLE.test(words[i + 1] ?? '') || spots[i - 1] > at))) continue;
      const left = [...free].filter((j) => j < core);
      const rest = left.every((j) => SAME.has(name[j]));
      const meat = food.category === 'et_balik';
      const neutral = left.every((j) => SAME.has(name[j]) || (meat && COOK.has(name[j])));
      // Bir sözcük başka bir yemeğin adının yalnız parçasıysa o yemeği çağırmaz: "kuzu" kuzu şiş, "broccoli" brokolili dana, "ton balıklı" ton balıklı sandviç değildir.
      // Söylenmeyen sözcükler yemeği değiştirmiyorsa ("güveç" → etli güveç), türü söylenip çeşidi eksik kaldıysa ya da o kadarı yetiyorsa (ENOUGH) çağırır.
      if (!isOwn(food) && !neutral && !(!free.has(head) && (covered > 1 || (main && !Object.hasOwn(ANIMALS, words[0]) && left.every((j) => SAME.has(name[j]) || isAdj(name[j]))))) && !ENOUGH.has(spots.map((at) => name[at]).join(' '))) continue;
      // Yazım hatası payı yalnız adın tamamı söylenince geçerli: "kabartma tozu" patates kızartması olmasın
      if (covered === 1 && !rest && sum < 0.7) continue;
      // "ground turkey" dana kıyma değildir: etin adı söylenmeden niteliği yetmez
      if (covered === 1 && free.has(head) && Object.hasOwn(ANIMALS, name[head]) && !Object.hasOwn(ANIMALS, words[0])) continue;
      if (isOpen(food) && (left.length || spots.some((at, i) => isAdj(words[i]) && name[at] !== words[i]))) continue;
      // "kabak" kabak mücveri değildir
      if (covered === 1 && unlisted(words[0]) && !isOwn(food) && !isOpen(food) && (!main || !rest || left.some((j) => COLOUR.test(name[j])))) continue;
      // Adın söylenmeyen kısmı ceza alır; ek adlarda daha çok ("sucuk" deyince sucuklu pizza gelmesin)
      // "milk chocolate" ile "chocolate milk" aynı sözcüklerdir, aynı yiyecek değildir
      const score = (main ? sum - free.size * 0.12 : sum - 0.2 - free.size * 0.3) - (spots.some((at, i) => at < spots[i - 1]) ? 0.25 : 0);
      const sure = low > 0.9 && !other;
      const same = (main || name.length > 1 || meat) && neutral;
      named ||= spots.some((at) => PORK_SAID.has(name[at])) || (covered > 1 && left.every((j) => SAME.has(name[j]) || /^(etli|and)$/.test(name[j])));
      if (best && score <= best.score) {
        // Başka adı tam söylendi: "ribs" → Pork ribs
        if (sure && same && covered === best.covered) Object.assign(best, { sure, same });
        continue;
      }
      best = { food, score, covered, ownExact: food.source === 'ozel' && main && free.size === 0 && score > covered - 0.05, sure, same, main, full: !left.length, near: spots[1] === spots[0] + 1 };
    }
    if (best && named) out.push(best);
    else if (best) held?.push(best);
  }
  const rank = (f: Food) => (f.id.startsWith('malz-') && !isOpen(f) ? 0.25 : f.source === 'ozel' || f.source === 'off' ? 0.03 : f.source === 'katalog' ? 0.02 : 0);
  return out.filter((m) => m.score >= MIN_SCORE).sort((a, b) => b.score + rank(b.food) - (a.score + rank(a.food)) || a.food.name.length - b.food.name.length);
}

const asMatch = (food: Food): Match => ({ food, score: 1, covered: 1, ownExact: false, sure: true, same: true, main: true, full: true, near: true });

function genericFood(word: string, foods: Food[]): Food | undefined {
  const key = genericKey(word, !unlisted(word) && !everyday(word) && !vocabulary(foods).has(word));
  return key ? foods.find((f) => f.id === GENERIC[key]) : undefined;
}

/** Önündeki yiyecekle tek ad olanlar: "elma suyu", "mantar çorbası", "pumpkin pie" */
const DISH = /^(juice|cider|soup|sauce|stew|pie|cake|sandwich|salad|jam)$/;
/** Önündeki ne olursa olsun onun parçasıdır: "protein tozu" */
const MADE_OF = /^(yemegi|suyu|sutu|sosu|tursusu|sekeri|tatlisi|ezmesi|tozu|puresi|receli|sirkesi|powder)$/;
const isHead = (w: string) => DISH.test(w) || MADE_OF.test(w) || (/[iu]$/.test(w) && !isAdj(w) && stem(w) !== w && Object.hasOwn(GENERIC, stem(w)));

const isDrink = (f: Food) => f.category === 'icecek' || f.category === 'corba' || /^(sut|ayran|kefir)$/.test(f.id);
/** Sözcük, yemeğin adlarından birinde geçen türü mü: "spaghetti" → bolonez, "kebap" → iskender */
const isKindOf = (f: Food, word: string) => indexed(f).names.some((n) => n.words.some((w) => w === word || (PASTA.includes(w) && PASTA.includes(word))));
/** "yeşil mercimek yemeği" haşlanmış mercimek değildir */
const isStew = (f: Food) => (f.category === 'ana_yemek' || f.category === 'sebze') && !normalizeTr(f.name).split(' ').some((w) => COOK.has(w) || RAW.test(w));

/** Baştaki sözcükler listede olmayan tek bir yiyecekse kaç sözcük oldukları: "elma suyu" ne elma ne sudur */
function missingName(words: string[], foods: Food[]): number {
  const [a, b] = words;
  const pair = UNLISTED_PAIRS.has(`${a} ${b}`);
  if (!b || (!pair && !isHead(b))) return 0;
  // "tuna salad sandwich"
  if (words[2] && matchFoods(words.slice(0, 3), foods).some((m) => m.covered > 2)) return 0;
  const found = matchFoods([a, b], foods);
  if (found.some((m) => m.covered > 1 && isOwn(m.food))) return 0;
  // "künefe tatlısı" künefedir
  if (b === 'tatlisi' && found[0]?.main && found[0].food.category === 'tatli') return 0;
  if (!pair) {
    // "chicken rice soup", "bread soup" virgülsüz söylenmiş iki yemektir
    if (isAdj(a) || COOK.has(a) || QUALITY.has(a) || PLAIN.has(a) || /^(bread|rice|toast|salad)$/.test(a) || found.some((m) => m.covered > 1)) return 0;
    const first = found[0]?.food.category;
    // "butter jam" iki ayrı yiyecektir
    if (b === 'jam' && first !== 'meyve') return 0;
    // Tavuklu salata ikisinin toplamıdır
    if (/^sala(tasi|d)$/.test(b) && first === 'et_balik') return 0;
    // "fries salad", "coffee salad" iki ayrı yemektir
    if (b === 'salad' && !unlisted(a) && (/s$/.test(a) || !/^(meyve|sebze|kahvalti|kuruyemis|tahil)$/.test(first ?? ''))) return 0;
    // "bezelye yemeği" bezelyenin kendisidir, "patates yemeği" patates kızartması değildir
    if (b === 'yemegi' && found[0]?.main && found[0].same && isStew(found[0].food)) return 0;
    if (!MADE_OF.test(b) && !unlisted(a) && !found.some((m) => m.sure) && !foods.some((f) => indexed(f).names.some((x) => x.words.slice(0, x.core).includes(a)))) return 0;
  }
  // "ton balığı salatası"
  return words[2] && isHead(words[2]) ? 3 : 2;
}

/**
 * Pişirilişiyle söylenen yemek: önce öyle bir yemek ("ızgara köfte"), yoksa yemeğin kendisi. Uygunu yoksa boş döner;
 * "haşlanmış patates" patates kızartmasına, "ızgara sebze" sebze çorbasına dönüşmez.
 */
function cookedFoods(cooks: string[], words: string[], foods: Food[]): Match[] {
  const known = unlisted(words[0]) || vocabulary(foods).has(words[0]);
  const generic = genericFood(words[0], foods);
  const order = (list: Match[]) => {
    const most = Math.max(...list.map((m) => m.covered));
    const rank = (m: Match) => (m.ownExact ? 3 : m.food.id === generic?.id ? 2 : m.same ? 1 : 0);
    return list.filter((m) => m.covered === most).sort((a, b) => rank(b) - rank(a));
  };
  // Kızartılan sebze yağ çeker; çiğinin ya da haşlanmışının değeri onun yerine geçmez
  const fried = cooks.some((c) => FRIED.has(c));
  const plain = matchFoods(words, foods).filter((m) => m.sure && (fried && m.food.category === 'sebze' ? m.covered > 1 && m.same && !isRaw(m.food) : m.covered > 1 || m.same));
  if (generic && !plain.some((m) => m.food.id === generic.id)) plain.push(asMatch(generic));
  const named = plain.length ? order(plain) : [];
  for (const cook of new Set([...cooks, ...COOKING.filter((g) => cooks.some((c) => g.includes(c))).flat()])) {
    const direct = matchFoods([cook, ...words], foods).filter((m) => m.covered > 1 && (m.sure || !known) && (m.same || m.near)).map((m) => ({ ...m, covered: m.covered - 1, cooked: true }));
    // "ızgara köfte ekmek": yemeğin daha uzun adı söylendiyse o
    if (direct.length) return named[0]?.covered > order(direct)[0].covered ? named : order(direct);
  }
  return named;
}

/** Değerleri çiğ hâlinindir */
const isRaw = (f: Food) => isOpen(f) || normalizeTr(`${f.name} ${f.nameEn ?? ''}`).split(' ').some((w) => RAW.test(w));

/** Yemeğin adında yazan pişirilişi söylenenden başka mı: "midye tava" ile Pişmiş midye, "haşlanmış havuç" ile Havuç (çiğ) */
function otherwiseCooked(f: Food, cooks: string[]): boolean {
  const own = isOpen(f) ? ['cig'] : normalizeTr(`${f.name} ${f.nameEn ?? ''}`).split(' ').filter((w) => COOK.has(w) || RAW.test(w));
  const fried = cooks.some((c) => FRIED.has(c));
  const said = cooks.filter((c) => !/^(pismis|cooked)$/.test(c));
  const named = own.filter((w) => fried || !/^(pismis|cooked)$/.test(w));
  return said.length > 0 && named.length > 0 && !COOKING.some((g) => said.some((c) => g.includes(c)) && named.some((w) => g.includes(w)));
}

/** İçi söylenince başka yemek olanlar: "peynirli sandviç" hindi sandviç, "ramazan pidesi" kıymalı pide değildir */
const FILLED = /^(sandvic|pide|durum)(i|e|si|u|ler)?$/;
/** "-lı" ekiyle söylenince yanında yenmiş sayılmayanlar; "sucuklu tost", "muzlu süt" ikisinin toplamıdır */
const INSIDE = /^(sebze|kuruyemis|tatli|icecek|salata_meze)$/;
/** Ceviz, yulaf hamurun içindedir; yanında yenmemiştir: "yulaflı bisküvi" */
const BAKED = /^(ekme(k|gi)|biskuvi|kurabiye|kek|turta|baklava|pogaca|borek|pankek|kraker|gofret|cikolata|bread|cookies?|cake|muffins?|biscuits?|crackers?)$/;

const animalsOf = (f: Food) => [f.name, f.nameEn ?? ''].flatMap((n) => normalizeTr(n).split(' ')).map((w) => ANIMALS[w]).filter(Boolean);

/**
 * "fish tacos", "kuzu güveç", "blueberry muffin": ilk sözcük ayrı bir yemek değil, ardındakinin çeşididir. Ardındaki yemekleri ve kapladığı sözcük
 * sayısını verir; listedeki başka bir etle yapılıyorsa ("fish curry") yemek listesi boştur. Böyle bir ad değilse `null`.
 */
function typedFoods(words: string[], first: Match | undefined, foods: Food[], language: Lang): { found: Match[]; size: number } | null {
  const [a, b] = words;
  if (!b || first?.ownExact) return null;
  const animal = Object.hasOwn(ANIMALS, a) ? ANIMALS[a] : undefined;
  const filled = animal ? -1 : /^(sandvici|pidesi|durumu)$/.test(b) ? 1 : words.findIndex((w) => !isAdj(w));
  if (filled > 0 && FILLED.test(words[filled])) {
    const usual = genericFood(words[filled], foods) ?? matchFoods(words.slice(filled), foods)[0]?.food;
    if (usual && !isOwn(usual) && animalsOf(usual).length) return { found: [], size: filled + 1 };
  }
  const baked = BAKED.test(b) && /^(kuruyemis|tahil)$/.test(first?.food.category ?? '') && (language === 'en' || isAdj(a));
  const part = baked || first?.food.category === 'meyve' || (language === 'en' && (/^(sebze|kuruyemis)$/.test(first?.food.category ?? '') || /^(egg|cheese|bean|potato|chocolate|vanilla)$/.test(a)));
  // "eggs pancakes" virgülsüz söylenmiş iki yemektir
  if (!animal && (!part || (language === 'en' && a.endsWith('s')))) return null;
  const next = words.slice(1);
  const all = matchFoods(next, foods);
  const generic = genericFood(b, foods);
  const most = Math.max(1, ...all.map((m) => m.covered));
  // "shrimp fried rice", "turkey club sandwich"
  const whole = most > 1 && (/^(rice|sandwich|soup)$/.test(next[most - 1]) || TYPED.has(next[most - 1]));
  // "cashew chicken", "orange chicken"
  const coated = language === 'en' && b === 'chicken' && /^(kuruyemis|meyve)$/.test(first?.food.category ?? '');
  if (!whole && !baked && !coated && !TYPED.has(b) && !TYPED.has(b.replace(/s$/, ''))) return animal === 'balik' && /^(fish|balik)$/.test(a) && !all.length && !generic && !COOK.has(b) && !QUALITY.has(b) && !Object.hasOwn(UNITS, b) ? { found: [], size: 2 } : null;
  // "pork chops": yazım hatası payıyla bulunan patates cipsi değil
  const list = all.filter((m) => m.covered === most && (m.sure || !animal));
  if (most === 1 && generic && !list.some((m) => m.ownExact)) list.unshift(asMatch(generic));
  const found = list.filter((m) => {
    const meats = animalsOf(m.food);
    return !animal || (animal === 'domuz' && !/^(chops?|steak|pirzola|biftek|liver|cigeri?)$/.test(b)) || !meats.length || meats.includes(animal) || (animal === 'kuzu' && meats.includes('et'));
  });
  return { found: found.filter((m, i) => found.findIndex((x) => x.food.id === m.food.id) === i), size: 1 + most };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function measureFor(food: Food, unitWords: string[]): number {
  const labels = food.measures.map((m) => normalizeTr(`${m.label} ${m.labelEn ?? ''}`));
  const [unit, prefix] = unitWords;
  const roots = UNITS[unit] ?? [];
  const full = prefix ? labels.findIndex((l) => roots.some((r) => l.includes(`${prefix} ${r}`))) : -1;
  if (full >= 0) return full;
  return roots.map((r) => labels.findIndex((l) => ` ${l}`.includes(` ${r}`))).find((i) => i >= 0) ?? -1;
}

/** Yemeğin söylenen boydaki ölçüsü; yoksa -1 */
function sizedMeasure(food: Food, boy: 'small' | 'medium' | 'large'): number {
  const at = (b: 'small' | 'medium' | 'large') => food.measures.findIndex((m) => BOYS[b].test(normalizeTr(`${m.label} ${m.labelEn ?? ''}`)));
  const exact = at(boy);
  const middle = at('medium');
  if (exact >= 0 || middle < 0 || food.category !== 'icecek') return exact;
  // Ölçünün adı "cup (8 fl oz)" da olabilir
  const grams = food.measures[middle].grams;
  return food.measures.findIndex((m) => (boy === 'small' ? m.grams < grams : m.grams > grams));
}

interface Amount {
  qty?: number;
  /** Miktar gramdır */
  grams?: boolean;
  unit?: string[];
  size?: PortionGuess;
  /** Söylenen boy: "small latte" */
  boy?: 'small' | 'medium' | 'large';
  /** "tam ekmek": dilim değil bütün */
  whole?: boolean;
  raw: string[];
}

/** Yemeğin söylenen miktarı. Ölçü yemekte yoksa yakın bir değer konur ve tahmin diye işaretlenir. */
function portion(food: Food, a: Amount | undefined, language: Lang): { item: MealItem; assumed: boolean } {
  const typical = typicalPortion(food);
  const usual = (times: number, assumed = true) => ({ item: makeItem(food, typical.measure, typical.quantity * times), assumed });
  const inGrams = (g: number) => ({ item: makeItem(food, 'gram', clamp(Math.round(g), 1, 5000)), assumed: true });
  if (a?.boy) {
    const measure = a.unit || a.grams ? -1 : sizedMeasure(food, a.boy);
    if (measure >= 0) return { item: makeItem(food, measure, clamp(a.qty ?? 1, 0.25, 40)), assumed: false };
    const r = portion(food, { ...a, boy: undefined }, language);
    // Başka boyu olan yemekte söylenen boy tutmadı: "small muffin" orta boydur, kesin sayılmaz
    return { ...r, assumed: r.assumed || (a.boy !== 'medium' && !a.unit && !a.grams && !food.id.startsWith('malz-') && sizedMeasure(food, 'medium') >= 0) };
  }
  if (!a || (a.qty === undefined && !a.unit && !a.size && !a.whole)) return usual(1);
  if (a.size) {
    const base = portion(food, { ...a, size: undefined }, language).item;
    return { item: resizeGuess(asGuess(base), a.size), assumed: true };
  }
  const qty = clamp(a.qty ?? 1, 0.25, 40);
  const item = food.measures.findIndex((m) => !BULK.test(normalizeTr(`${m.label} ${m.labelEn ?? ''}`)));
  const grams = food.measures[item]?.grams;
  // Hafif taneler 40'tan çok olabilir: "60 badem"
  const pieces = (assumed: boolean) => ({ item: makeItem(food, item, clamp(a.qty ?? 1, 0.25, Math.max(40, Math.min(200, Math.floor(500 / grams))))), assumed });
  // "porsiyon (2 yumurta)": söylenen sayı porsiyonun içindekilerdir
  const inside = Number(/^(?:porsiyon|portion|serving) \((\d+) (?!m?l\b|gr?\b)/.exec(food.measures[0]?.label ?? '')?.[1] ?? 0);
  if (a.grams) return { ...inGrams(a.qty!), assumed: false };
  if (!food.measures.length) return inGrams(100 * qty);
  if (!a.unit) {
    const whole = Object.hasOwn(WHOLE, food.id) ? WHOLE[food.id] : undefined;
    if (whole && (qty < 1 || a.whole || food.id === 'us-avokado')) return inGrams(whole * qty);
    if (item === 0 && qty >= 1) return pieces(false);
    if (inside) return { item: makeItem(food, 0, qty / inside), assumed: false };
    if (item !== 0 && food.category !== 'icecek' && a.qty !== undefined) {
      // Porsiyon olamayacak kadar büyük sayı taneyi anlatır: "15 üzüm", "12 mantı"
      const small = food.category === 'meyve' || food.category === 'kuruyemis';
      const most = food.id === 'patates-kizartmasi' ? 3 : item > 0 ? (small ? 1 : 2) : COUNTED.has(food.id) ? 2 : 5;
      if (a.qty > most && (Number.isInteger(a.qty) || a.qty > 5)) return item > 0 ? pieces(false) : usual(1);
    }
    // Dilimi olan yemeğin yarısı yarım dilim de olabilir: kesin sayılmaz
    return { item: makeItem(food, 0, qty), assumed: qty < 1 && /^(dilim|slice)/.test(food.measures[0].label) };
  }
  const [unit, prefix] = a.unit;
  const measure = measureFor(food, a.unit);
  if (measure < 0) {
    if (Object.hasOwn(ABOUT, unit)) return inGrams(qty * (prefix && SPOON[prefix] ? SPOON[prefix] : ABOUT[unit]));
    // Kutusu olan içeceğin bardağı kutu kadar değildir
    if (food.category === 'icecek' && /^(barda|glass|cup|kupa|mug)/.test(unit)) return inGrams(qty * (prefix ? GLASS[prefix] ?? 200 : /^(kupa|mug)/.test(unit) ? 240 : 200));
    if (PIECE.test(unit)) {
      if (inside) return { item: makeItem(food, 0, qty / inside), assumed: false };
      if (item >= 0) return pieces(true);
      if (COUNTED.has(food.id) || qty > 5) return usual(1);
    }
    return usual(PART.test(unit) ? Math.min(qty, 1) : qty);
  }
  if (measure === item) return pieces(false);
  const { label, grams: weight } = food.measures[measure];
  const said = normalizeTr(label);
  if (prefix && language === 'tr' && !said.includes(`${prefix} `)) {
    const ratio = unit === 'kasigi' ? SPOON : GLASS;
    const other = Object.keys(ratio).find((k) => said.startsWith(`${k} `));
    if (other && ratio[prefix]) return inGrams((qty * weight * ratio[prefix]) / ratio[other]);
    return { item: makeItem(food, measure, qty), assumed: true };
  }
  // Kutunun, paketin boyu söylenmedi: "bir kutu ton balığı" küçük kutu da olabilir
  return { item: makeItem(food, measure, qty), assumed: /^(kutu|paket|can|pack)/.test(unit) && /^(buyuk|kucuk|large|small)\b/.test(said) };
}

/** Art arda söylenen sayılar: "yirmi beş" 25, "iki yüz" 200, "iki üç" ve "3 4" ikisinin ortası; ötekilerde sonuncusu geçerli */
function joinNumbers(a: number, b: Token, spoken: boolean): number | undefined {
  const v = b.num!;
  if (spoken && !/\d/.test(b.raw)) {
    if (v === 100 && a < 10) return a * 100;
    if (a % 100 === 0 && a > 0 && v < 100) return a + v;
    if (a >= 10 && a % 10 === 0 && v >= 1 && v < 10) return a + v;
  }
  return v === a + 1 ? a + 0.5 : undefined;
}

export function parseMealText(text: string, foods: Food[], language: Lang = lang): ParsedText {
  /** Söyleniş sırasıyla bulunanlar, su ve anlaşılamayanlar; `and`: öncekine "ve" ile bağlı */
  const said: { x?: ParsedItem; water?: boolean; raw: string; and: boolean }[] = [];
  /** Sıradaki, öncekine "ve" ile bağlanacak */
  let joined = false;
  const push = (e: { x?: ParsedItem; water?: boolean; raw: string }) => {
    said.push({ ...e, and: joined });
    joined = false;
  };
  const lastItem = () => [...said].reverse().find((e) => e.x)?.x;
  /** Miktarı söylenmiş kalemler; ikinci bir miktar onları değiştirmez */
  const fixed = new Set<ParsedItem>();
  /** En son su söylendi: ardından gelen "2 bardak" önceki yemeğe yazılmaz */
  let afterWater = false;
  const report = (words: string[]) => {
    const s = words.filter(Boolean).join(' ');
    if (s && !/^(a|an|bir|bi)$/i.test(s)) push({ raw: s });
  };

  /** Yemekten sonra söylenen miktar: "yumurta 2 tane", "tavuk 200 gram" */
  function amend(a: Amount): boolean {
    if (afterWater) return true;
    const last = lastItem();
    if (!last) return false;
    // "1 latte küçük boy"
    if (a.boy && a.qty === undefined && !a.unit && !a.size) {
      const measure = sizedMeasure(last.food, a.boy);
      if (measure >= 0) Object.assign(last, { item: makeItem(last.food, measure, fixed.has(last) ? last.item.quantity : 1), assumed: false });
      return true;
    }
    // "1 porsiyon somon 150 gram", "salmon fillet 150 g": gramı da söylendi. "2 muz 100 gram" bir muzun gramı olabilir, sorulsun diye bildirilir.
    const exact = a.grams && (last.assumed || (last.item.measureGrams > 1 && (last.item.quantity <= 1 || a.qty! >= last.item.grams * 0.75)));
    if (fixed.has(last) && !exact) return false;
    Object.assign(last, portion(last.food, a, language));
    fixed.add(last);
    return true;
  }

  function place(words: Token[], lead: Amount | undefined) {
    let rest = words;
    let amount = lead;
    let lost: string[] = [];
    let used = false;
    let spoken: Amount | undefined;
    /** `size` yemeğin adının kaç sözcük tuttuğudur */
    const add = (food: Food, a: Amount | undefined, size: number, alternatives: Food[] = []) => {
      // "barbunya pilaki": ikinci sözcük de aynı yemeğin adıdır
      const after = rest.slice(size).map((w) => w.n);
      if (after.length && !rest.slice(0, size).some((w) => w.n === after[0]) && indexed(food).names.some((x) => x.words.join() === after[0]) && !missingName(after, foods)) {
        const again = matchFoods(after, foods)[0];
        if (again?.covered === 1 && again.food.id === food.id) size++;
      }
      report(lost);
      lost = [];
      afterWater = false;
      const x: ParsedItem = { food, alternatives, ...portion(food, a, language) };
      push({ x, raw: [...(a?.raw ?? []), ...rest.slice(0, size).map((w) => w.raw)].join(' ') });
      rest = rest.slice(size);
      spoken = a;
      if (a) {
        // "büyük boy pizza 2 dilim": miktarı daha söylenmedi
        if (a.qty !== undefined || a.unit || a.size || a.whole) fixed.add(x);
        used = true;
        amount = undefined;
      }
    };
    while (rest.length) {
      const n = rest.map((w) => w.n);
      // "pizza slice": sonda kalan ölçü bulunan yemeğindir
      if (rest.length === 1 && rest.length < words.length && Object.hasOwn(UNITS, n[0])) {
        const a: Amount = { qty: spoken?.unit || spoken?.grams ? undefined : spoken?.qty, unit: [n[0]], raw: [rest[0].raw] };
        // "3 calamari rings": sayı da ölçü de o yemeğindir
        if (a.qty !== undefined) fixed.delete(lastItem()!);
        if (amend(a)) break;
      }
      // "ekmek arası köfte", "yarım ekmek döner": ekmek dilimle değil somunla söylenir
      const inBread = n[1] === 'arasi';
      if (/^ekme[kg]/.test(n[0]) && (inBread || (amount?.qty !== undefined && amount.qty < 1 && !amount.unit))) {
        const next = rest[inBread ? 2 : 1]?.n ?? '';
        const sandwich = foods.find((f) => f.id === (/^kofte/.test(next) ? 'kofte-ekmek' : /^bali[kg]/.test(next) ? 'balik-ekmek' : ''));
        const bread = foods.find((f) => f.id === 'beyaz-ekmek');
        const qty = amount?.qty ?? 0.5;
        if (sandwich) {
          // Büfede bir köfte ekmek yarım ekmekle yapılır
          add(sandwich, { qty: qty * 2, raw: [] }, inBread ? 3 : 2);
          continue;
        }
        if (bread) {
          add(bread, { qty, whole: true, raw: [] }, inBread ? 2 : 1);
          continue;
        }
      }
      if (rest[0].food) {
        add(rest[0].food, amount, 1);
        continue;
      }
      const missing = missingName(n, foods);
      if (missing) {
        lost.push(...rest.slice(0, missing).map((w) => w.raw));
        rest = rest.slice(missing);
        continue;
      }
      const at = n.findIndex((w) => COOK.has(w));
      const held: Match[] = [];
      let matches = matchFoods(n, foods, held);
      // "1 yumurta haşlanmış patates": haşlanan patatestir
      if (at > 0 && matches[0]?.covered === at + 1 && !COOK_AFTER.has(n[at]) && matchFoods(n.slice(at + 1), foods).length) matches = matchFoods(n.slice(0, at), foods);
      // "köfte patates salata": patates salatası değil iki yemektir
      if (n[1] === 'salata' && words.length > 2 && matches[0]?.covered === 2 && !matches[0].ownExact && !indexed(matches[0].food).names[0].words.includes('salata')) {
        const alone = matchFoods(n.slice(0, 1), foods);
        if (alone[0]?.sure && alone[0].food.id !== matches[0].food.id) matches = alone;
      }
      const covered = matches[0]?.covered ?? 0;
      if (covered < 2) {
        // Listede bu yağ oranı yok: yemek eklenir, oran bildirilir
        if (FAT_WORDS.has(n[0]) && rest.length > 1 && !matches[0]?.ownExact) {
          lost.push(rest[0].raw);
          rest = rest.slice(1);
          continue;
        }
        // Su öğün kalemi değildir ve kalorisi yoktur; ayrı bir bölümde tutulur
        const water = WATER.has(n[0]) ? 1 : WATER_ADJ.has(n[0]) && WATER.has(n[1]) ? 2 : 0;
        if (water) {
          push({ water: true, raw: '' });
          rest = rest.slice(water);
          afterWater = true;
          used = true;
          amount = undefined;
          continue;
        }
        if ((PLAIN.has(n[0]) || Object.hasOwn(SIZES, n[0])) && rest.length > 1) {
          // "az tuzlu peynir"; listedeki şekerliyse "şekersiz limonata", pişmişse "çiğ ıspanak"
          const next = /^(sekersiz|unsweetened|cig|raw)$/.test(n[0]) ? genericFood(n[1], foods) ?? matchFoods(n.slice(1), foods)[0]?.food : undefined;
          const told = Object.hasOwn(SIZES, n[0]) && /^tuzl[iu]$/.test(n[1]) ? 2 : next && !normalizeTr(next.name).split(' ').includes(n[0]) && (RAW.test(n[0]) ? /^(sebze|ana_yemek|corba|et_balik)$/.test(next.category) && next.name.includes(' ') : next.per100.carb >= 5) ? 1 : 0;
          lost.push(...rest.slice(0, told).map((w) => w.raw));
          rest = rest.slice(told || 1);
          continue;
        }
        // "coffee, black"
        if (PLAIN.has(n[0]) && rest.length === 1 && words.length === 1 && !lead && said.at(-1)?.x) break;
        const typed = typedFoods(n, matches[0], foods, language);
        if (typed) {
          lost.push(rest[0].raw);
          if (typed.found.length) {
            rest = rest.slice(1);
            add(typed.found[0].food, amount, typed.size - 1, typed.found.slice(1, 6).map((m) => m.food));
          } else {
            lost.push(...rest.slice(1, typed.size).map((w) => w.raw));
            rest = rest.slice(typed.size);
          }
          continue;
        }
        // "yoğurtlu mantı", "etsiz kuru fasulye", "karışık kumpir", "yumurtalı omlet": yemek listede zaten öyledir
        if ((/(l[iu]|s[iu]z)$/.test(n[0]) || QUALITY.has(n[0])) && rest.length > 1 && normalizeTr(matchFoods(n.slice(1), foods)[0]?.food.name ?? '').split(' ').some((w) => w === n[0] || w === stem(n[0]))) {
          rest = rest.slice(1);
          continue;
        }
        // "ton balıklı salata": "ton" bilinmeyince "balıklı" da onundur
        if (isAdj(n[0]) && lost.length && !matches[0]?.ownExact) {
          lost.push(rest[0].raw);
          rest = rest.slice(1);
          continue;
        }
        // "1 dilim kıymalı": neyin kıymalısı olduğu söylenmedi
        if (isAdj(n[0]) && rest.length === 1 && amount && matches[0]?.food.id !== 'seker' && !foods.some((f) => indexed(f).names.some((x) => x.words.join() === n[0]))) {
          lost.push(rest[0].raw);
          break;
        }
        if (QUALITY.has(n[0]) && rest.length > 1 && !matches[0]?.ownExact) {
          lost.push(rest[0].raw);
          rest = rest.slice(1);
          continue;
        }
      }
      if (at >= 0 && at <= Math.max(1, covered) && !(at > 0 && at < covered) && !matches[0]?.ownExact && !(n.length === 1 && n[0] === 'kizartma')) {
        let end = at + 1;
        while (COOK.has(n[end])) end++;
        const next = n.slice(end);
        const cooks = n.slice(at, end);
        // "somon ızgara pilav": ardından öyle bir yemek gelmiyorsa sözcük öncekinindir
        const before = at > 0 && (!next.length || !matchFoods(next, foods).length || (COOK_AFTER.has(n[at]) && !matchFoods([n[at], ...next], foods).some((m) => m.covered > 1)));
        if (at === 0 || before) {
          let words = before ? n.slice(0, at) : next;
          const none = missingName(words, foods);
          let found = words.length && !none ? cookedFoods(cooks, words, foods) : [];
          // "ızgara dana biftek", "közlenmiş kırmızı biber"
          while (!found.length && words.length > 1 && (QUALITY.has(words[0]) || PLAIN.has(words[0]))) {
            words = words.slice(1);
            found = cookedFoods(cooks, words, foods);
          }
          const size = before ? end : rest.length - words.length + (none || (found[0]?.covered ?? (words.length ? matchFoods(words, foods)[0]?.covered ?? 0 : 0)));
          if (found.length) {
            if ((!found[0].cooked || isRaw(found[0].food)) && otherwiseCooked(found[0].food, cooks)) lost.push(...rest.slice(at, end).map((w) => w.raw));
            add(found[0].food, amount, size, found.slice(1, 6).map((m) => m.food));
          } else {
            lost.push(...rest.slice(0, size).map((w) => w.raw));
            rest = rest.slice(size);
          }
          continue;
        }
      }
      // "whole wheat bagel": ekmek değil, bagelin niteliğidir
      if (covered === 2 && n[0] === 'whole' && n[2] && matches[0].food.id === 'tam-bugday-ekmegi') {
        lost.push(...rest.slice(0, 2).map((w) => w.raw));
        rest = rest.slice(2);
        continue;
      }
      const generic = matches[0]?.food.id.startsWith('malz-') || matches.some((m) => m.ownExact) || covered > 1 ? undefined : genericFood(n[0], foods);
      if (generic) matches = [asMatch(generic), ...matches.filter((m) => m.food.id !== generic.id)];
      const top = matches[0];
      // "lemon tea", "garlic chicken": İngilizcede önüne geldiği yemeğin parçasıdır, ayrıca yenmemiştir
      if (top && isOpen(top.food) && language === 'en' && n[covered] && !COOK.has(n[covered]) && !Object.hasOwn(UNITS, n[covered])) {
        lost.push(...rest.slice(0, covered).map((w) => w.raw));
        rest = rest.slice(covered);
        continue;
      }
      // "mantarlı omlet", "kestaneli pilav", "çikolatalı kruvasan": içindekinin miktarı tabak dolusu değildir
      if (top && !top.food.addon && INSIDE.test(top.food.category) && n[covered] && n.slice(0, covered).some((w) => isAdj(w) && !indexed(top.food).names.some((x) => x.words.includes(w)))) {
        lost.push(...rest.slice(0, covered).map((w) => w.raw));
        rest = rest.slice(covered);
        continue;
      }
      // "pizza margarita", "spaghetti bolognese": ilk sözcük ardındaki yemeğin türüdür
      if (KIND.test(n[0]) && n[1] && covered < 2 && !top?.ownExact) {
        const m = matchFoods(n.slice(1), foods)[0];
        if (m?.sure && (m.same || m.full) && isKindOf(m.food, n[0])) {
          rest = rest.slice(1);
          continue;
        }
      }
      if (!top) {
        lost.push(rest[0].raw);
        rest = rest.slice(1);
        continue;
      }
      // "1 bardak şekerli çay", "2 peynirli poğaça": miktar niteleyenin değil yemeğindir. "2 şekerli çay" iki şekerdir.
      const later = top.covered === 1 && rest.length > 1 && isAdj(n[0]) && (!!amount?.unit || top.food.id !== 'seker');
      let size = top.covered;
      const after = n[size] ?? '';
      // "margarita pizza", "iskender kebap"; "kuru fasulye yemeği"
      if ((KIND.test(after) && (top.same || top.full) && isKindOf(top.food, after) && !n.slice(0, size).includes(after)) || (after === 'yemegi' && top.main && top.same && isStew(top.food)) || (after === 'tatlisi' && top.main && top.food.category === 'tatli')) size++;
      // "tavuk göğsü tatlısı", "milk chocolate cake"
      else if (size > 1 && (MADE_OF.test(after) || (isHead(after) && !DISH.test(after)) || (language === 'en' && /^(cake|pie|sauce|soup)$/.test(after))) && after !== 'yemegi' && !isOwn(top.food)) {
        lost.push(...rest.slice(0, size + 1).map((w) => w.raw));
        rest = rest.slice(size + 1);
        continue;
      }
      add(top.food, later ? undefined : amount, size, [...matches.slice(1), ...held].filter((m) => m.covered >= top.covered).slice(0, 5).map((m) => m.food));
    }
    report(lead && !used ? [...lead.raw, ...lost] : lost);
  }

  type Part = { words: Token[] } | { amount: Amount };
  let parts: Part[] = [];
  let carry: Amount | undefined;

  /** "pizza 3 dilim kola": ölçü ardındaki yemekte yok, öncekinde var */
  function isPrevious(a: Amount, next: Part): boolean {
    const last = said.at(-1)?.x;
    if (!a.unit || a.grams || !last || fixed.has(last) || !('words' in next)) return false;
    const n = next.words.map((w) => w.n);
    const m = matchFoods(n, foods)[0];
    const food = next.words[0].food ?? (m?.covered > 1 ? m.food : genericFood(n[0], foods) ?? m?.food);
    return !!food && measureFor(last.food, a.unit) >= 0 && measureFor(food, a.unit) < 0;
  }

  /** Virgül, "ve" ya da "yedim" ile biten parça */
  function close(comma: boolean) {
    const list = parts;
    parts = [];
    if (!list.length) return;
    if (list.length === 1 && 'amount' in list[0]) {
      const { amount } = list[0];
      if (amend(amount)) return;
      if (comma) report(amount.raw);
      else carry = amount; // "çok yedim pilav"
      return;
    }
    const last = list[list.length - 1];
    // "yumurta 2 tane ekmek 3 dilim": yemekle başlayıp miktarla bitiyorsa her miktar kendinden öncekinindir
    const after = 'words' in list[0] && 'amount' in last && last.amount.qty !== undefined;
    let lead = carry;
    carry = undefined;
    for (const [i, p] of list.entries()) {
      const then = list[i + 2];
      if ('words' in p && !after && then && 'words' in then && p.words.every((w) => COOK.has(w.n))) then.words.unshift(...p.words); // "haşlanmış 2 yumurta"
      else if ('words' in p) {
        place(p.words, lead);
        lead = undefined;
      } else if (after || p === last || (i && 'amount' in list[i + 1]) || (i > 0 && isPrevious(p.amount, list[i + 1]))) {
        if (!amend(p.amount)) report(p.amount.raw);
      } else {
        if (lead) report(lead.raw);
        lead = p.amount;
      }
    }
  }

  const tokens = joinNames(respace(joinFat(tokenize(text, language, foods), foods), foods), foods);
  /** "3 yaprak marul" ölçüdür; "yaprak sarma", "yaprak döner" yemeğin adıdır */
  const isLeaf = (next: Token | undefined) => {
    const food = next && matchFoods([next.n], foods)[0]?.food;
    return !!next && (food ? (food.category === 'sebze' || measureFor(food, ['yaprak']) >= 0) && !/sarma/.test(food.id) : unlisted(next.n));
  };
  const open = (): Amount | undefined => {
    const p = parts.at(-1);
    return p && 'amount' in p ? p.amount : undefined;
  };
  const start = (): Amount => {
    const amount: Amount = { raw: [] };
    parts.push({ amount });
    return amount;
  };
  /** Cümlenin başı: sonunda "yemedim" denirse daha öncekiler etkilenmez */
  let from = 0;
  const mark = () => void (from = said.length);
  /**
   * "ekmek yemedim", "ekmek yok": son söyleneni ve ona "ve" ile bağlananları çıkarır; "1 salata ayran içmedim" salatayı çıkarmaz. Yenip yenmediği
   * belli olmayan ("2 yumurta ve ekmek yemedim") sessizce silinmez, sorulsun diye bildirilir.
   */
  function drop(verb: string) {
    afterWater = false;
    const last = () => {
      const e = said.length > from ? said.pop() : undefined;
      // "tam yağlı süt içmedim": bildirilen yağ oranı da o sütündür
      const before = said.length > from ? said[said.length - 1] : undefined;
      const words = before && !before.x && !before.water ? normalizeTr(before.raw).split(' ') : [];
      return e?.x && fatLevel(words)?.size === words.length ? { ...e, and: said.pop()!.and } : e;
    };
    let e = last();
    const unsure: string[] = [];
    // "içmedim" yiyeceği, "yemedim" içeceği kapsamaz
    const drink = /^ic/.test(verb) ? true : /^(ye|yiye)m/.test(verb) ? false : undefined;
    while (e?.and && said.length > from) {
      const before = said[said.length - 1];
      const sure = !before.x || (!fixed.has(before.x) && (drink === undefined || drink === isDrink(before.x.food)));
      if (!sure && verb === 'yerine') break;
      said.pop();
      if (!sure) unsure.unshift(before.raw);
      e = before;
    }
    joined = false;
    for (const s of unsure) report([s]);
  }
  /** "hiç", "no", "without" söylendi: ardından gelenler yenmemiştir. `one` yalnız ilk yemeği kapsar, gerisi belirsizdir. */
  let skip: { one: boolean; words: Token[] } | undefined;
  /** `verb`: "hiç ekmek peynir yemedim", hepsi yenmemiş */
  function resume(verb = false) {
    let w = skip?.one && !verb ? skip.words : [];
    skip = undefined;
    while (w.length) {
      while (w.length && (w[0].num !== undefined || STOP.has(w[0].n) || [UNITS, WEIGHT, SIZES, BOY].some((l) => Object.hasOwn(l, w[0].n)) || COOK.has(w[0].n) || ((PLAIN.has(w[0].n) || QUALITY.has(w[0].n) || (FAT_WORDS.has(w[0].n) && (matchFoods(w.slice(0, 4).map((x) => x.n), foods)[0]?.covered ?? 0) < 2)) && w.length > 1))) w = w.slice(1);
      const end = w.findIndex((x) => x.num !== undefined || BREAKS.has(x.n) || OR.has(x.n));
      const n = (end < 0 ? w : w.slice(0, end)).map((x) => x.n);
      w = w.slice(n.length && (missingName(n, foods) || (matchFoods(n, foods)[0]?.covered ?? 1)));
      if (!w.length || !OR.has(w[0].n)) break;
      w = w.slice(w[1]?.n === 'da' ? 2 : 1);
    }
    report(w.filter((x) => !STOP.has(x.n) && !BREAKS.has(x.n)).map((x) => x.raw));
  }
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    const next = tokens[i + 1];
    const now = open();
    const not = NOT_AFTER.has(tk.n) || (tk.n === 'ne' && tokens.some((x, j) => j !== i && x.n === 'ne'));
    if (skip) {
      const and = tk.n === 've' || tk.n === 'and' || tk.n === 'with';
      const ends = tk.n === '|' || not || NOT_EATEN.test(tk.n) || (CLAUSE_END.has(tk.n) && !NOT_AFTER.has(tokens[i - 1].n)) || (and && next?.num !== undefined);
      if (!ends) {
        skip.words.push(tk);
        continue;
      }
      resume(NOT_EATEN.test(tk.n));
      if (NOT_EATEN.test(tk.n)) continue;
    }
    if (tk.n === '|') {
      close(true);
      mark();
      joined = false;
      continue;
    }
    if (NOT_EATEN.test(tk.n)) {
      close(false);
      carry = undefined;
      drop(tk.n);
      mark();
      continue;
    }
    if (NOT_BEFORE.has(tk.n)) {
      const before = said.length;
      close(false);
      if (said.length > before) drop(tk.n);
      continue;
    }
    if (not) {
      // "not much rice" yenmiştir
      if (tk.n === 'not' && next && /^(much|many|too|only|just)$/.test(next.n)) {
        i++;
        continue;
      }
      close(false);
      skip = { one: NOT_ONE.has(tk.n), words: [] };
      continue;
    }
    // "bir de ayran"
    if ((tk.n === 'bir' || tk.n === 'bi') && next && /^d[ea]$/.test(next.n)) {
      close(false);
      joined = false;
      i++;
      continue;
    }
    // "yumurta yedi" yedi tane değildir
    if (BREAKS.has(tk.n) || (tk.n === 'yedi' && parts.length && !now && (!next || next.n === '|' || BREAKS.has(next.n)))) {
      close(false);
      joined = /^(ve|ile|and)$/.test(tk.n) && said.length > from;
      if (CLAUSE_END.has(tk.n) || tk.n === 'yedi') mark();
      continue;
    }
    if (tk.n === 'bucuk') {
      const a = now && !now.unit && !now.grams ? now : start();
      a.qty = (a.qty ?? 0) + 0.5;
      a.raw.push(tk.raw);
      continue;
    }
    if (tk.num !== undefined) {
      if (next && CALORIES.test(next.n)) {
        report([tk.raw, next.raw]);
        i++;
        continue;
      }
      const a = now && !now.unit && !now.grams ? now : start();
      if (a.qty === undefined) a.qty = tk.num;
      else {
        const joined = joinNumbers(a.qty, tk, !/\d/.test(a.raw.at(-1) ?? ''));
        if (joined === undefined) {
          report(a.raw.filter((r) => /\d/.test(r)));
          a.raw = [];
        }
        a.qty = joined ?? tk.num;
      }
      a.raw.push(tk.raw);
      continue;
    }
    if (now?.qty !== undefined && !now.unit && !now.grams && Object.hasOwn(WEIGHT, tk.n)) {
      now.grams = true;
      now.qty *= WEIGHT[tk.n];
      now.raw.push(tk.raw);
      continue;
    }
    if (UNIT_ADJ.has(tk.n) && next && (Object.hasOwn(UNITS, next.n) || UNIT_PREFIX.has(next.n)) && (now || !parts.length)) continue;
    if (now ? !now.unit && !now.grams : !parts.length) {
      if (UNIT_PREFIX.has(tk.n) && next && (next.n.startsWith('kasi') || next.n.startsWith('barda'))) {
        const a = now ?? start();
        a.unit = [next.n.startsWith('kasi') ? 'kasigi' : 'bardagi', tk.n];
        a.raw.push(tk.raw, next.raw);
        i++;
        continue;
      }
      // "halka tatlı" bir yemektir
      if (Object.hasOwn(UNITS, tk.n) && !(tk.n === 'halka' && next?.n === 'tatli') && (tk.n !== 'yaprak' || isLeaf(next))) {
        const a = now ?? start();
        a.unit = [tk.n];
        a.raw.push(tk.raw);
        if (tk.n === 'kibrit' && next?.n.startsWith('kutu')) a.raw.push(tokens[++i].raw);
        continue;
      }
    }
    // "az yağlı süt", "az pişmiş biftek" miktar değildir; "az şekerli" şekerin azıdır
    if (Object.hasOwn(SIZES, tk.n) && !(next && /(l[iu]|m[iu]s)$/.test(next.n) && !next.n.startsWith('seker'))) {
      const a = now && !now.size && (now.qty === undefined || now.qty === 1) ? now : start();
      a.size = SIZES[tk.n];
      a.raw.push(tk.raw);
      continue;
    }
    if ((tk.n === 'tam' || tk.n === 'butun') && next && /^ekme[kg]/.test(next.n) && !now?.unit) {
      const a = now ?? start();
      a.whole = true;
      a.raw.push(tk.raw);
      continue;
    }
    if (Object.hasOwn(BOY, tk.n)) {
      const a = now && !now.unit && !now.grams ? now : start();
      a.boy = BOY[tk.n];
      a.raw.push(tk.raw);
      continue;
    }
    // "öğle yemeği", "ana yemek": öğünün adı; "ıspanak yemeği" yemektir
    const before = tokens[i - 1];
    if (STOP.has(tk.n) || /^yeme(k|kler|kte|kten|ge|gim|gimi|gini|ginde|ginden|klerde)$/.test(tk.n) || (tk.n === 'yemegi' && (!before || before.num !== undefined || before.n === '|' || STOP.has(before.n) || BREAKS.has(before.n)))) continue;
    const p = parts.at(-1);
    if (p && 'words' in p) p.words.push(tk);
    else parts.push({ words: [tk] });
  }
  resume();
  close(true);
  if (carry) report(carry.raw);
  return { items: said.flatMap((e) => e.x ?? []), unknown: said.filter((e) => !e.x && !e.water).map((e) => e.raw), water: said.some((e) => e.water) || undefined };
}
