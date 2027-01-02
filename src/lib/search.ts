import { lang } from './i18n';
import type { Food } from './types';
import { editDistance, stem, wordScore } from './words';

const FOLD: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

/**
 * Türkçe arama için metni sadeleştirir: Türkçe küçük harfe çevirir (İ→i, I→ı),
 * ardından aksanları kaldırır. "ÇORBA", "corba" ve "Çorba" aynı sonucu verir.
 */
export function normalizeTr(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıiöşüâîû]/g, (ch) => FOLD[ch] ?? ch)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface Indexed {
  food: Food;
  name: string;
  words: string[];
  aliases: string[];
}

/** Tek başına söylenen genel adlar → en olası yemek; diğerleri "Bu değilse" listesinde kalır */
export const GENERIC: Record<string, string> = {
  yumurta: 'yumurta-haslama', ekmek: 'beyaz-ekmek', peynir: 'beyaz-peynir', zeytin: 'siyah-zeytin', pilav: 'pirinc-pilavi', kofte: 'izgara-kofte',
  corba: 'mercimek-corbasi', salata: 'coban-salatasi', doner: 'et-doner', fasulye: 'kuru-fasulye', borek: 'su-boregi', dolma: 'dolma-biber', tavuk: 'tavuk-izgara',
  nohut: 'nohut', tost: 'kasarli-tost', balik: 'levrek', pide: 'kiymali-pide', kahve: 'turk-kahvesi', sote: 'tavuk-sote', coke: 'kola', baklava: 'baklava', yogurt: 'yogurt', sut: 'sut', cay: 'cay',
  egg: 'yumurta-haslama', eggs: 'yumurta-haslama', bread: 'beyaz-ekmek', rice: 'pirinc-pilavi', cheese: 'beyaz-peynir', tea: 'cay', milk: 'sut', salad: 'coban-salatasi', chicken: 'tavuk-izgara',
  muz: 'muz', kola: 'kola', cola: 'kola', bira: 'bira', beer: 'bira', sarap: 'kirmizi-sarap', wine: 'kirmizi-sarap', coffee: 'us-filtre-kahve', toast: 'beyaz-ekmek', fish: 'levrek', soup: 'mercimek-corbasi', turkey: 'us-hindi', hindi: 'us-hindi', cips: 'us-patates-cipsi', pizza: 'us-peynirli-pizza', dondurma: 'us-vanilyali-dondurma', gozleme: 'gozleme', omlet: 'us-cirpilmis-yumurta', omelet: 'us-cirpilmis-yumurta', pilaf: 'pirinc-pilavi', pickle: 'us-salatalik-tursusu', pickles: 'us-salatalik-tursusu',
  // Türkçede soda maden suyudur, İngilizcede gazlı içecek
  soda: lang === 'en' ? 'kola' : 'maden-suyu',
};

/** İngiltere'de kullanılan adlar; yemek adları Amerikan İngilizcesiyle yazılı */
export const SYNONYMS: Record<string, string> = {
  aubergine: 'eggplant', aubergines: 'eggplant', courgette: 'zucchini', courgettes: 'zucchini', crisps: 'chips', prawn: 'shrimp', prawns: 'shrimp', yoghurt: 'yogurt', porridge: 'oatmeal', mayo: 'mayonnaise', guac: 'guacamole', omelette: 'omelet', omelettes: 'omelet', omelets: 'omelet', sugarfree: 'unsweetened',
};

/** Genel ad: aynen, eki atılmış ya da (`typo`) tek harf hatasıyla: "egs" → eggs, "yumrta" → yumurta */
export function genericKey(word: string, typo: boolean): string | undefined {
  if (Object.hasOwn(GENERIC, word)) return word;
  if (Object.hasOwn(GENERIC, stem(word))) return stem(word);
  if (!typo || word.length < 3) return undefined;
  return Object.keys(GENERIC).find((k) => k[0] === word[0] && k.length >= 3 && Math.max(k.length, word.length) >= 4 && editDistance(word, k, 1) <= 1);
}

const cache = new WeakMap<Food, Indexed>();

function index(food: Food): Indexed {
  let ix = cache.get(food);
  if (!ix) {
    const name = normalizeTr(food.name);
    ix = { food, name, words: name.split(' '), aliases: [...(food.aliases ?? []), food.nameEn ?? '', food.brand ?? ''].filter(Boolean).map(normalizeTr) };
    cache.set(food, ix);
  }
  return ix;
}

function tokenScore(ix: Indexed, token: string): number {
  // Sözcüğün tamamı, yalnız başına uyandan önce: "ekmek" → Beyaz ekmek, "yumurta" → Yumurtalı ekmek değil
  const whole = ix.words.includes(token) ? 0.6 : 0;
  if (ix.name.startsWith(token)) return 4 + whole;
  if (ix.words.some((w) => w.startsWith(token))) return 3 + whole;
  if (ix.aliases.some((a) => a.startsWith(token))) return 2;
  if (ix.name.includes(token) || ix.aliases.some((a) => a.includes(token))) return 1;
  return 0;
}

/**
 * Domuz içeren yemeği ayırt eden sözcükler. Bunlardan biri ya da yemeğin birkaç sözcüklük tam adı ("fried rice") söylenmedikçe öyle bir yemek
 * yazarak eklemede seçilmez, aramada başka yemeğin önüne geçmez: "pizza", "sandviç", "noodle", "ribs" diyen domuz istememiş olabilir.
 */
export const PORK_SAID = new Set([
  'domuz', 'pork', 'jambon', 'jambonlu', 'ham', 'bacon', 'pepperoni', 'pepperonili', 'bratwurst',
  'blt', 'club', 'kulup', 'nachos', 'nacho', 'benedict', 'ramen', 'mein', 'minestrone', 'calzone', 'wonton', 'bao', 'baozi', 'gyoza', 'paella', 'tamale', 'pierogi', 'piyerogi', 'varenik', 'golabki', 'burrito', 'enchilada',
]);

/**
 * Aranan, domuz içeren yemeği ayırt ediyor mu: o sözcük ya da adlarından birinin tamamı yazılmış (`near`: yazım hatasıyla). `others` başka yemeğin adında
 * tam geçenler: "pepper" pepperoni'nin başı değildir.
 */
const namesPork = (ix: Indexed, tokens: string[], others: Set<string>, near = false): boolean =>
  [ix.name, ...ix.aliases].some((name) => {
    const words = name.split(' ');
    const at = (t: string) => words.find((w) => w === t) ?? (others.has(t) ? undefined : words.find((w) => w.startsWith(t) || (near && wordScore(t, w) > 0)));
    return tokens.some((t) => t.length > 2 && PORK_SAID.has(at(t) ?? '')) || (tokens.length > 1 && words.every((w) => tokens.some((t) => at(t) === w)));
  });

/** Aranan sözcükler, İngiliz adları katalogdakine çevrilmiş */
export const queryWords = (query: string): string[] => normalizeTr(query).split(' ').map((w) => (Object.hasOwn(SYNONYMS, w) ? SYNONYMS[w] : w));

export function searchFoods(query: string, foods: Food[], limit = 30): Food[] {
  const tokens = queryWords(query);
  const q = tokens.join(' ');
  if (!q) return [];
  // Su yemek değildir: "water" karpuz, "su" sucuk getirmez; adında "su" geçen su böreği kalır
  if (q === 'su' || q === 'water') return foods.filter((f) => f.id === 'maden-suyu' || index(f).words.includes(q)).sort((a, b) => Number(b.id === 'maden-suyu') - Number(a.id === 'maden-suyu'));
  // Tek ve genel sözcükte en yaygın hâli başa gelir; yazarken de ("yumur")
  const common = tokens.length === 1 && q.length >= 3 ? new Set(Object.keys(GENERIC).filter((k) => k.startsWith(q)).map((k) => GENERIC[k])) : new Set<string>();
  const others = new Set(tokens.filter((w) => foods.some((f) => !f.pork && index(f).words.includes(w))));
  const scored: { food: Food; score: number; last: boolean }[] = [];
  for (const food of foods) {
    const ix = index(food);
    let total = 0;
    let ok = true;
    for (const t of tokens) {
      // "coke" ve "toast" gibi genel ad yemeğin adında geçmese de onu getirir
      const s = tokenScore(ix, t) || (common.has(food.id) && Object.hasOwn(GENERIC, q) ? 4 : 0);
      if (s === 0) {
        ok = false;
        break;
      }
      total += s;
    }
    if (ok) {
      // Kullanıcının kendi yemekleri eşit puanda öne çıksın
      if (food.source === 'ozel' || food.source === 'off') total += 0.5;
      // Aynı puanda Türk mutfağı kataloğu USDA'nın önünde
      else if (food.source === 'katalog') total += 0.25;
      if (ix.name === q) total += 3;
      if (common.has(food.id)) total += 2;
      scored.push({ food, score: total, last: !!food.pork && food.source === 'usda' && !namesPork(ix, tokens, others) });
    }
  }
  if (!scored.length && q.length >= 3) return similarFoods(tokens, foods, limit, others);
  // "pizza" yazana önce domuzsuzu
  scored.sort((a, b) => Number(a.last) - Number(b.last) || b.score - a.score || a.food.name.length - b.food.name.length || a.food.name.localeCompare(b.food.name, 'tr'));
  return scored.slice(0, limit).map((x) => x.food);
}

/** Hiç sonuç yoksa: yazım hatası ("lahmacum", "karnıyarik") ve ek ("böreği", "mantıyı") hoş görülür. Her sözcük tutmalıdır. */
function similarFoods(tokens: string[], foods: Food[], limit: number, others: Set<string>): Food[] {
  // "türk kahvesi" ile "turkkahvesi" aynı sayılır
  const joined = tokens.join('');
  // Yanlış yazılan genel adda da en yaygın yemek başa gelir
  const key = tokens.length === 1 ? genericKey(joined, true) : undefined;
  const common = key && GENERIC[key];
  const scored: { food: Food; score: number }[] = [];
  for (const food of foods) {
    const ix = index(food);
    // "kavurma" domuz kaburga değildir
    if (food.pork && food.source === 'usda' && !namesPork(ix, tokens, others, true)) continue;
    let best = 0;
    for (const [i, name] of [ix.name, ...ix.aliases].entries()) {
      const words = name.split(' ');
      let sum = 0;
      for (const t of tokens) {
        const s = Math.max(...words.map((w) => wordScore(t, w)));
        if (!s) {
          sum = 0;
          break;
        }
        sum += s;
      }
      const whole = words.length > 1 || tokens.length > 1 ? wordScore(joined, words.join('')) * tokens.length : 0;
      // Ek adla ve uzun adla eşleşme, yemeğin kendi adından sonra gelir
      const score = Math.max(sum, whole);
      if (score) best = Math.max(best, score - Math.max(0, words.length - tokens.length) * 0.05 - (i ? 0.1 : 0));
    }
    if (food.id === common) best = Math.max(best, tokens.length) + 0.5;
    if (best > 0) scored.push({ food, score: best + (food.source === 'usda' ? 0 : 0.05) });
  }
  const top = Math.max(0, ...scored.map((x) => x.score));
  return scored
    .filter((x) => x.score >= top - 0.35)
    .sort((a, b) => b.score - a.score || a.food.name.length - b.food.name.length)
    .slice(0, Math.min(limit, 8))
    .map((x) => x.food);
}
