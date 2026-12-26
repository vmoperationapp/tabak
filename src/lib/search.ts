import type { Food } from './types';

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
};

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

export function searchFoods(query: string, foods: Food[], limit = 30): Food[] {
  const q = normalizeTr(query);
  if (!q) return [];
  const tokens = q.split(' ');
  // Tek ve genel sözcükte en yaygın hâli başa gelir; yazarken de ("yumur")
  const common = tokens.length === 1 && q.length >= 3 ? new Set(Object.keys(GENERIC).filter((k) => k.startsWith(q)).map((k) => GENERIC[k])) : new Set<string>();
  const scored: { food: Food; score: number }[] = [];
  for (const food of foods) {
    const ix = index(food);
    let total = 0;
    let ok = true;
    for (const t of tokens) {
      const s = tokenScore(ix, t);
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
      scored.push({ food, score: total });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.food.name.length - b.food.name.length || a.food.name.localeCompare(b.food.name, 'tr'));
  return scored.slice(0, limit).map((x) => x.food);
}
