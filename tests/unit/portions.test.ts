import { describe, expect, it } from 'vitest';
import { CATALOG, CATALOG_BY_ID } from '../../src/data/catalog';
import { asGuess, dayNutrients, describePortion, gramsFor, itemNutrients, kcalRange, makeItem, resizeGuess, withMeasure } from '../../src/lib/portions';
import { parseDecimal } from '../../src/lib/format';

const food = (id: string) => CATALOG_BY_ID.get(id)!;

describe('porsiyon dönüşümleri', () => {
  it('ev ölçüsü × miktar = gram', () => {
    const item = makeItem(food('mercimek-corbasi'), 0, 1.5); // 1,5 kase × 250 g
    expect(item.grams).toBe(375);
    expect(itemNutrients(item).kcal).toBeCloseTo(70 * 3.75, 5);
  });

  it('gram seçeneği', () => {
    const item = makeItem(food('pirinc-pilavi'), 'gram', 120);
    expect(item.grams).toBe(120);
    expect(item.measureLabel).toBe('gram');
    expect(itemNutrients(item).kcal).toBeCloseTo(204, 5);
  });

  it('miktar ve ölçü değişince gram yeniden hesaplanır', () => {
    let item = makeItem(food('zeytinyagi'), 0, 1); // tatlı kaşığı 5 g
    expect(item.grams).toBe(5);
    item = withMeasure(item, item.measureLabel, item.measureGrams, 3);
    expect(item.grams).toBe(15);
    item = withMeasure(item, 'yemek kaşığı', 13, 2);
    expect(item.grams).toBe(26);
    expect(itemNutrients(item).fat).toBeCloseTo(26, 5);
  });

  it('gün toplamı tüm öğün kalemlerinin toplamıdır', () => {
    const a = { items: [makeItem(food('simit'), 0, 1), makeItem(food('cay'), 0, 2)] };
    const b = { items: [makeItem(food('kuru-fasulye'), 0, 1)] };
    const t = dayNutrients([a, b]);
    expect(t.kcal).toBeCloseTo(295 * 1.1 + 1 * 2 + 110 * 2.2, 5);
  });

  it('okunur porsiyon metni Türkçe ondalık kullanır', () => {
    expect(describePortion(makeItem(food('mercimek-corbasi'), 0, 1.5))).toBe('1,5 kase (375 g)');
    expect(describePortion(makeItem(food('pirinc-pilavi'), 'gram', 82.5))).toBe('82,5 g');
  });

  it('gramsFor kayan nokta hatası üretmez', () => {
    expect(gramsFor(13, 0.1 + 0.2)).toBe(3.9);
  });

  it('katalogdaki her yemeğin enerjisi makrolarla tutarlıdır', () => {
    // Alkolün gramı 7 kcal verir; 100 g'daki alkol USDA FNDDS'e göre
    const alcohol: Record<string, number> = { bira: 3.9, 'kirmizi-sarap': 10.6 };
    for (const f of CATALOG) {
      const { kcal, protein, carb, fat } = f.per100;
      const calc = protein * 4 + carb * 4 + fat * 9 + (alcohol[f.id] ?? 0) * 7;
      // Lif ve yuvarlama için tolerans
      expect(Math.abs(calc - kcal), f.name).toBeLessThanOrEqual(Math.max(12, kcal * 0.12));
      expect(f.measures.length, f.name).toBeGreaterThan(0);
    }
  });

  it('katalog kimlikleri benzersizdir', () => {
    expect(new Set(CATALOG.map((f) => f.id)).size).toBe(CATALOG.length);
  });
});

describe('ondalık giriş', () => {
  it.each([
    ['78,4', 78.4],
    ['78.4', 78.4],
    [' 1.240,5 ', 1240.5],
    ['80', 80],
    ['', NaN],
    ['abc', NaN],
    ['7,8,9', NaN],
  ])('%s → %s', (s, n) => {
    if (Number.isNaN(n)) expect(parseDecimal(s)).toBeNaN();
    else expect(parseDecimal(s)).toBe(n);
  });
});

describe('miktarı bilinmeyen kalem', () => {
  const beans = asGuess(makeItem(food('kuru-fasulye'), 0, 1)); // 220 g, 242 kcal

  it('olası aralığı gösterir; bilinen kalem aralığı genişletmez', () => {
    expect(kcalRange([beans])).toEqual([120, 330]);
    expect(kcalRange([makeItem(food('kuru-fasulye'), 0, 1)])).toBeNull();
    // 74 kcal'lik ayranın miktarı bellidir: iki uca da aynen eklenir (195 ve 400,7)
    expect(kcalRange([beans, makeItem(food('ayran'), 0, 1)])).toEqual([200, 400]);
  });

  it('az, orta, bol tipik porsiyona göre hesaplanır; üst üste basmak birikmez', () => {
    let item = resizeGuess(beans, 'large');
    expect(item.grams).toBe(330);
    item = resizeGuess(resizeGuess(item, 'small'), 'small');
    expect(item.grams).toBe(110);
    expect(resizeGuess(item, 'medium').grams).toBe(220);
    expect(kcalRange([resizeGuess(beans, 'medium')])).toEqual([180, 300]);
  });

  it('kullanıcı porsiyonu girince tahmin işareti kalkar', () => {
    expect(withMeasure(beans, 'gram', 1, 300)).not.toHaveProperty('guess');
  });
});
