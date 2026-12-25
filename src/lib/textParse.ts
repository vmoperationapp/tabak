import { typicalPortion } from '../data/typical';
import { makeItem } from './portions';
import { normalizeTr } from './search';
import type { Food, MealItem } from './types';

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
  /** Miktar söylenmedi; tipik porsiyon kondu */
  assumed: boolean;
}

export interface ParsedText {
  items: ParsedItem[];
  unknown: string[];
}

const NUMBERS: Record<string, number> = {
  bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10,
  yarim: 0.5, ceyrek: 0.25,
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, quarter: 0.25,
};
const GRAM = new Set(['g', 'gr', 'gram', 'grams', 'ml', 'mililitre']);
const KILO = new Set(['kg', 'kilo', 'kilogram', 'litre', 'lt', 'l', 'liter']);
/** Ölçü sözcüğü → ölçü adında aranacak kökler (Türkçe ve İngilizce adlar için) */
const UNITS: Record<string, string[]> = {
  dilim: ['dilim', 'slice'], slice: ['slice', 'dilim'], slices: ['slice', 'dilim'],
  kase: ['kase', 'bowl'], bowl: ['bowl', 'kase'], bowls: ['bowl', 'kase'],
  bardak: ['bardak', 'bardag', 'glass', 'cup'], bardagi: ['bardag', 'glass', 'cup'], glass: ['glass', 'bardag'], glasses: ['glass', 'bardag'], cup: ['cup', 'bardag', 'glass'], cups: ['cup', 'bardag', 'glass'],
  porsiyon: ['porsiyon', 'serving', 'portion'], serving: ['serving', 'portion', 'porsiyon'], servings: ['serving', 'portion', 'porsiyon'], portion: ['serving', 'portion', 'porsiyon'], tabak: ['tabak', 'porsiyon', 'plate', 'serving', 'portion'], plate: ['plate', 'serving', 'portion', 'porsiyon'],
  adet: ['adet', 'piece', 'orta', 'medium'], tane: ['adet', 'piece', 'orta', 'medium'], piece: ['piece', 'adet'], pieces: ['piece', 'adet'],
  kasik: ['kasig', 'spoon'], kasigi: ['kasig', 'spoon'], tablespoon: ['tablespoon', 'yemek kasig'], tablespoons: ['tablespoon', 'yemek kasig'], teaspoon: ['teaspoon', 'cay kasig', 'tatli kasig'], teaspoons: ['teaspoon', 'cay kasig', 'tatli kasig'],
  parca: ['parca', 'adet', 'dilim', 'piece', 'slice'],
  avuc: ['avuc', 'handful'], handful: ['handful', 'avuc'], kepce: ['kepce', 'ladle'], fincan: ['fincan', 'cup'], paket: ['paket', 'pack'], kutu: ['kutu', 'can', 'carton'], sise: ['sise', 'bottle'],
};
/** "yemek kaşığı", "su bardağı" gibi ikili ölçülerin ilk sözcüğü */
const UNIT_PREFIX = new Set(['yemek', 'tatli', 'cay', 'su', 'corba']);
const STOP = new Set([
  'biraz', 'icinde', 'bide', 'bi', 'de', 'da', 'icin', 'tam',
  'ekle', 'kaydet',
  'bugun', 'dun', 'sabah', 'oglen', 'ogle', 'oglenleyin', 'aksam', 'kahvaltida', 'kahvalti', 'ogun', 'ara', 'ogunde', 'yemeginde', 'yemekte',
  'of', 'some', 'the', 'i', 'for', 'breakfast', 'lunch', 'dinner', 'today',
]);
/** Tek başına söylenen genel adlar → en olası yemek; diğerleri "Bu değilse" listesinde kalır */
const GENERIC: Record<string, string> = {
  yumurta: 'yumurta-haslama', ekmek: 'beyaz-ekmek', peynir: 'beyaz-peynir', zeytin: 'siyah-zeytin', pilav: 'pirinc-pilavi', kofte: 'izgara-kofte',
  corba: 'mercimek-corbasi', salata: 'coban-salatasi', doner: 'et-doner', fasulye: 'kuru-fasulye', borek: 'su-boregi', dolma: 'dolma-biber', tavuk: 'tavuk-izgara',
  balik: 'levrek', pide: 'kiymali-pide', kahve: 'turk-kahvesi', sote: 'tavuk-sote', coke: 'kola', baklava: 'baklava', yogurt: 'yogurt', sut: 'sut', cay: 'cay',
  egg: 'yumurta-haslama', eggs: 'yumurta-haslama', bread: 'beyaz-ekmek', rice: 'pirinc-pilavi', cheese: 'beyaz-peynir', tea: 'cay', milk: 'sut', salad: 'coban-salatasi', chicken: 'tavuk-izgara',
};
/** Bu sözcükler yeni bir yemeğe geçildiğini gösterir */
const BREAKS = new Set(['ve', 'and', 'ile', 'with', 'arti', 'plus', 'yedim', 'yedik', 'ictim', 'ictik', 'aldim', 'vardi', 'yaninda', 'sonra', 'ustune', 'ate', 'had', 'drank', 'then', 'also', 'ayrica']);
const SUFFIXES = ['larini', 'lerini', 'lari', 'leri', 'lar', 'ler', 'sini', 'suyu', 'nin', 'nun', 'dan', 'den', 'tan', 'ten', 'yla', 'yle', 'li', 'lu', 'si', 'su', 'yi', 'yu', 'ni', 'nu', 'la', 'le', 'es', 'i', 'u', 's'];

interface Token {
  raw: string;
  n: string;
  num?: number;
}

function tokenize(text: string): Token[] {
  const prepared = text
    .replace(/(\d)\s*[,.]\s*(\d)/g, '$1.$2')
    .replace(/½/g, ' yarım ')
    .replace(/¼/g, ' çeyrek ')
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_, a: string, b: string) => String(Number(a) / Math.max(1, Number(b))))
    .replace(/(\d)(?=[a-zçğıöşü])/gi, '$1 ')
    .replace(/[,;+\n&]|\.(?!\d)/g, ' | ');
  return prepared
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => {
      if (raw === '|') return { raw, n: '|' };
      if (/^\d+(\.\d+)?$/.test(raw)) return { raw, n: raw, num: Number(raw) };
      const n = normalizeTr(raw).replace(/\s/g, '');
      return { raw, n, num: Object.hasOwn(NUMBERS, n) ? NUMBERS[n] : undefined };
    })
    .filter((x) => x.n !== '');
}

function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

const stem = (w: string): string => {
  const s = SUFFIXES.find((x) => w.endsWith(x) && w.length - x.length >= 3);
  // Ünsüz yumuşaması: ekmeği → ekmek, böreği → börek, dolabı → dolap
  return s ? w.slice(0, -s.length).replace(/g$/, 'k').replace(/b$/, 'p') : w;
};

/** 0: ilgisiz, 1: tam aynı sözcük */
function wordScore(token: string, word: string): number {
  if (token === word) return 1;
  if (token.length < 3 || word.length < 3) return 0;
  const a = stem(token);
  const b = stem(word);
  if (a === b || token === b || a === word) return 0.92;
  if (word.startsWith(token)) return 0.8;
  if (word.startsWith(a) && a.length >= 4) return 0.75;
  const max = Math.min(token.length, word.length) >= 7 ? 2 : Math.min(token.length, word.length) >= 4 ? 1 : 0;
  return max && token[0] === word[0] && Math.min(editDistance(token, word, max), editDistance(token, b, max)) <= max ? 0.65 : 0;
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
      }
      if (!covered) return;
      // Yalnız niteleyen sözcük tuttuysa yemek o değildir: "sucuklu yumurta" → sucuklu pizza olmasın
      if (covered === 1 && free.size > 0 && /l[iu]$/.test(words[0])) return;
      // Adın söylenmeyen kısmı ceza alır; ek adlarda daha çok ("sucuk" deyince sucuklu pizza gelmesin)
      const score = nameIx === 0 ? sum - free.size * 0.12 : sum - 0.2 - free.size * 0.3;
      if (!best || score > best.score) best = { food, score, covered, ownExact: food.source === 'ozel' && nameIx === 0 && free.size === 0 && score > covered - 0.05 };
    });
    if (best) out.push(best);
  }
  const rank = (f: Food) => (f.source === 'ozel' || f.source === 'off' ? 0.03 : f.source === 'katalog' ? 0.02 : 0);
  return out.filter((m) => m.score >= MIN_SCORE).sort((a, b) => b.score + rank(b.food) - (a.score + rank(a.food)) || a.food.name.length - b.food.name.length);
}

function genericFood(word: string, foods: Food[]): Food | undefined {
  const w = stem(word);
  const key = Object.hasOwn(GENERIC, word) ? word : Object.hasOwn(GENERIC, w) ? w : word.length >= 4 ? Object.keys(GENERIC).find((k) => k.length >= 4 && k[0] === word[0] && editDistance(word, k, 1) <= 1) : undefined;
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

export function parseMealText(text: string, foods: Food[]): ParsedText {
  const items: ParsedItem[] = [];
  const unknown: string[] = [];

  let qty: number | undefined;
  let grams = false;
  let unit: string[] | undefined;
  let words: Token[] = [];

  const flush = () => {
    let rest = words;
    let first = true;
    const lost: string[] = [];
    while (rest.length) {
      let matches = matchFoods(rest.map((w) => w.n), foods);
      const generic = matches.some((m) => m.ownExact) || (matches[0]?.covered ?? 0) > 1 ? undefined : genericFood(rest[0].n, foods);
      if (generic) matches = [{ food: generic, score: 1, covered: 1, ownExact: false }, ...matches.filter((m) => m.food.id !== generic.id)];
      const top = matches[0];
      if (!top) {
        lost.push(rest[0].raw);
        rest = rest.slice(1);
        continue;
      }
      const food = top.food;
      const amount = first ? { qty, grams, unit } : { qty: undefined, grams: false, unit: undefined };
      const typical = typicalPortion(food);
      let item: MealItem;
      let assumed = false;
      if (amount.qty !== undefined && amount.grams) item = makeItem(food, 'gram', clamp(amount.qty, 1, 5000));
      else {
        const measure = amount.unit ? measureFor(food, amount.unit) : 0;
        if (amount.qty === undefined && !amount.unit) assumed = true;
        if (assumed) item = makeItem(food, typical.measure, typical.quantity);
        else if (!food.measures.length) {
          item = makeItem(food, 'gram', 100);
          assumed = true;
        } else {
          item = makeItem(food, Math.max(0, measure), clamp(amount.qty ?? 1, 0.25, 40));
          assumed = measure < 0;
        }
      }
      items.push({
        item,
        food,
        assumed,
        alternatives: matches.slice(1).filter((m) => m.covered >= top.covered).slice(0, 5).map((m) => m.food),
      });
      rest = rest.slice(top.covered);
      first = false;
    }
    if (lost.length) unknown.push(lost.join(' '));
    words = [];
    qty = undefined;
    grams = false;
    unit = undefined;
  };

  const tokens = tokenize(text);
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    const next = tokens[i + 1];
    if (tk.n === '|') {
      flush();
      continue;
    }
    if (tk.n === 'bucuk') {
      qty = (qty ?? 0) + 0.5;
      continue;
    }
    if (tk.num !== undefined) {
      if (words.length) flush();
      // "yarım su bardağı", "iki yarım" değil; art arda sayıda sonuncusu geçerli
      qty = tk.num;
      continue;
    }
    if (qty !== undefined && !words.length && GRAM.has(tk.n)) {
      grams = true;
      continue;
    }
    if (qty !== undefined && !words.length && KILO.has(tk.n)) {
      grams = true;
      qty *= 1000;
      continue;
    }
    if (!words.length && UNIT_PREFIX.has(tk.n) && next && (next.n.startsWith('kasi') || next.n.startsWith('barda')) && !unit) {
      unit = [next.n.startsWith('kasi') ? 'kasigi' : 'bardagi', tk.n];
      i++;
      continue;
    }
    if (!words.length && !unit && Object.hasOwn(UNITS, tk.n)) {
      unit = [tk.n];
      continue;
    }
    if (BREAKS.has(tk.n)) {
      flush();
      continue;
    }
    if (STOP.has(tk.n)) continue;
    words.push(tk);
  }
  flush();
  return { items, unknown };
}
