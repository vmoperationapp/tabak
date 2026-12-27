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
  kase: ['kase', 'bowl'], bowl: ['bowl', 'kase'], bowls: ['bowl', 'kase'],
  bardak: ['bardak', 'bardag', 'glass', 'cup'], bardagi: ['bardag', 'glass', 'cup'], glass: ['glass', 'bardag'], glasses: ['glass', 'bardag'], cup: ['cup', 'bardag', 'glass'], cups: ['cup', 'bardag', 'glass'],
  porsiyon: ['porsiyon', 'serving', 'portion'], serving: ['serving', 'portion', 'porsiyon'], servings: ['serving', 'portion', 'porsiyon'], portion: ['serving', 'portion', 'porsiyon'], tabak: ['tabak', 'porsiyon', 'plate', 'serving', 'portion'], plate: ['plate', 'serving', 'portion', 'porsiyon'],
  adet: ['adet', 'piece', 'orta', 'medium'], tane: ['adet', 'piece', 'orta', 'medium'], piece: ['piece', 'adet'], pieces: ['piece', 'adet'],
  kasik: ['kasig', 'spoon'], kasigi: ['kasig', 'spoon'], spoon: ['spoon', 'kasig'], spoons: ['spoon', 'kasig'], tbsp: ['tablespoon'], tsp: ['teaspoon'], tablespoon: ['tablespoon', 'yemek kasig'], tablespoons: ['tablespoon', 'yemek kasig'], teaspoon: ['teaspoon', 'cay kasig', 'tatli kasig'], teaspoons: ['teaspoon', 'cay kasig', 'tatli kasig'],
  parca: ['parca', 'adet', 'dilim', 'piece', 'slice'],
  dis: ['dis', 'clove'], clove: ['clove', 'dis'], cloves: ['clove', 'dis'], demet: ['demet', 'bunch'], bunch: ['bunch', 'demet'], tutam: ['tutam', 'pinch'], pinch: ['pinch', 'tutam'],
  avuc: ['avuc', 'handful'], handful: ['handful', 'avuc'], kepce: ['kepce', 'ladle'], fincan: ['fincan', 'cup'], paket: ['paket', 'pack'], kutu: ['kutu', 'can', 'carton'], sise: ['sise', 'bottle'],
  can: ['can', 'kutu'], cans: ['can', 'kutu'], bottle: ['bottle', 'sise'], bottles: ['bottle', 'sise'], kadeh: ['kadeh', 'glass'],
};
/** "yemek kaşığı", "su bardağı" gibi ikili ölçülerin ilk sözcüğü */
const UNIT_PREFIX = new Set(['yemek', 'tatli', 'cay', 'su', 'corba']);
/** Kaşık ve bardakların birbirine oranı: yemeğin yalnız öbür boyda ölçüsü varsa kullanılır */
const SPOON: Record<string, number> = { yemek: 15, corba: 15, tatli: 10, cay: 5 };
const GLASS: Record<string, number> = { su: 200, cay: 100 };
/** Yemekte böyle bir ölçü yoksa kullanılan yaklaşık gram */
const ABOUT: Record<string, number> = { kasik: 15, kasigi: 15, spoon: 15, spoons: 15, tbsp: 15, tablespoon: 15, tablespoons: 15, tsp: 5, teaspoon: 5, teaspoons: 5, avuc: 30, handful: 30 };
/** Dilimle ölçülen ama bütün ya da yarım diye söylenenlerin bütünü (g); yaklaşıktır */
const WHOLE: Record<string, number> = { 'beyaz-ekmek': 200, 'tam-bugday-ekmegi': 200, 'us-avokado': 150, 'us-peynirli-pizza': 800, 'us-pepperoni-pizza': 800 };
const SIZES: Record<string, PortionGuess> = { az: 'small', azicik: 'small', birazcik: 'small', little: 'small', bol: 'large', bolca: 'large', cok: 'large', lots: 'large', plenty: 'large' };
/** Ölçüden önce gelince ölçünün parçasıdır: "ince dilim", "large slice" */
const UNIT_ADJ = new Set(['ince', 'kalin', 'buyuk', 'kucuk', 'dolu', 'thin', 'thick', 'large', 'small', 'big', 'full']);
/** Yemeği değiştirmeyen nitelik: Türk kahvesi ve çay listede zaten şekersizdir */
const PLAIN = new Set(['sade', 'sekersiz', 'plain', 'black', 'unsweetened']);
const WATER = new Set(['su', 'water', 'waters']);
const WATER_ADJ = new Set(['sicak', 'soguk', 'ilik', 'kaynar', 'hot', 'cold', 'warm', 'boiling', 'icme', 'tap', 'still']);
const CALORIES = /^(kcal|kalori\w*|cal|calories?)$/;
const STOP = new Set([
  'biraz', 'x', 'birkac', 'few', 'large', 'medium', 'small', 'icinde', 'bide', 'bi', 'de', 'da', 'icin', 'tam',
  'ekle', 'kaydet', 'orta', 'boy', 'buyuk', 'kucuk', 'dogranmis', 'rendelenmis', 'kiyilmis', 'dovulmus', 'eritilmis', 'silme', 'tepeleme', 'dolusu',
  'bugun', 'dun', 'sabah', 'oglen', 'ogle', 'oglenleyin', 'aksam', 'kahvaltida', 'kahvalti', 'ogun', 'ara', 'ogunde', 'yemeginde', 'yemekte',
  'dir', 'tanesi', 'of', 'some', 'the', 'i', 'for', 'breakfast', 'lunch', 'dinner', 'today',
]);
/** Bu sözcükler yeni bir yemeğe geçildiğini gösterir */
const BREAKS = new Set(['ve', 'and', 'ile', 'with', 'arti', 'plus', 'yedim', 'yedik', 'ictim', 'ictik', 'aldim', 'vardi', 'yaninda', 'sonra', 'ustune', 'ate', 'had', 'drank', 'then', 'also', 'ayrica']);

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
      const n = Object.hasOwn(SYNONYMS, word) ? SYNONYMS[word] : word;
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
}

const MIN_SCORE = 0.45;

/** "şekerli", "kıymalı": yemeğin kendisi değil niteliği. Bu ekle bitmeyen adlar listede. */
const NOT_ADJ = new Set(['ravioli', 'brokoli', 'broccoli', 'chili', 'idli']);
const isAdj = (w: string) => /l[iu]$/.test(w) && !NOT_ADJ.has(w);

/**
 * Sözcük dizisinin BAŞINDAN başlayarak eşleşen yemekler. Baştan ve kesintisiz bakmak, "yarım simit beyaz
 * peynir" cümlesinde miktarın doğru yemeğe gitmesini sağlar.
 */
function matchFoods(words: string[], foods: Food[]): Match[] {
  const out: Match[] = [];
  for (const food of foods) {
    let best: Match | undefined;
    indexed(food).names.forEach((name, nameIx) => {
      const free = new Set(name.keys());
      let covered = 0;
      let sum = 0;
      let hit = '';
      for (const w of words) {
        let top = 0;
        let at = -1;
        for (const j of free) {
          const s = wordScore(w, name[j]);
          if (s > top) [top, at] = [s, j];
        }
        if (!top) break;
        covered++;
        free.delete(at);
        sum += top;
        hit = name[at];
      }
      if (!covered) return;
      // Yalnız niteleyen sözcük tuttuysa yemek o değildir: "sucuklu yumurta" → sucuklu pizza olmasın
      if (covered === 1 && free.size > 0 && isAdj(words[0])) return;
      // "şekerli çay" → şekerpare, "kıymalı ıspanak" → lahmacun olmasın; "peynirli" içindeki peynir kalır
      if (covered === 1 && isAdj(words[0]) && (sum < 0.9 || (words.length > 1 && nameIx > 0 && !indexed(food).names[0].includes(hit)))) return;
      // Adda yalnız niteleyen sözcük tuttuysa da öyle: "vanilya" → vanilyalı dondurma olmasın
      if (covered === 1 && free.size > 0 && isAdj(hit) && stem(hit) !== hit && words[0] !== hit) return;
      // Yazım hatası payı yalnız adın tamamı söylenince geçerli: "kabartma tozu" patates kızartması olmasın
      if (covered === 1 && free.size > 0 && sum < 0.7) return;
      // Adın söylenmeyen kısmı ceza alır; ek adlarda daha çok ("sucuk" deyince sucuklu pizza gelmesin)
      const score = nameIx === 0 ? sum - free.size * 0.12 : sum - 0.2 - free.size * 0.3;
      if (!best || score > best.score) best = { food, score, covered, ownExact: food.source === 'ozel' && nameIx === 0 && free.size === 0 && score > covered - 0.05 };
    });
    if (best) out.push(best);
  }
  const rank = (f: Food) => (f.id.startsWith('malz-') ? 0.25 : f.source === 'ozel' || f.source === 'off' ? 0.03 : f.source === 'katalog' ? 0.02 : 0);
  return out.filter((m) => m.score >= MIN_SCORE).sort((a, b) => b.score + rank(b.food) - (a.score + rank(a.food)) || a.food.name.length - b.food.name.length);
}

function genericFood(word: string, foods: Food[], sure: boolean): Food | undefined {
  // Yazım hatası payı, sözcük bir yemek adında aynen geçmiyorsa verilir: "pie" → pide olmasın
  const key = genericKey(word, !sure && !foods.some((f) => indexed(f).names.some((n) => n.includes(word))));
  return key ? foods.find((f) => f.id === GENERIC[key]) : undefined;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function measureFor(food: Food, unitWords: string[]): number {
  const labels = food.measures.map((m) => normalizeTr(`${m.label} ${m.labelEn ?? ''}`));
  const [unit, prefix] = unitWords;
  const roots = UNITS[unit] ?? [];
  const full = prefix ? labels.findIndex((l) => roots.some((r) => l.includes(`${prefix} ${r}`))) : -1;
  if (full >= 0) return full;
  return roots.map((r) => labels.findIndex((l) => l.split(' ').some((w) => w.startsWith(r)))).find((i) => i >= 0) ?? -1;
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
  if (a.grams) return { ...inGrams(a.qty!), assumed: false };
  if (!food.measures.length) return inGrams(100 * qty);
  if (!a.unit) {
    const whole = Object.hasOwn(WHOLE, food.id) ? WHOLE[food.id] : undefined;
    if (whole && (qty < 1 || a.whole || food.id === 'us-avokado')) return inGrams(whole * qty);
    // Dilimi olan yemeğin yarısı yarım dilim de olabilir: kesin sayılmaz
    return { item: makeItem(food, 0, qty), assumed: qty < 1 && /^(dilim|slice)/.test(food.measures[0].label) };
  }
  const [unit, prefix] = a.unit;
  const measure = measureFor(food, a.unit);
  if (measure < 0) {
    if (Object.hasOwn(ABOUT, unit)) return inGrams(qty * (prefix && SPOON[prefix] ? SPOON[prefix] : ABOUT[unit]));
    // Kutusu olan içeceğin bardağı kutu kadar değildir
    if (food.category === 'icecek' && /^(barda|glass|cup)/.test(unit)) return inGrams(qty * (prefix ? GLASS[prefix] ?? 200 : 200));
    return usual(qty);
  }
  const { label, grams } = food.measures[measure];
  const said = normalizeTr(label);
  if (prefix && language === 'tr' && !said.includes(`${prefix} `)) {
    const ratio = unit === 'kasigi' ? SPOON : GLASS;
    const other = Object.keys(ratio).find((k) => said.startsWith(`${k} `));
    if (other && ratio[prefix]) return inGrams((qty * grams * ratio[prefix]) / ratio[other]);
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
    if (!last || fixed.has(last)) return false;
    Object.assign(last, portion(last.food, a, language));
    fixed.add(last);
    return true;
  }

  function place(words: Token[], lead: Amount | undefined) {
    let rest = words;
    let amount = lead;
    let lost: string[] = [];
    let used = false;
    const add = (food: Food, a: Amount | undefined, alternatives: Food[] = []) => {
      report(lost);
      lost = [];
      afterWater = false;
      const x: ParsedItem = { food, alternatives, ...portion(food, a, language) };
      items.push(x);
      if (a) {
        fixed.add(x);
        used = true;
        amount = undefined;
      }
    };
    while (rest.length) {
      const n = rest.map((w) => w.n);
      // "pizza slice": sonda kalan ölçü bulunan yemeğindir
      if (rest.length === 1 && rest.length < words.length && Object.hasOwn(UNITS, n[0]) && amend({ unit: [n[0]], raw: [rest[0].raw] })) break;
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
      let matches = matchFoods(n, foods);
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
        if (PLAIN.has(n[0]) && rest.length > 1) {
          rest = rest.slice(1);
          continue;
        }
      }
      const generic = matches[0]?.food.id.startsWith('malz-') || matches.some((m) => m.ownExact) || covered > 1 ? undefined : genericFood(n[0], foods, (matches[0]?.score ?? 0) > 0.9);
      if (generic) matches = [{ food: generic, score: 1, covered: 1, ownExact: false }, ...matches.filter((m) => m.food.id !== generic.id)];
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
    for (const p of list) {
      if ('words' in p) {
        place(p.words, lead);
        lead = undefined;
      } else if (after || p === last) {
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
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    const next = tokens[i + 1];
    const now = open();
    if (tk.n === '|') {
      close(true);
      continue;
    }
    // "yumurta yedi" yedi tane değildir
    if (BREAKS.has(tk.n) || (tk.n === 'yedi' && parts.length && !now && (!next || next.n === '|' || BREAKS.has(next.n)))) {
      close(false);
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
      if (Object.hasOwn(UNITS, tk.n)) {
        const a = now ?? start();
        a.unit = [tk.n];
        a.raw.push(tk.raw);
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
  close(true);
  if (carry) report(carry.raw);
  return { items, unknown };
}
