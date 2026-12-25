import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { USDA_FOODS } from '../../src/data/usda';
import { parseMealText } from '../../src/lib/textParse';
import type { Food } from '../../src/lib/types';

const foods: Food[] = [...CATALOG, ...USDA_FOODS];
const short = (text: string, list = foods) => parseMealText(text, list).items.map((x) => `${x.food.id}:${x.item.grams}${x.assumed ? '*' : ''}`);

describe('yazarak ekleme', () => {
  it.each([
    ['2 yumurta, 1 dilim ekmek ve bir bardak çay', ['yumurta-haslama:100', 'beyaz-ekmek:30', 'cay:100']],
    ['iki yumurta bir dilim tam buğday ekmeği', ['yumurta-haslama:100', 'tam-bugday-ekmegi:30']],
    ['yarım simit beyaz peynir domates', ['simit:55', 'beyaz-peynir:30*', 'domates:120*']],
    ['150 gram ızgara tavuk', ['tavuk-izgara:150']],
    ['bir buçuk porsiyon adana kebap ve ayran', ['adana:270', 'ayran:200*']],
    ['öğlen iki tane lahmacun yedim yanında ayran içtim', ['lahmacun:320', 'ayran:200*']],
    ['200 ml süt, 4 yemek kaşığı yulaf, 1 muz', ['sut:200', 'yulaf:40', 'muz:120']],
    ['3 köfte, kola', ['izgara-kofte:90', 'kola:330*']],
    ['yarım kilo mandalina', ['mandalina:500']],
    ['kuru fasulye pilav cacık', ['kuru-fasulye:220*', 'pirinc-pilavi:150*', 'cacik:200*']],
  ])('%s', (text, expected) => expect(short(text)).toEqual(expected));

  it('yazım hatasını tolere eder', () => expect(short('mercimek çorbasi, tavk sote').map((s) => s.split(':')[0])).toEqual(['mercimek-corbasi', 'tavuk-sote']));
  it('tanımadığını uydurmaz, ayrıca bildirir', () => {
    const r = parseMealText('şakşuka ve bir elma', foods);
    expect(r.items.map((x) => x.food.id)).toEqual(['elma']);
    expect(r.unknown.join(' ')).toContain('şakşuka');
    expect(parseMealText('hiçbir şey yemedim', foods).items).toEqual([]);
    expect(parseMealText('', foods)).toMatchObject({ items: [], unknown: [] });
  });
  it('niteleyen sözcük başka yemeğe dönüşmez', () => expect(short('sucuklu yumurta').map((s) => s.split(':')[0])).toEqual(['yumurta-haslama']));
  it('kullanıcının kendi yemeği aynı adlı genel yemekten önce gelir', () => {
    const own: Food = { ...CATALOG[0], id: 'ozel-1', name: 'Pilav', source: 'ozel', measures: [{ label: 'tabak', grams: 240 }] };
    expect(short('pilav', [...foods, own])[0]).toMatch(/^ozel-1:/);
  });
  it('makul olmayan miktarı sınırlar', () => {
    for (const x of parseMealText('999999 yumurta, 0 elma', foods).items) {
      expect(x.item.grams).toBeGreaterThan(0);
      expect(x.item.grams).toBeLessThanOrEqual(5000);
    }
  });
});
