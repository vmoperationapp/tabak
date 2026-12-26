import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { INGREDIENT_FOODS } from '../../src/data/ingredientFoods';
import { USDA_FOODS } from '../../src/data/usda';
import { parseMealText } from '../../src/lib/textParse';

// Tarif düzenleyicideki sıra: önce çiğ malzemeler, sonra yemekler
const pool = [...INGREDIENT_FOODS, ...CATALOG, ...USDA_FOODS];
const parse = (text: string) => {
  const r = parseMealText(text, pool);
  return { items: r.items.map((x) => `${x.food.id}:${Math.round(x.item.grams)}${x.assumed ? '*' : ''}`), unknown: r.unknown };
};

/** Elle yazılmış, evde yazıldığı gibi bozuk listeler. `*` miktarın varsayıldığını (kullanıcıya gösterilir) belirtir. */
const LISTS: [name: string, text: string, expected: string[]][] = [
  ['mercimek çorbası', '1 su bardağı kırmızı mercimek\n1 adet soğan\n1 adet havuç\n1 yemek kaşığı salça\n2 yemek kaşığı tereyağı\n1 tatlı kaşığı tuz\n1 çay kaşığı kimyon', ['malz-kirmizi-mercimek:180', 'malz-sogan:100', 'malz-havuc:70', 'malz-salca:20', 'malz-tereyagi:28', 'malz-tuz:12', 'malz-kimyon:2']],
  ['karnıyarık', '6 adet patlıcan, 250 gr kıyma, 2 orta boy soğan, 3 diş sarımsak, 1 çay bardağı sıvı yağ, yarım demet maydanoz', ['malz-patlican:1380', 'malz-kiyma:250', 'malz-sogan:200', 'malz-sarimsak:9', 'malz-aycicek-yagi:92', 'malz-maydanoz:25']],
  ['kek', '3 yumurta\n1 su bardağı şeker\n1 su bardağı süt\nyarım su bardağı sıvıyağ\n2,5 su bardağı un\n1 paket kabartma tozu\n1 su bardağı ceviz içi', ['malz-yumurta:150', 'malz-seker:169', 'malz-sut:206', 'malz-aycicek-yagi:92', 'malz-un:265', 'malz-kabartma-tozu:10', 'malz-ceviz:99']],
  ['mücver', '3 tane kabak, 2 yumurta, 4 yemek kaşığı un, 100 gram beyaz peynir, yarım demet dereotu', ['malz-kabak:600', 'malz-yumurta:100', 'malz-un:40', 'beyaz-peynir:100', 'malz-dereotu:25']],
  ['pilav', 'iki su bardağı pirinç, 3 yemek kaşığı zeytinyağı, tuz', ['malz-pirinc:360', 'malz-zeytinyagi:42', 'malz-tuz:6*']],
  ['ıspanak yemeği', 'yarım kilo ıspanak\n1 büyük soğan\n1 çay bardağı pirinç\n1 kase yoğurt', ['malz-ispanak:500', 'malz-sogan:100', 'malz-pirinc:90', 'malz-yogurt:207*']],
];

describe('tarif malzemelerini listeden okuma', () => {
  it.each(LISTS)('%s', (_, text, expected) => expect(parse(text)).toEqual({ items: expected, unknown: [] }));

  it('bilmediğini benzetmez, söyler', () => {
    expect(parse('1 paket vanilya').items).toEqual([]);
    expect(parse('1 paket vanilya').unknown.join(' ')).toContain('vanilya');
    expect(parse('yarım çay bardağı pekmez, 1 tutam zerdeçal').unknown.join(' ')).toContain('zerdeçal');
  });

  it('bardak ve kaşık ölçüleri birbiriyle tutarlı', () => {
    for (const f of INGREDIENT_FOODS) {
      const g = (label: string) => f.measures.find((m) => m.label === label)?.grams;
      const cup = g('su bardağı');
      const tea = g('çay bardağı');
      if (cup && tea) expect(Math.abs(cup / tea - 2), f.name).toBeLessThan(0.05);
      expect(f.measures.every((m) => m.grams > 0), f.name).toBe(true);
      expect(new Set(f.measures.map((m) => m.label)).size, f.name).toBe(f.measures.length);
    }
  });
});
