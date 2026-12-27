import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { translationKeys, uiText } from '../../scripts/list-ui-text.mjs';
import { CATALOG } from '../../src/data/catalog';
import { USDA_FOODS } from '../../src/data/usda';
import { localizeFood } from '../../src/lib/foodLang';
import { parseDecimal } from '../../src/lib/format';
import { format } from '../../src/lib/i18n';
import { EN } from '../../src/locales/en';
import { FOOD_NOTES_EN, MEASURES_EN } from '../../src/locales/foods-en';

const list = (dir: string, re: RegExp) => readdirSync(dir).filter((f) => re.test(f)).map((f) => `${dir}/${f}`);
const ui = ['src', 'src/screens', 'src/components', 'src/hooks'].flatMap((d) => list(d, /\.tsx$/));
const all = [...ui, ...list('src/lib', /\.ts$/), ...list('src/hooks', /\.ts$/), 'src/data/catalog.ts', 'src/data/ingredientFoods.ts'];
const TURKISH = /[çğıöşüÇĞİÖŞÜ]/;

describe('çeviriler', () => {
  const used = new Set(all.flatMap(translationKeys));

  it('koddaki her metnin İngilizcesi vardır, kullanılmayan çeviri yoktur', () => {
    expect([...used].filter((k) => !(k in EN))).toEqual([]);
    expect(Object.keys(EN).filter((k) => !used.has(k))).toEqual([]);
  });

  it('yer tutucular iki dilde aynıdır', () => {
    const ph = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();
    expect(Object.entries(EN).filter(([k, v]) => ph(k) !== ph(v))).toEqual([]);
  });

  it('arayüzde t() dışında kalmış metin yoktur', () => {
    // Marka adları ve dillerin kendi adları çevrilmez
    const allowed = new Set(['Yemilo', 'ziftbase.com', 'ziftbase.com/yemilo', 'Open Food Facts', 'iPhone (Safari):', 'Android (Chrome):', 'iPhone:', 'Android:', 'Türkçe', 'Türkçe kullan']);
    const files = [...ui, 'src/lib/nutrition.ts', 'src/lib/suggestions.ts', 'src/lib/backup.ts', 'src/lib/photos.ts'];
    expect(files.flatMap((f) => uiText(f).filter((x) => !allowed.has(x.text)).map((x) => `${f}:${x.line} ${x.text}`))).toEqual([]);
  });

  it('yer tutucuları doldurur', () => expect(format('{1} / {0}', ['a', 2])).toBe('2 / a'));
});

describe('İngilizce yemekler', () => {
  it('her yemeğin adı, ölçüsü ve notu çevrilidir; Türkçe adıyla da aranır', () => {
    for (const f of [...CATALOG, ...USDA_FOODS]) {
      const en = localizeFood(f, 'en');
      expect(f.nameEn, f.id).toBeTruthy();
      expect(en.aliases, f.id).toContain(f.name);
      for (const m of f.measures) expect(m.labelEn ?? MEASURES_EN[m.label], `${f.id}: ${m.label}`).toBeTruthy();
      if (f.note) expect(FOOD_NOTES_EN[f.id], f.id).toBeTruthy();
      expect(en.measures.some((m) => TURKISH.test(m.label)), f.id).toBe(false);
    }
  });
});

describe('İngilizce sayı girişi', () => {
  it.each([['72.4', 72.4], ['72,4', 72.4], ['1,240', 1240], ['1,240.5', 1240.5], ['12,34,5', NaN]])('%s', (s, n) => {
    expect(parseDecimal(s, 'en')).toEqual(n);
  });
  it('Türkçede 1,240 ondalık kalır', () => expect(parseDecimal('1,240', 'tr')).toBe(1.24));
});
