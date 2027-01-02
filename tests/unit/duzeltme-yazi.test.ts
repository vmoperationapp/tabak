import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { translationKeys } from '../../scripts/list-ui-text.mjs';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { makeItem } from '../../src/lib/portions';
import { buildReport, weekPeriod } from '../../src/lib/report';
import type { Meal, MealType } from '../../src/lib/types';
import { EN } from '../../src/locales/en';

const meal = (date: string, type: MealType, id = 'elma'): Meal => ({ id: `${date}-${type}-${id}`, date, time: '12:00', type, items: [makeItem(CATALOG_BY_ID.get(id)!, 0, 1)], createdAt: 1, updatedAt: 1 });
const report = (meals: Meal[], today = '2026-12-02') => buildReport({ period: weekPeriod('2026-12-02'), today, meals, water: [], weights: [] });

describe('rapor: bitmemiş ve eksik gün', () => {
  it('yalnız bugün kayıtlıysa ortalama "bitmiş gün" sayılmaz', () => {
    expect(report([meal('2026-12-02', 'ogle')])).toMatchObject({ countedDays: 1, todayOnly: true });
    expect(report([meal('2026-12-01', 'ogle'), meal('2026-12-02', 'ogle')])).toMatchObject({ countedDays: 1, todayOnly: false });
    expect(report([])).toMatchObject({ countedDays: 0, todayOnly: false });
  });
  it('tek öğün yazılmış bitmiş günleri ayrıca sayar', () => {
    const r = report([meal('2026-11-30', 'kahvalti'), meal('2026-11-30', 'kahvalti', 'muz'), meal('2026-12-01', 'kahvalti'), meal('2026-12-01', 'aksam'), meal('2026-12-02', 'ogle')]);
    expect(r).toMatchObject({ countedDays: 2, singleMealDays: 1 });
    // Bugün henüz bitmedi: tek öğün olması eksik kayıt değildir
    expect(report([meal('2026-12-02', 'ogle')]).singleMealDays).toBe(0);
  });
});

describe('metinler yalın', () => {
  const daily = ['screens/Settings.tsx', 'screens/Reminders.tsx', 'screens/Report.tsx', 'screens/Recipes.tsx', 'screens/History.tsx', 'components/MicroTable.tsx', 'components/DayBars.tsx', 'components/MonthCalendar.tsx', 'lib/micros.ts'];
  const legal = ['screens/Info.tsx', 'screens/Privacy.tsx'];
  // Ölçüm raporu, gerekçe, iç işleyiş ve sürüm sözü müşteriye gösterilmez
  const banned = /katalog|IndexedDB|JSON|\bmodel|deneysel|bu yüzden|çünkü|olduğu için|sonraki sürüm/i;

  it('günlük ekranlarda uzun açıklama yoktur', () => {
    expect(daily.flatMap((f) => translationKeys(`src/${f}`).filter((k: string) => k.length > 110).map((k: string) => `${f}: ${k}`))).toEqual([]);
  });
  it('bilgi sayfalarında da madde kısadır', () => {
    expect(legal.flatMap((f) => translationKeys(`src/${f}`).filter((k: string) => k.length > 175).map((k: string) => `${f}: ${k}`))).toEqual([]);
  });
  it('geliştirici dili yoktur', () => {
    const files = [...daily, ...legal].filter((f) => existsSync(`src/${f}`));
    expect(files.flatMap((f) => translationKeys(`src/${f}`).filter((k: string) => banned.test(k)).map((k: string) => `${f}: ${k}`))).toEqual([]);
  });
  it('temadaki "Açık" İngilizcede "Light" olur', () => {
    const themes = /const THEMES[\s\S]*?\];/.exec(readFileSync('src/screens/Settings.tsx', 'utf8'))![0];
    const light = /id: 'light', label: t\('([^']+)'\)/.exec(themes)![1];
    expect(EN[light]).toBe('Light');
  });
});

describe('gizlilik sayfası ile mağaza sayfası aynı bilgiyi verir', () => {
  const html = readFileSync('public/privacypolicy.html', 'utf8');
  const [tr, en] = [html.slice(0, html.indexOf('lang="en"')), html.slice(html.indexOf('lang="en"'))];
  const app = translationKeys('src/screens/Privacy.tsx').join('\n');

  // Cihazdan çıkan her istek ve saklanan her tür üç yerde de yazılıdır
  it.each([
    ['barındırıcı', /Cloudflare/, /Cloudflare/, /Cloudflare/],
    ['IP adresi', /IP adresinizi görür/, /IP adresinizi görür/, /sees? your IP address/],
    ['açılmayan sayfa bildirimi', /hatayı Cloudflare’e bildirebilir/, /hatayı Cloudflare’e bildirebilir/, /report the error to Cloudflare/],
    ['eski adres', /GitHub/, /GitHub/, /GitHub/],
    ['taşıma', /eski adresten taşırsanız/i, /eski adresten taşırsanız/i, /from the old address/],
    ['barkod', /yalnız barkod numarası Open Food Facts’e gider/, /yalnız barkod numarası Open Food Facts’e gider/, /only the barcode number is sent to Open Food Facts/],
    ['internette inceleme', /eklediğiniz fotoğraf Cloudflare’e gider/, /eklediğiniz fotoğraf küçültülüp Cloudflare’e gider/, /photo you add to a meal is made smaller, sent to Cloudflare/],
    ['yapay zekâ dosyaları', /yapay zekâ/i, /yapay zekâ/i, /\bAI\b/],
    ['konuşma paketi', /konuşma paketi/i, /konuşma paketi/i, /speech pack/],
    ['hata kaydı', /hata kayıtları/i, /hata kayıtları/i, /error log/i],
    ['kamera ve mikrofon', /Kamera[\s\S]*mikrofon/, /Kamera[\s\S]*mikrofon/, /camera[\s\S]*microphone/i],
    ['bildirim izni', /Bildirim izni/, /Bildirim izni/, /Notification permission/],
    ['sağlık uygulaması', /sağlık uygulaması/i, /sağlık uygulaması/i, /health app/],
    ['silme', /kalıcı olarak siler/, /kalıcı olarak siler/, /permanently/],
  ])('%s', (_, inApp, inTr, inEn) => {
    expect(app).toMatch(inApp);
    expect(tr).toMatch(inTr);
    expect(en).toMatch(inEn);
  });
});
