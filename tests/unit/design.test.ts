import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import CREDITS from '../../src/data/foodPhotoCredits.json';
import { USDA_BY_ID } from '../../src/data/usda';
import { nextMealType } from '../../src/hooks/useNextMeal';
import { photoWindow } from '../../src/lib/photoWindow';
import { asGuess, describePortion, itemNutrients, makeItem, nudge, replaceFood } from '../../src/lib/portions';
import { openChoices, type Part } from '../../src/lib/visionParts';

const food = (id: string) => CATALOG_BY_ID.get(id)!;

describe('eksi ve artı ile miktar', () => {
  it('adetle sayılan yemek yarımşar değişir ve yarımın altına inmez', () => {
    const simit = makeItem(food('simit'), 0, 1);
    expect(nudge(simit, 1).quantity).toBe(1.5);
    expect(nudge(nudge(simit, -1), -1).quantity).toBe(0.5);
  });

  it('porsiyonla sayılan yemek gramla değişir, artı ile eksi birbirini geri alır', () => {
    const pilav = makeItem(food('pirinc-pilavi'), 'gram', 150);
    const more = nudge(pilav, 1);
    expect(more.grams).toBe(175);
    expect(nudge(more, -1).grams).toBe(150);
    expect(nudge(makeItem(food('pirinc-pilavi'), 'gram', 5), -1).grams).toBe(5);
  });

  it('kullanıcı ayarlayınca miktar tahmin olmaktan çıkar', () => {
    const guess = asGuess(makeItem(food('pirinc-pilavi'), 'gram', 150));
    expect(guess.guess).toBe('typical');
    expect(nudge(guess, 1).guess).toBeUndefined();
  });
});

describe('yemeği değiştirme', () => {
  it('kullanıcının girdiği gram korunur, besin değeri yeni yemeğinkidir', () => {
    const old = makeItem(food('pirinc-pilavi'), 'gram', 200);
    const now = replaceFood(old, food('bulgur-pilavi'), { measure: 0, quantity: 1 });
    expect(now).toMatchObject({ uid: old.uid, foodId: 'bulgur-pilavi', grams: 200 });
    expect(now.guess).toBeUndefined();
    expect(itemNutrients(now).kcal).toBeCloseTo(food('bulgur-pilavi').per100.kcal * 2, 5);
  });

  it('miktar tahminse yeni yemeğin tipik porsiyonu tahmin olarak yazılır', () => {
    const old = asGuess(makeItem(food('pirinc-pilavi'), 'gram', 200));
    const now = replaceFood(old, food('simit'), { measure: 0, quantity: 1 });
    expect(now).toMatchObject({ uid: old.uid, foodId: 'simit', guess: 'typical', quantity: 1 });
  });
});

it('ölçü adında parantez varsa ikinci parantez açılmaz', () => {
  const item = { ...makeItem(food('izgara-kofte'), 'gram', 1), measureLabel: 'porsiyon (6 adet)', measureGrams: 180, quantity: 1, grams: 180 };
  expect(describePortion(item)).toBe('1 porsiyon (6 adet, 180 g)');
});

describe('tabakta sorulan yiyecekler', () => {
  const part = (id: string, choices?: string[], twins?: string[]) => ({ id, choices, twins }) as unknown as Part;
  it('başka yerde adıyla bulunan yemek yeniden sorulmaz', () => {
    const ask = part('domates', ['domates', 'izgara-kofte', 'domates', 'biber']);
    expect(openChoices(ask, [part('izgara-kofte'), ask])).toEqual(['domates', 'biber']);
    expect(openChoices(ask, [part('kofte', undefined, ['izgara-kofte']), ask])).toEqual(['domates', 'biber']);
  });
  it('hepsi bulunduysa seçenekler olduğu gibi kalır', () => {
    const ask = part('domates', ['domates']);
    expect(openChoices(ask, [part('domates'), ask])).toEqual(['domates']);
  });
});

describe('fotoğraf penceresi', () => {
  it('yatay ve kare fotoğraf kırpılmaz', () => {
    expect(photoWindow(1024, 768, [], false)).toEqual({ height: 0.75, offset: 0 });
  });
  it('uzun fotoğrafta bulunan yiyecekler pencerede kalır', () => {
    const { height, offset } = photoWindow(900, 1600, [{ y: 0.7 }, { y: 0.9 }], false);
    expect(height).toBe(1.1);
    for (const y of [0.7, 0.9]) {
      const at = (y * 1600) / 900 - offset;
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThan(height);
    }
  });
  it('yiyecekler sığmıyorsa ya da kullanıcı dokunacaksa fotoğrafın tamamı görünür', () => {
    expect(photoWindow(900, 1600, [{ y: 0.05 }, { y: 0.95 }], false).height).toBeCloseTo(16 / 9, 5);
    expect(photoWindow(900, 1600, [{ y: 0.5 }], true).height).toBeCloseTo(16 / 9, 5);
  });
});

describe('sıradaki öğün', () => {
  afterEach(() => vi.useRealTimers());
  const at = (h: number) => vi.useFakeTimers().setSystemTime(new Date(2026, 9, 14, h, 0));
  it('saate göre seçilir; o öğün yazıldıysa ara öğün olur', () => {
    at(13);
    expect(nextMealType([], true)).toBe('ogle');
    expect(nextMealType([{ type: 'ogle' }], true)).toBe('ara');
    expect(nextMealType([{ type: 'kahvalti' }], true)).toBe('ogle');
  });
  it('geçmiş günde saate bakılmaz', () => {
    at(13);
    expect(nextMealType([], false)).toBe('ara');
  });
});

describe('örnek yemek fotoğrafları', () => {
  const small = readdirSync('public/yemek').filter((f) => f.endsWith('.webp'));
  const large = readdirSync('public/yemek/b');
  const credits = CREDITS as unknown as Record<string, string[]>;
  it('her fotoğrafın yemeği, başlığı, lisansı ve yazarı vardır', () => {
    expect(small.length).toBeGreaterThan(100);
    expect(small.map((f) => f.slice(0, -5)).filter((id) => !CATALOG_BY_ID.has(id) && !USDA_BY_ID.has(id))).toEqual([]);
    expect(small.map((f) => f.slice(0, -5)).sort()).toEqual(Object.keys(credits).sort());
    expect(large.filter((f) => !existsSync(`public/yemek/${f}`))).toEqual([]);
    expect(Object.entries(credits).filter(([, c]) => c.length !== 3 || c.some((x) => !x.trim())).map(([id]) => id)).toEqual([]);
    expect([...new Set(Object.values(credits).map((c) => c[1]))].filter((l) => !/^(CC0|CC BY(-SA)? [1-4]\.\d|Public domain)/i.test(l))).toEqual([]);
  });
  it('hepsi lisans dosyasında adıyla geçer', () => {
    const text = readFileSync('public/lisanslar.txt', 'utf8');
    expect(Object.values(credits).filter(([title]) => !text.includes(title)).length).toBe(0);
  });
});
