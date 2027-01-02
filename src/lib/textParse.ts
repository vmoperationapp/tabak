import { UNLISTED, UNLISTED_PAIRS } from '../data/foodWords';
import { typicalPortion } from '../data/typical';
import { lang, type Lang } from './i18n';
import { asGuess, makeItem, resizeGuess } from './portions';
import { GENERIC, genericKey, normalizeTr, SYNONYMS } from './search';
import type { Food, MealItem, PortionGuess } from './types';
import { stem, wordScore } from './words';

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
}

const NUMBERS: Record<string, number> = {
  bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10,
  yirmi: 20, otuz: 30, kirk: 40, elli: 50, altmis: 60, yetmis: 70, seksen: 80, doksan: 90, yuz: 100, duzine: 12,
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
  bardak: ['bardak', 'bardag', 'glass', 'cup'], bardagi: ['bardag', 'glass', 'cup'], glass: ['glass', 'bardag'], glasses: ['glass', 'bardag'], cup: ['cup', 'bardag', 'glass'], cups: ['cup', 'bardag', 'glass'],
  porsiyon: ['porsiyon', 'serving', 'portion'], serving: ['serving', 'portion', 'porsiyon'], servings: ['serving', 'portion', 'porsiyon'], portion: ['serving', 'portion', 'porsiyon'], portions: ['serving', 'portion', 'porsiyon'], tabak: ['tabak', 'porsiyon', 'plate', 'serving', 'portion'], plate: ['plate', 'serving', 'portion', 'porsiyon'], plates: ['plate', 'serving', 'portion', 'porsiyon'],
  adet: ['adet', 'piece', 'orta', 'medium'], tane: ['adet', 'piece', 'orta', 'medium'], piece: ['piece', 'adet'], pieces: ['piece', 'adet'],
  kasik: ['kasig', 'spoon'], kasigi: ['kasig', 'spoon'], spoon: ['spoon', 'kasig'], spoons: ['spoon', 'kasig'], tbsp: ['tablespoon'], tsp: ['teaspoon'], tablespoon: ['tablespoon', 'yemek kasig'], tablespoons: ['tablespoon', 'yemek kasig'], teaspoon: ['teaspoon', 'cay kasig', 'tatli kasig'], teaspoons: ['teaspoon', 'cay kasig', 'tatli kasig'], dessertspoon: ['dessert spoon', 'tatli kasig'],
  parca: ['parca', 'adet', 'dilim', 'piece', 'slice'],
  dis: ['dis', 'clove'], clove: ['clove', 'dis'], cloves: ['clove', 'dis'], demet: ['demet', 'bunch'], bunch: ['bunch', 'demet'], tutam: ['tutam', 'pinch'], pinch: ['pinch', 'tutam'],
  avuc: ['avuc', 'handful'], handful: ['handful', 'avuc'], handfuls: ['handful', 'avuc'], kepce: ['kepce', 'ladle'], fincan: ['fincan', 'cup'], paket: ['paket', 'pack'], pack: ['pack', 'bag', 'paket'], packs: ['pack', 'bag', 'paket'], packet: ['pack', 'bag', 'paket'], packets: ['pack', 'bag', 'paket'], bag: ['bag', 'pack', 'paket'], bags: ['bag', 'pack', 'paket'], kutu: ['kutu', 'can', 'carton'], sise: ['sise', 'bottle'],
  can: ['can', 'kutu'], cans: ['can', 'kutu'], bottle: ['bottle', 'sise'], bottles: ['bottle', 'sise'], kadeh: ['kadeh', 'glass'],
};
/** "yemek kaşığı", "su bardağı" gibi ikili ölçülerin ilk sözcüğü */
const UNIT_PREFIX = new Set(['yemek', 'tatli', 'cay', 'su', 'corba']);
/** Kaşık ve bardakların birbirine oranı: yemeğin yalnız öbür boyda ölçüsü varsa kullanılır */
const SPOON: Record<string, number> = { yemek: 15, corba: 15, tatli: 10, cay: 5 };
const GLASS: Record<string, number> = { su: 200, cay: 100 };
/** Yemekte böyle bir ölçü yoksa kullanılan yaklaşık gram */
const ABOUT: Record<string, number> = { kasik: 15, kasigi: 15, spoon: 15, spoons: 15, tbsp: 15, tablespoon: 15, tablespoons: 15, tsp: 5, teaspoon: 5, teaspoons: 5, dessertspoon: 10, avuc: 30, handful: 30, handfuls: 30 };
const PIECE = /^(adet|tane|pieces?|parca)$/;
/** Yemekte yoksa sayısı porsiyonla çarpılmayan ölçüler: "3 dilim tost" üç tost değildir */
const PART = /^(parca|pieces?|dilim|slices?|kup|cubes?|top|scoops?|halka|rings?|fileto|fillets?|kibrit)$/;
/** Taneyi değil kabı ya da birkaç taneyi anlatan ölçü adları */
const BULK = /porsiyon|portion|serving|order|kase|bowl|tabak|plate|cup|barda[kg]|glass|avuc|handful|ounce|paket|pack|bag|kap\b|container|kutu|can\b|carton|sise|bottle|kadeh|fincan|kepce|ladle|kasig|spoon|tutam|pinch|demet|bunch|yarim|half|ceyrek|quarter/;
/** Taneyle sayılan ama USDA'da bizim yediğimiz biçimin tane ağırlığı bulunmayanlar: çok sayıda söylenirse tek tipik porsiyon, tahmin işaretiyle */
const COUNTED = new Set(['manti', 'hamsi', 'bamya', 'kuzu-sis', 'izmir-kofte', 'leblebi', 'aycekirdegi', 'kabak-cekirdegi']);
/** Dilimle ölçülen ama bütün ya da yarım diye söylenenlerin bütünü (g); yaklaşıktır */
const WHOLE: Record<string, number> = { 'beyaz-ekmek': 200, 'tam-bugday-ekmegi': 200, 'us-avokado': 150, 'us-peynirli-pizza': 800, 'us-pepperoni-pizza': 800 };
const SIZES: Record<string, PortionGuess> = { az: 'small', azicik: 'small', birazcik: 'small', little: 'small', bol: 'large', bolca: 'large', cok: 'large', lots: 'large', plenty: 'large' };
/** Ölçüden önce gelince ölçünün parçasıdır: "ince dilim", "large slice" */
const UNIT_ADJ = new Set(['ince', 'kalin', 'buyuk', 'kucuk', 'dolu', 'thin', 'thick', 'large', 'small', 'big', 'full']);
/** Yemeği değiştirmeyen nitelik: Türk kahvesi ve çay listede zaten şekersizdir */
const PLAIN = new Set(['sade', 'sekersiz', 'plain', 'black', 'unsweetened', 'cig', 'taze', 'karisik', 'raw', 'fresh', 'mixed', 'pan', 'deep', 'stir', 'air', 'oven']);
/** Ardından yemek gelince tek başına yemek olmayan nitelik: "yeşil elma" zeytin ve elma değildir. Uyan yemek yoksa anlaşılamayan diye bildirilir. */
const QUALITY = new Set(['beyaz', 'siyah', 'yesil', 'kirmizi', 'esmer', 'kuru', 'butun', 'dana', 'white', 'green', 'red', 'brown', 'whole', 'full', 'dried', 'light', 'sweet']);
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
const FRIED = new Set(COOKING[4]);
/** Yemekten sonra da söylenenler: "somon ızgara", "ciğer tava" */
const COOK_AFTER = new Set(['izgara', 'kozleme', 'haslama', 'bugulama', 'firin', 'kizartma', 'tava']);
/** Adın söylenmeyen kısmında bunlar varsa yemek yine aynıdır: "ekmek" → Beyaz ekmek */
const SAME = new Set([
  'butun', 'beyaz', 'siyah', 'yesil', 'kirmizi', 'esmer', 'tam', 'bugday', 'kuru', 'sade', 'ici', 'dana', 'kuzu', 'tavuk', 'gogsu', 'kanat', 'pirzola', 'cipura', 'peyniri', 'haslanmis', 'pismis',
  'white', 'black', 'green', 'red', 'brown', 'whole', 'wheat', 'plain', 'dried', 'dry', 'rolled', 'shelled', 'beef', 'lamb', 'chicken', 'breast', 'wings', 'steak', 'chop', 'light', 'meat', 'only', 'or', 'bream', 'boiled', 'cooked', 'coated', 'raw', 'fresh',
]);
const WATER = new Set(['su', 'water', 'waters']);
const WATER_ADJ = new Set(['sicak', 'soguk', 'ilik', 'kaynar', 'hot', 'cold', 'warm', 'boiling', 'icme', 'tap', 'still']);
const CALORIES = /^(kcal|kalori\w*|cal|calories?)$/;
const STOP = new Set([
  'biraz', 'x', 'birkac', 'few', 'large', 'medium', 'small', 'icinde', 'bide', 'bi', 'de', 'da', 'icin', 'tam',
  'ekle', 'kaydet', 'orta', 'boy', 'buyuk', 'kucuk', 'dogranmis', 'rendelenmis', 'kiyilmis', 'dovulmus', 'eritilmis', 'silme', 'tepeleme', 'dolusu',
  'bugun', 'dun', 'sabah', 'oglen', 'ogle', 'oglenleyin', 'aksam', 'kahvaltida', 'kahvalti', 'ogun', 'ara', 'ogunde', 'yemeginde', 'yemekte',
  'dir', 'tanesi', 'kadar', 'did', 'do', 'eat', 'any', 'just', 'only', 'of', 'some', 'the', 'i', 'for', 'breakfast', 'lunch', 'dinner', 'today', 'instead',
]);
/** Bu sözcükler yeni bir yemeğe geçildiğini gösterir */
const BREAKS = new Set(['ve', 'and', 'ile', 'with', 'arti', 'plus', 'yedim', 'yedik', 'ictim', 'ictik', 'aldim', 'vardi', 'yaninda', 'sonra', 'ustune', 'ate', 'had', 'drank', 'then', 'also', 'ayrica', 'ama', 'fakat', 'ancak']);
/** Cümlenin bittiği yer: sonraki olumsuzluk öncekileri etkilemez */
const CLAUSE_END = new Set(['yedim', 'yedik', 'ictim', 'ictik', 'aldim', 'vardi', 'sonra', 'ate', 'had', 'drank', 'then', 'ama', 'fakat', 'ancak']);
/** "yemedim", "içmiyorum", "almadan": cümlede sayılan yemekler yenmemiştir */
const NOT_EATEN = /^(ye|yiye|ic|ice|al|ala|koy|yap|et|iste|kat|kullan|tuket)(m[ea]d[iea]\w*|m[ea]m|m[iu]yor\w*)$/;
/** Kendinden önceki yemeği çıkarır: "ekmek yok", "şeker olmadan" */
const NOT_BEFORE = new Set(['yok', 'yoktu', 'degil', 'degildi', 'haric', 'olmadan', 'yerine']);
/** Ardından gelen yemekleri çıkarır */
const NOT_AFTER = new Set(['hic', 'hicbir', 'no', 'not', 'without', 'never', 'didnt', 'dont', 'havent', 'hadnt', 'skipped', 'skip']);

interface Token {
  raw: string;
  n: string;
  num?: number;
}

/** "2-3 köfte" ikisinin ortasıdır; "3-1" gibi aralık olmayan yazımda sonuncusu geçerli */
const range = (a: string, b: string) => String(Number(b) > Number(a) ? (Number(a) + Number(b)) / 2 : Number(b));

function tokenize(text: string, language: Lang): Token[] {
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
    .replace(/\bfish (?:and|&) chips\b/gi, ' fried fish, french fries ')
    .replace(/\b(mac (?=\S+ cheese)|ham (?=\S+ cheese sandwich)|biscuits? (?=\S+ gravy))(?:and|&) /gi, '$1')
    .replace(/\b(?:instead of|rather than)\b/gi, ' without ')
    .replace(/\b(?:(tea|table|dessert)[ -]?)?spoon(?:ful)?s?\b/gi, (_, k = '') => ` ${k}spoon `)
    .replace(/\bfl\.?\s*oz\b|\bfluid ounces?\b/gi, ' floz ')
    .replace(/\band (?:a )?half\b/gi, ' buçuk ')
    .replace(/\b(half|quarter) (?:of )?(?:an?|the) /gi, '$1 ')
    .replace(/\ba (?:little(?: bit)?|bit)(?: of)?\b/gi, ' az ')
    .replace(/\b(?:a lot|lots|plenty) of\b/gi, ' bol ')
    .replace(/\ba (few|couple|dozen|handful)\b/gi, ' $1 ')
    .replace(/\bcouple\b/gi, '2')
    .replace(/(^|\s)[x×](?=\s*\d)/gi, '$1')
    .replace(/[()[\]:=*•×]/g, ' ')
    .replace(/(\d)(?=[a-zçğıöşü])/gi, '$1 ')
    .replace(/([a-zçğıöşü])(?=\d)/gi, '$1 ')
    .replace(/[,;+\n&]|\.(?!\d)/g, ' | ');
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
      const n = Object.hasOwn(SYNONYMS, word) ? SYNONYMS[word] : !COOK.has(word) && COOK.has(stem(word)) ? stem(word) : word;
      return { raw, n, num: Object.hasOwn(NUMBERS, n) ? NUMBERS[n] : undefined };
    })
    .filter((x) => x.n !== '');
}

interface Indexed {
  food: Food;
  /** Adın ve ek adların her biri ayrı sözcük dizisidir */
  names: string[][];
}
const cache = new WeakMap<Food, Indexed>();
function indexed(food: Food): Indexed {
  let x = cache.get(food);
  if (!x) {
    const names = [food.name.replace(/\(.*\)/, ''), ...(food.aliases ?? []), food.nameEn ?? ''].map(normalizeTr).filter(Boolean);
    x = { food, names: [...new Set(names)].map((n) => n.split(' ')) };
    cache.set(food, x);
  }
  return x;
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
  /** İlk iki sözcük adda da yan yana: "kızarmış tavuk" → Kızarmış tavuk burger */
  near: boolean;
}

const MIN_SCORE = 0.45;

/** "şekerli", "kıymalı": yemeğin kendisi değil niteliği. Bu ekle bitmeyen adlar listede. */
const NOT_ADJ = new Set(['ravioli', 'brokoli', 'broccoli', 'chili', 'idli']);
const isAdj = (w: string) => /l[iu]$/.test(w) && !NOT_ADJ.has(w);

/** "hamsi" ham değildir: üç harfli kök sayılmaz */
const unlisted = (w: string) => UNLISTED.has(w) || (stem(w).length > 3 && UNLISTED.has(stem(w))) || UNLISTED.has(w.replace(/s$/, ''));

/** Kişinin kendi yemeği, okuttuğu ürün ya da tarif malzemesi: adı ne olursa olsun bulunur */
const isOwn = (f: Food) => f.source === 'ozel' || f.source === 'off' || f.id.startsWith('malz-');

const vocabularies = new WeakMap<Food[], Set<string>>();
/** Yemek adlarında aynen geçen sözcükler: bunlar yazım hatası değildir */
function vocabulary(foods: Food[]): Set<string> {
  let v = vocabularies.get(foods);
  if (!v) vocabularies.set(foods, (v = new Set(foods.flatMap((f) => indexed(f).names.flat()))));
  return v;
}

/**
 * Sözcük dizisinin BAŞINDAN başlayarak eşleşen yemekler. Baştan ve kesintisiz bakmak, "yarım simit beyaz
 * peynir" cümlesinde miktarın doğru yemeğe gitmesini sağlar.
 */
function matchFoods(words: string[], foods: Food[]): Match[] {
  const out: Match[] = [];
  // Yazım hatası payı, sözcük bir yemek adında aynen geçmiyorsa verilir: "salatası" salçası, "pie" pide olmasın
  const least = words.map((w) => (unlisted(w) ? 0.9 : vocabulary(foods).has(w) ? 0.7 : 0));
  for (const food of foods) {
    let best: Match | undefined;
    indexed(food).names.forEach((name, nameIx) => {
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
          const s = wordScore(w, name[j]);
          // "pot" patates, "blue" yaban mersini değildir
          if (s > 0.7 && s < 0.9 && w.length < 5 && name[j].length > stem(w).length + 2) continue;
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
      if (!covered) return;
      // Yalnız niteleyen sözcük tuttuysa yemek o değildir: "sucuklu yumurta" → sucuklu pizza olmasın
      if (covered === 1 && free.size > 0 && isAdj(words[0])) return;
      // "şekerli çay" → şekerpare, "kıymalı ıspanak" → lahmacun olmasın; "peynirli" içindeki peynir kalır
      if (covered === 1 && isAdj(words[0]) && (sum < 0.9 || (words.length > 1 && nameIx > 0 && !indexed(food).names[0].includes(hit)))) return;
      // Adda yalnız niteleyen sözcük tuttuysa da öyle: "vanilya" → vanilyalı dondurma olmasın
      if (covered === 1 && free.size > 0 && isAdj(hit) && stem(hit) !== hit && words[0] !== hit) return;
      const rest = [...free].every((j) => SAME.has(name[j]));
      // Yazım hatası payı yalnız adın tamamı söylenince geçerli: "kabartma tozu" patates kızartması olmasın
      if (covered === 1 && !rest && sum < 0.7) return;
      // "kabak" kabak mücveri değildir
      if (covered === 1 && least[0] === 0.9 && !isOwn(food) && (nameIx > 0 || !rest)) return;
      // Adın söylenmeyen kısmı ceza alır; ek adlarda daha çok ("sucuk" deyince sucuklu pizza gelmesin)
      const score = nameIx === 0 ? sum - free.size * 0.12 : sum - 0.2 - free.size * 0.3;
      const meat = food.category === 'et_balik';
      const sure = low > 0.9 && !other;
      const same = (nameIx === 0 || name.length > 1 || meat) && [...free].every((j) => SAME.has(name[j]) || (meat && COOK.has(name[j])));
      if (best && score <= best.score) {
        // Başka adı tam söylendi: "ribs" → Pork ribs
        if (sure && same && covered === best.covered) Object.assign(best, { sure, same });
        return;
      }
      best = { food, score, covered, ownExact: food.source === 'ozel' && nameIx === 0 && free.size === 0 && score > covered - 0.05, sure, same, near: spots[1] === spots[0] + 1 };
    });
    if (best) out.push(best);
  }
  const rank = (f: Food) => (f.id.startsWith('malz-') ? 0.25 : f.source === 'ozel' || f.source === 'off' ? 0.03 : f.source === 'katalog' ? 0.02 : 0);
  return out.filter((m) => m.score >= MIN_SCORE).sort((a, b) => b.score + rank(b.food) - (a.score + rank(a.food)) || a.food.name.length - b.food.name.length);
}

function genericFood(word: string, foods: Food[]): Food | undefined {
  const key = genericKey(word, !unlisted(word) && !vocabulary(foods).has(word));
  return key ? foods.find((f) => f.id === GENERIC[key]) : undefined;
}

/** Önündeki yiyecekle tek ad olanlar: "elma suyu", "mantar çorbası", "pumpkin pie" */
const DISH = /^(juice|cider|soup|sauce|stew|pie|cake|sandwich)$/;
/** Önündeki ne olursa olsun onun parçasıdır: "protein tozu" */
const MADE_OF = /^(suyu|sutu|sosu|tursusu|sekeri|tatlisi|ezmesi|tozu|puresi|receli|powder)$/;
const isHead = (w: string) => DISH.test(w) || MADE_OF.test(w) || (/[iu]$/.test(w) && stem(w) !== w && Object.hasOwn(GENERIC, stem(w)));

/** Baştaki sözcükler listede olmayan tek bir yiyecekse kaç sözcük oldukları: "elma suyu" ne elma ne sudur */
function missingName(words: string[], foods: Food[]): number {
  const [a, b] = words;
  const pair = UNLISTED_PAIRS.has(`${a} ${b}`);
  if (!b || (!pair && !isHead(b))) return 0;
  const found = matchFoods([a, b], foods);
  if (found.some((m) => m.covered > 1 && isOwn(m.food))) return 0;
  if (!pair) {
    // "chicken rice soup", "bread soup" virgülsüz söylenmiş iki yemektir
    if (isAdj(a) || COOK.has(a) || QUALITY.has(a) || PLAIN.has(a) || /^(bread|rice|toast|salad)$/.test(a) || found.some((m) => m.covered > 1)) return 0;
    // Tavuklu salata ikisinin toplamıdır
    if (b === 'salatasi' && found[0]?.food.category === 'et_balik') return 0;
    if (!MADE_OF.test(b) && !unlisted(a) && !found.some((m) => m.sure)) return 0;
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
  const plain = matchFoods(words, foods).filter((m) => m.sure && (fried && m.food.category === 'sebze' ? m.covered > 1 && m.same : m.covered > 1 || m.same));
  if (generic && !plain.some((m) => m.food.id === generic.id)) plain.push({ food: generic, score: 1, covered: 1, ownExact: false, sure: true, same: true, near: true });
  const named = plain.length ? order(plain) : [];
  for (const cook of new Set([...cooks, ...COOKING.filter((g) => cooks.some((c) => g.includes(c))).flat()])) {
    const direct = matchFoods([cook, ...words], foods).filter((m) => m.covered > 1 && (m.sure || !known) && (m.same || m.near)).map((m) => ({ ...m, covered: m.covered - 1 }));
    // "ızgara köfte ekmek": yemeğin daha uzun adı söylendiyse o
    if (direct.length) return named[0]?.covered > order(direct)[0].covered ? named : order(direct);
  }
  return named;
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

interface Amount {
  qty?: number;
  /** Miktar gramdır */
  grams?: boolean;
  unit?: string[];
  size?: PortionGuess;
  /** "tam ekmek": dilim değil bütün */
  whole?: boolean;
  raw: string[];
}

/** Yemeğin söylenen miktarı. Ölçü yemekte yoksa yakın bir değer konur ve tahmin diye işaretlenir. */
function portion(food: Food, a: Amount | undefined, language: Lang): { item: MealItem; assumed: boolean } {
  const typical = typicalPortion(food);
  const usual = (times: number, assumed = true) => ({ item: makeItem(food, typical.measure, typical.quantity * times), assumed });
  const inGrams = (g: number) => ({ item: makeItem(food, 'gram', clamp(Math.round(g), 1, 5000)), assumed: true });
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
    if (food.category === 'icecek' && /^(barda|glass|cup)/.test(unit)) return inGrams(qty * (prefix ? GLASS[prefix] ?? 200 : 200));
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
  return { item: makeItem(food, measure, qty), assumed: false };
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
  const items: ParsedItem[] = [];
  const unknown: string[] = [];
  /** Miktarı söylenmiş kalemler; ikinci bir miktar onları değiştirmez */
  const fixed = new Set<ParsedItem>();
  /** En son su söylendi: ardından gelen "2 bardak" önceki yemeğe yazılmaz */
  let afterWater = false;
  const report = (words: string[]) => {
    const s = words.join(' ');
    if (s && !/^(a|an|bir)$/i.test(s)) unknown.push(s);
  };

  /** Yemekten sonra söylenen miktar: "yumurta 2 tane", "tavuk 200 gram" */
  function amend(a: Amount): boolean {
    if (afterWater) return true;
    const last = items.at(-1);
    if (!last) return false;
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
    let said: Amount | undefined;
    const add = (food: Food, a: Amount | undefined, alternatives: Food[] = []) => {
      report(lost);
      lost = [];
      afterWater = false;
      const x: ParsedItem = { food, alternatives, ...portion(food, a, language) };
      items.push(x);
      said = a;
      if (a) {
        fixed.add(x);
        used = true;
        amount = undefined;
      }
    };
    while (rest.length) {
      const n = rest.map((w) => w.n);
      // "pizza slice": sonda kalan ölçü bulunan yemeğindir
      if (rest.length === 1 && rest.length < words.length && Object.hasOwn(UNITS, n[0])) {
        const a: Amount = { qty: said?.unit || said?.grams ? undefined : said?.qty, unit: [n[0]], raw: [rest[0].raw] };
        // "3 calamari rings": sayı da ölçü de o yemeğindir
        if (a.qty !== undefined) fixed.delete(items.at(-1)!);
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
          add(sandwich, { qty: qty * 2, raw: [] });
          rest = rest.slice(inBread ? 3 : 2);
          continue;
        }
        if (bread) {
          add(bread, { qty, whole: true, raw: [] });
          rest = rest.slice(inBread ? 2 : 1);
          continue;
        }
      }
      const missing = missingName(n, foods);
      if (missing) {
        lost.push(...rest.slice(0, missing).map((w) => w.raw));
        rest = rest.slice(missing);
        continue;
      }
      const at = n.findIndex((w) => COOK.has(w));
      let matches = matchFoods(n, foods);
      // "1 yumurta haşlanmış patates": haşlanan patatestir
      if (at > 0 && matches[0]?.covered === at + 1 && !COOK_AFTER.has(n[at]) && matchFoods(n.slice(at + 1), foods).length) matches = matchFoods(n.slice(0, at), foods);
      const covered = matches[0]?.covered ?? 0;
      if (covered < 2) {
        // Su öğün kalemi değildir ve kalorisi yoktur; ayrı bir bölümde tutulur
        const water = WATER.has(n[0]) ? 1 : WATER_ADJ.has(n[0]) && WATER.has(n[1]) ? 2 : 0;
        if (water) {
          rest = rest.slice(water);
          afterWater = true;
          used = true;
          amount = undefined;
          continue;
        }
        if ((PLAIN.has(n[0]) || Object.hasOwn(SIZES, n[0])) && rest.length > 1) {
          rest = rest.slice(1);
          continue;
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
          if (found.length) add(found[0].food, amount, found.slice(1, 6).map((m) => m.food));
          else lost.push(...rest.slice(0, size).map((w) => w.raw));
          rest = rest.slice(size);
          continue;
        }
      }
      const generic = matches[0]?.food.id.startsWith('malz-') || matches.some((m) => m.ownExact) || covered > 1 ? undefined : genericFood(n[0], foods);
      if (generic) matches = [{ food: generic, score: 1, covered: 1, ownExact: false, sure: true, same: true, near: true }, ...matches.filter((m) => m.food.id !== generic.id)];
      const top = matches[0];
      if (!top) {
        lost.push(rest[0].raw);
        rest = rest.slice(1);
        continue;
      }
      // "1 bardak şekerli çay", "2 peynirli poğaça": miktar niteleyenin değil yemeğindir. "2 şekerli çay" iki şekerdir.
      const later = top.covered === 1 && rest.length > 1 && isAdj(n[0]) && (!!amount?.unit || top.food.id !== 'seker');
      add(top.food, later ? undefined : amount, matches.slice(1).filter((m) => m.covered >= top.covered).slice(0, 5).map((m) => m.food));
      rest = rest.slice(top.covered);
    }
    report(lead && !used ? [...lead.raw, ...lost] : lost);
  }

  type Part = { words: Token[] } | { amount: Amount };
  let parts: Part[] = [];
  let carry: Amount | undefined;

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
      } else if (after || p === last || (i && 'amount' in list[i + 1])) {
        if (!amend(p.amount)) report(p.amount.raw);
      } else {
        if (lead) report(lead.raw);
        lead = p.amount;
      }
    }
  }

  const tokens = tokenize(text, language);
  const open = (): Amount | undefined => {
    const p = parts.at(-1);
    return p && 'amount' in p ? p.amount : undefined;
  };
  const start = (): Amount => {
    const amount: Amount = { raw: [] };
    parts.push({ amount });
    return amount;
  };
  /** Bu cümlede eklenenler: sonunda "yemedim" denirse geri alınır */
  let from = [0, 0];
  const mark = () => void (from = [items.length, unknown.length]);
  /** "ve" ile birbirine bağlananların ilki */
  let linked = 0;
  /** "hiç", "no", "without" söylendi: cümlenin sonuna kadar sayılanlar yenmemiştir */
  let skipping = false;
  /** "without sugar and toast": ikincinin yenip yenmediği belli değil, sorulsun diye bildirilir */
  let doubt: string[] | undefined;
  const resume = () => {
    if (doubt) report(doubt);
    [skipping, doubt] = [false, undefined];
  };
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    const next = tokens[i + 1];
    const now = open();
    if (skipping) {
      const and = tk.n === 've' || tk.n === 'and' || tk.n === 'with';
      if (NOT_AFTER.has(tk.n)) doubt = undefined;
      if (tk.n !== '|' && !NOT_EATEN.test(tk.n) && !(CLAUSE_END.has(tk.n) && !NOT_AFTER.has(tokens[i - 1].n)) && !(and && next?.num !== undefined)) {
        if (and && tokens[i - 2] && /^(no|without)$/.test(tokens[i - 2].n)) doubt = [];
        else if (!STOP.has(tk.n)) doubt?.push(tk.raw);
        continue;
      }
      resume();
    }
    if (tk.n === '|') {
      close(true);
      mark();
      linked = items.length;
      continue;
    }
    if (NOT_EATEN.test(tk.n)) {
      close(false);
      items.length = from[0];
      unknown.length = from[1];
      carry = undefined;
      afterWater = false;
      continue;
    }
    if (NOT_BEFORE.has(tk.n)) {
      const [food, word] = [items.length, unknown.length];
      close(false);
      if (items.length > food) items.pop();
      else unknown.length = word;
      // "pilav ve ekmek yerine salata"
      while (tk.n === 'yerine' && items.length > linked && !fixed.has(items.at(-1)!)) items.pop();
      continue;
    }
    if (NOT_AFTER.has(tk.n)) {
      // "not much rice" yenmiştir
      if (tk.n === 'not' && next && /^(much|many|too|only|just)$/.test(next.n)) {
        i++;
        continue;
      }
      close(false);
      skipping = true;
      continue;
    }
    // "yumurta yedi" yedi tane değildir
    if (BREAKS.has(tk.n) || (tk.n === 'yedi' && parts.length && !now && (!next || next.n === '|' || BREAKS.has(next.n)))) {
      close(false);
      if (tk.n !== 've') linked = items.length;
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
      if (Object.hasOwn(UNITS, tk.n) && !(tk.n === 'halka' && next?.n === 'tatli')) {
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
    if (STOP.has(tk.n)) continue;
    const p = parts.at(-1);
    if (p && 'words' in p) p.words.push(tk);
    else parts.push({ words: [tk] });
  }
  resume();
  close(true);
  if (carry) report(carry.raw);
  return { items, unknown };
}
