import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { EVERYDAY } from '../../src/data/foodWords';
import { OPEN_INGREDIENTS } from '../../src/data/ingredientFoods';
import { USDA_FOODS } from '../../src/data/usda';
import { localizeFood } from '../../src/lib/foodLang';
import { normalizeTr, searchFoods } from '../../src/lib/search';
import { parseMealText } from '../../src/lib/textParse';
import type { Food } from '../../src/lib/types';

// Uygulamanın yazarak eklemede kullandığı liste; İngilizcede malzeme adları da İngilizcedir
const tr = [...CATALOG, ...USDA_FOODS, ...OPEN_INGREDIENTS];
const english = (f: Food): Food => (f.id.startsWith('malz-') ? { ...f, name: f.aliases![0], aliases: [f.name, ...f.aliases!.slice(1)] } : localizeFood(f, 'en'));
const pools = { tr, en: tr.map(english) };
type L = 'tr' | 'en';
const show = (text: string, l: L) => {
  const r = parseMealText(text, pools[l], l);
  return [r.items.map((x) => `${x.food.id} ${Math.round(x.item.grams)}${x.assumed ? '*' : ''}`).join(', '), ...r.unknown].join(' ?? ');
};
const check = (l: L, rows: [string, string][]) => it.each(rows)('%s', (text, expected) => expect(show(text, l)).toBe(expected));

describe('günlük sözcük yazım payıyla yemeğe dönmez (N-25)', () => {
  check('tr', [
    ['2 kare çikolata', 'us-sutlu-cikolata 16'], ['bir kare bitter çikolata', 'us-bitter-cikolata 8'], ['çikolata 2 kare', 'us-sutlu-cikolata 16'], ['bir kare baklava', 'baklava 40'],
    ['günde 3 kere çay içtim', 'cay 300'], ['3 kez kahve içtim', 'turk-kahvesi 195'], ['pilav falan yedim', 'pirinc-pilavi 150*'], ['işte 2 köfte filan', 'izgara-kofte 60'],
    ['1 uzun simit', 'simit 110 ?? uzun'], ['yarım kısa pide', 'kiymali-pide 140 ?? kısa'], ['geç kahvaltı, 2 yumurta', 'yumurta-haslama 100'], ['suda haşlanmış yumurta', 'yumurta-haslama 50*'],
    ['hiçbir şey yemedim', ''],
  ]);
  check('en', [
    ['had a late breakfast, 2 eggs', 'yumurta-haslama 100'], ['2 squares of milk chocolate', 'us-sutlu-cikolata 16'], ['1 square dark chocolate', 'us-bitter-cikolata 8'], ['3 times tea', 'cay 300'],
    ['rice and stuff', 'pirinc-pilavi 150*'], ['about 2 slices of pizza', 'us-peynirli-pizza 238'], ['maybe 2 eggs', 'yumurta-haslama 100'],
  ]);

  const names = new Set(tr.flatMap((f) => [f.name, f.nameEn ?? '', ...(f.aliases ?? [])].flatMap((n) => normalizeTr(n.replace(/\(.*?\)/g, ' ')).split(/[^a-z]+/))));
  it('geniş bir günlük sözcük listesinden hiçbiri, kendisi bir yemek adında geçmiyorsa yemek getirmez', () => {
    // "mayo" mayonezdir, "wing" tavuk kanadı
    const fine = new Set(['mayo', 'wing']);
    for (const l of ['tr', 'en'] as const) {
      const words = [...new Set(readFileSync(`tests/unit/gunluk-${l}.txt`, 'utf8').split(/\s+/).filter(Boolean))].filter((w) => !names.has(normalizeTr(w)) && !fine.has(w));
      expect(words.length).toBeGreaterThan(1000);
      expect(words.filter((w) => parseMealText(w, pools[l], l).items.length).map((w) => `${w}: ${show(w, l)}`)).toEqual([]);
    }
  }, 30_000);
  it('atlanan sözcüklerin hiçbiri bir yemek adı değildir', () => expect([...EVERYDAY].filter((w) => names.has(w))).toEqual([]));
  it('yazım hatası payı durur', () => {
    expect(['yumrta', 'simt', 'ekmk', 'köfe', 'ayrn', 'pilva'].map((w) => show(w, 'tr').split(' ')[0])).toEqual(['yumurta-haslama', 'simit', 'beyaz-ekmek', 'izgara-kofte', 'ayran', 'pirinc-pilavi']);
    expect(['yogrt', 'chese', 'brad', 'piza'].map((w) => show(w, 'en').split(' ')[0])).toEqual(['yogurt', 'beyaz-peynir', 'beyaz-ekmek', 'us-peynirli-pizza']);
  });
});

describe('taze soğan ve turşunun öteki İngilizce adları (N-26)', () => {
  check('en', [
    ['2 green onions and 1 egg', 'malz-taze-sogan 40, yumurta-haslama 50'], ['1 green onion', 'malz-taze-sogan 20'], ['2 scallions', 'malz-taze-sogan 40'], ['1 scallion', 'malz-taze-sogan 20'], ['2 spring onions', 'malz-taze-sogan 40'],
    ['1 onion', 'malz-sogan 100'], ['1 pickle', 'us-salatalik-tursusu 30'], ['3 pickles', 'us-salatalik-tursusu 90'], ['2 slices of pickle', 'us-salatalik-tursusu 14'], ['burger with pickles', 'us-hamburger 145*, us-salatalik-tursusu 30*'],
  ]);
  check('tr', [['2 yeşil soğan', 'malz-taze-sogan 40'], ['2 taze soğan', 'malz-taze-sogan 40'], ['1 soğan', 'malz-sogan 100']]);
  it('arama da bulur', () => {
    for (const q of ['green onion', 'green onions', 'scallion', 'scallions', 'spring onion']) expect(searchFoods(q, pools.en, 5)[0]?.id, q).toBe('malz-taze-sogan');
    for (const q of ['pickle', 'pickles']) expect(searchFoods(q, pools.en, 5)[0]?.id, q).toBe('us-salatalik-tursusu');
  });
});
