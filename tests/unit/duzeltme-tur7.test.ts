import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import { INGREDIENT_FOODS } from '../../src/data/ingredientFoods';
import { USDA_FOODS } from '../../src/data/usda';
import { localizeFood } from '../../src/lib/foodLang';
import { parseMealText } from '../../src/lib/textParse';
import type { Food } from '../../src/lib/types';

const tr = [...CATALOG, ...USDA_FOODS];
const pools = { tr, en: tr.map((f) => localizeFood(f, 'en')) };
type L = 'tr' | 'en';
/** `*` miktarın tahmin olduğunu, `??` sonrası "Anlaşılamayan" diye gösterileni belirtir */
const show = (text: string, l: L, list: Food[] = pools[l]) => {
  const r = parseMealText(text, list, l);
  return [r.items.map((x) => `${x.food.id} ${Math.round(x.item.grams)}${x.assumed ? '*' : ''}`).join(', '), ...r.unknown].join(' ?? ');
};
const check = (l: L, rows: [string, string][]) => it.each(rows)('%s', (text, expected) => expect(show(text, l)).toBe(expected));

describe('yağ oranı niteliktir, miktar değildir (N-16)', () => {
  describe('listede o oran varsa o yemek, bildirim yok', () => {
    check('tr', [
      ['yarım yağlı süt', 'sut 200*'], ['1 bardak yarım yağlı süt', 'sut 200'], ['yarım bardak yarım yağlı süt', 'sut 100'], ['yarım yağlı süt 1 bardak', 'sut 200'], ['süt yarım yağlı', 'sut 200*'], ['yarı yağlı süt', 'sut 200*'],
      ['2 bardak yarım yağlı süt ve yarım simit', 'sut 400, simit 55'], ['1,5 bardak yarım yağlı süt', 'sut 300'], ['tam yağlı yoğurt', 'yogurt 150*'], ['1 kase tam yağlı yoğurt', 'yogurt 150'],
      ['tam yağlı beyaz peynir', 'beyaz-peynir 30*'], ['yağsız süt', 'us-yagsiz-sut 244*'], ['1 bardak yağsız süt', 'us-yagsiz-sut 244'], ['light süt', 'us-yagsiz-sut 244*'],
    ]);
    check('en', [
      ['semi-skimmed milk', 'sut 200*'], ['semi skimmed milk', 'sut 200*'], ['half-fat milk', 'sut 200*'], ['1 glass of half fat milk', 'sut 200'], ['half a glass of half-fat milk', 'sut 100'], ['reduced fat milk', 'sut 200*'],
      ['full fat yogurt', 'yogurt 150*'], ['full-fat yogurt', 'yogurt 150*'], ['whole milk yogurt', 'us-yunan-yogurdu 150*'], ['skimmed milk', 'us-yagsiz-sut 244*'], ['skim milk', 'us-yagsiz-sut 244*'], ['fat-free milk', 'us-yagsiz-sut 244*'],
      ['nonfat milk', 'us-yagsiz-sut 244*'], ['non-fat milk', 'us-yagsiz-sut 244*'],
    ]);
  });
  describe('yoksa yemek eklenir, nitelik bildirilir', () => {
    check('tr', [
      ['tam yağlı süt', 'sut 200* ?? tam yağlı'], ['1 bardak tam yağlı süt', 'sut 200 ?? tam yağlı'], ['yağlı süt', 'sut 200* ?? yağlı'], ['az yağlı süt', 'sut 200* ?? az yağlı'], ['az yağlı yoğurt', 'yogurt 150* ?? az yağlı'],
      ['1 kase az yağlı yoğurt', 'yogurt 150 ?? az yağlı'], ['yarım yağlı yoğurt', 'yogurt 150* ?? yarım yağlı'], ['yarım yağlı beyaz peynir', 'beyaz-peynir 30* ?? yarım yağlı'], ['yarım yağlı kaşar', 'kasar 20* ?? yarım yağlı'],
      ['yağsız yoğurt', 'yogurt 150* ?? yağsız'], ['yoğurt az yağlı', 'yogurt 150* ?? az yağlı'], ['yüzde 2 yağlı süt', 'sut 200* ?? %2 yağlı'], ['%2 yağlı süt', 'sut 200* ?? %2 yağlı'], ['%1,5 yağlı süt', 'sut 200* ?? %1,5 yağlı'], ['tam yağlı', ' ?? tam yağlı'],
    ]);
    check('en', [
      ['full-fat milk', 'sut 200* ?? full-fat'], ['whole milk', 'sut 200* ?? whole'], ['full cream milk', 'sut 200* ?? full cream'], ['low-fat milk', 'sut 200* ?? low-fat'], ['low fat yogurt', 'yogurt 150* ?? low fat'],
      ['1 cup low-fat yogurt', 'yogurt 150* ?? low-fat'], ['half fat yogurt', 'yogurt 150* ?? half fat'], ['2 percent milk', 'sut 200* ?? 2%'], ['reduced fat cheese', 'beyaz-peynir 30* ?? reduced fat'],
    ]);
  });
  describe('yağ oranı olmayan yarım, az ve tam miktar kalır', () => {
    check('tr', [
      ['yarım bardak süt', 'sut 100'], ['yarım elma', 'elma 90'], ['yarım yağlı ekmek', 'beyaz-ekmek 100* ?? yağlı'], ['az yoğurt', 'yogurt 75*'], ['az yağlı pilav', 'pirinc-pilavi 150* ?? az yağlı'], ['yağlı ekmek', 'beyaz-ekmek 30* ?? yağlı'],
      ['zeytinyağlı sarma', 'sarma 120*'],
    ]);
  });

  it('yenmediği söylenen sütün yağ oranı bildirilmez', () => {
    for (const s of ['hiç tam yağlı süt içmedim', 'tam yağlı süt içmedim', 'ayran ve tam yağlı süt içmedim']) expect(show(s, 'tr')).toBe('');
    expect(show('1 elma yedim tam yağlı süt içmedim', 'tr')).toBe('elma 180');
    expect(show('toast with no low-fat cheese', 'en')).not.toMatch(/fat|cheese|peynir/);
  });

  it('kişinin kendi yemeği adındaki yağ oranıyla bulunur', () => {
    const own = (id: string, name: string): Food => ({ id, name, category: 'kahvalti', source: 'ozel', vegetarian: true, per100: { kcal: 60, protein: 4, carb: 5, fat: 2 }, measures: [{ label: 'porsiyon', grams: 100 }] });
    const list = [own('yarim', 'Yarım yağlı yoğurt'), own('yuzde', 'Kefir %2 yağlı'), ...tr];
    expect(show('1 porsiyon yarım yağlı yoğurt', 'tr', list)).toBe('yarim 100');
    expect(show('%2 yağlı kefir', 'tr', list)).toBe('yuzde 100*');
    expect(show('tam yağlı yoğurt', 'tr', list)).toBe('yogurt 150*');
  });

  it('tarif malzemesi: yarım yağlı süt yarıya inmez', () => {
    expect(show('1 su bardağı yarım yağlı süt', 'tr', [...INGREDIENT_FOODS, ...tr])).toMatch(/^sut 200$/);
  });
});
