import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { USDA_FOODS } from '../../src/data/usda';
import { normalizeTr, searchFoods } from '../../src/lib/search';
import type { Food } from '../../src/lib/types';

describe('Türkçe arama', () => {
  it('Türkçe büyük/küçük harf ve aksanları sadeleştirir', () => {
    expect(normalizeTr('İSKENDER')).toBe('iskender');
    expect(normalizeTr('ISKENDER')).toBe('iskender');
    expect(normalizeTr('Çoban Salatası')).toBe('coban salatasi');
    expect(normalizeTr('ŞİŞ  köfte!')).toBe('sis kofte');
  });

  it('aksansız yazılan sorguyla bulur', () => {
    expect(searchFoods('corba', CATALOG).map((f) => f.id)).toContain('mercimek-corbasi');
    expect(searchFoods('cacik', CATALOG)[0].id).toBe('cacik');
    expect(searchFoods('iskender', CATALOG)[0].id).toBe('iskender');
    expect(searchFoods('çay', CATALOG)[0].id).toBe('cay');
  });

  it('çok kelimeli sorguda tüm kelimeler eşleşmeli', () => {
    const r = searchFoods('merc corb', CATALOG);
    expect(r[0].id).toBe('mercimek-corbasi');
    expect(r.map((f) => f.id)).not.toContain('tarhana');
  });

  it('pilav araması iki pilavı da bulur', () => {
    const r = searchFoods('pilav', CATALOG).map((f) => f.id);
    expect(r).toEqual(expect.arrayContaining(['pirinc-pilavi', 'bulgur-pilavi']));
  });

  it('özel yemekler de aranır', () => {
    const custom: Food = {
      id: 'x',
      name: 'Annemin kısırı',
      category: 'salata_meze',
      per100: { kcal: 160, protein: 4, carb: 22, fat: 6 },
      measures: [{ label: 'kase', grams: 180 }],
      vegetarian: true,
      source: 'ozel',
    };
    expect(searchFoods('kisir', [...CATALOG, custom]).map((f) => f.id)).toContain('x');
  });

  it('boş sorgu sonuç döndürmez', () => {
    expect(searchFoods('   ', CATALOG)).toEqual([]);
  });
});

describe('arama sırası', () => {
  it.each([
    ['yumurta', 'yumurta-haslama'], ['yumur', 'yumurta-haslama'], ['peynir', 'beyaz-peynir'], ['ekmek', 'beyaz-ekmek'], ['köfte', 'izgara-kofte'], ['pilav', 'pirinc-pilavi'], ['tost', 'kasarli-tost'], ['elma', 'elma'], ['çorba', 'mercimek-corbasi'],
  ])('genel sözcükte en yaygın yemek başta: %s', (q, id) => expect(searchFoods(q, [...USDA_FOODS, ...CATALOG])[0].id).toBe(id));
});
