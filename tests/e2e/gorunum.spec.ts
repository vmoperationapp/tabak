import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { fill, NOW, sampleData } from '../../scripts/ornek-veri.mjs';

// Her ekran iki temada: yana taşma yok, bütün fotoğraflar yüklü, erişilebilirlik kuralları (kontrast, ad, dokunma alanı) tam.
// Aynı ekranların görüntüsü saklı örnekle karşılaştırılır. Kayıtlar sentetiktir.
test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 780 }, deviceScaleFactor: 1 });

/** Ekran dışındaki (yana kaydırılan sıradaki) fotoğraflar da denetlensin: hepsi beklemeden iner. Sonradan değiştirmek WebKit'te bazen işe yaramıyor. */
const EAGER = () => {
  const set = Element.prototype.setAttribute;
  HTMLImageElement.prototype.setAttribute = function (k, v) {
    set.call(this, k, k === 'loading' ? 'eager' : v);
  };
};
const AXE = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const ROUTES: [name: string, hash: string][] = [
  ['bugun', ''], ['ekle', 'ekle?ogun=aksam'], ['gecmis', 'gecmis'], ['rapor', 'rapor?tur=hafta'], ['rapor-ay', 'rapor?tur=ay'], ['plan', 'plan'], ['alisveris', 'alisveris'],
  ['tarifler', 'tarif'], ['tarif', 'tarif/karniyarik'], ['tarif-yeni', 'tarif/yeni'], ['kilo', 'kilo'], ['ayarlar', 'ayarlar'], ['profil', 'ayarlar/profil'], ['su', 'ayarlar/su'],
  ['tercihler', 'ayarlar/tercihler'], ['yemekler', 'ayarlar/yemekler'], ['yedek', 'ayarlar/yedek'], ['hatirlatici', 'ayarlar/hatirlatici'], ['gorsel', 'ayarlar/gorsel'],
  ['gizlilik', 'ayarlar/gizlilik'], ['hakkinda', 'ayarlar/hakkinda'], ['bilgi', 'ayarlar/bilgi'], ['yapay-zeka', 'ayarlar/yapay-zeka'], ['kaynaklar', 'ayarlar/kaynaklar'], ['tasi', 'tasi'],
];
/** Görüntüsü saklananlar: her düzen türünden biri */
const KEPT = new Set(['karsilama', 'bugun', 'ekle', 'foto', 'gecmis', 'rapor', 'plan', 'tarifler', 'tarif', 'kilo', 'ayarlar', 'profil']);

async function check(page: Page, name: string, theme: string, compare: boolean) {
  await page.evaluate(() => scrollTo(0, 0));
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  // Liste veritabanından sonra çizilebilir: fotoğrafların hepsi inene kadar beklenir, inmeyen olursa aşağıda adıyla yazılır
  await page
    .waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), undefined, { timeout: process.env.YEMILO_URL ? 25_000 : 7000 })
    .catch(() => {});
  const found = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (c: Document, o: object) => Promise<{ violations: { id: string; nodes: { target: string[]; failureSummary: string }[] }[] }> } }).axe;
    const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] });
    return {
      wide: document.documentElement.scrollWidth > 360,
      photos: [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src),
      rules: r.violations.flatMap((v) => v.nodes.slice(0, 4).map((n) => `${v.id}: ${n.target.join(' ')} ${n.failureSummary.split('\n')[1]?.trim()}`)),
    };
  });
  expect.soft(found, `${name} (${theme})`).toEqual({ wide: false, photos: [], rules: [] });
  if (compare && KEPT.has(name)) await expect.soft(page).toHaveScreenshot(`${name}-${theme}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.004 });
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme === 'light' ? 'açık tema' : 'koyu tema', () => {
    test.use({ colorScheme: theme, reducedMotion: 'reduce' } as object);
    const open = async (page: Page) => {
      await page.clock.setFixedTime(NOW);
      await page.addInitScript(AXE);
      await page.addInitScript(EAGER);
      await page.goto('./');
      await expect(page.getByRole('link', { name: 'Profil oluştur' })).toBeVisible();
    };
    const same = () => test.info().project.name === 'chromium-mobil' && process.platform === 'win32' && !process.env.CI;

    // Üç parça yan yana çalışsın diye ekranlar bölünür
    for (const part of [0, 1, 2]) test(`kayıtlı ekranlar ${part + 1}/3`, async ({ page }) => {
      await open(page);
      if (part === 0) await check(page, 'karsilama', theme, same());
      await fill(page, sampleData());
      await page.reload();
      for (const [name, hash] of ROUTES.filter((_, i) => i % 3 === part)) {
        await page.goto(`./#/${hash}`);
        await expect(page.locator('main h1')).toBeVisible();
        await page.waitForTimeout(250);
        await check(page, name, theme, same());
      }
    });

    test('fotoğraf analizi, arama ve açılan sayfalar', async ({ page }) => {
      const outline = 'M250 300L480 280L520 520L300 560Z';
      const body = `onmessage = (e) => {
        if (e.data.type === 'init') caches.open('tabak-gorsel-siglip2').then((c) => Promise.all(['model.json', 'tabak-ayir-2.onnx'].map((f) => c.put('/sahte/' + f, new Response('{}'))))).then(() => postMessage({ type: 'ready', ms: 1 }));
        if (e.data.type === 'classify') postMessage({ type: 'result', id: e.data.id, ms: 900, guesses: [{ id: 'kuru-fasulye', score: 0.09 }, { id: 'nohut', score: 0.07 }],
          parts: [{ id: 'kuru-fasulye', x: 0.38, y: 0.42, outline: '${outline}' }, { id: 'cacik', choices: ['cacik', 'yogurt', 'ayran'], x: 0.75, y: 0.2 }] });
      };`;
      await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body }));
      await open(page);
      await fill(page, sampleData());
      await page.reload();
      await page.goto('./#/ayarlar/gorsel');
      await page.getByRole('button', { name: /^İndir \(/ }).click();
      await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
      await page.goto('./#/');
      await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles('public/yemek/b/kuru-fasulye.webp');
      await page.getByRole('group', { name: 'Tabakta ayrı ayrı görünenler' }).getByRole('button', { name: 'Kuru fasulye' }).click();
      await expect(page.locator('.savebar')).toBeVisible();
      await page.waitForTimeout(300);
      await check(page, 'foto', theme, same());

      await page.getByRole('button', { name: /: düzenle$/ }).click();
      await page.getByRole('button', { name: 'Yemeği değiştir' }).click();
      await expect(page.getByRole('dialog', { name: 'Bu hangi yemek?' })).toBeVisible();
      await page.waitForTimeout(350);
      await check(page, 'degistir', theme, false);
      await page.keyboard.press('Escape');

      await page.getByLabel('Yemek ara').fill('mercimek');
      await expect(page.locator('#food-results').getByRole('button').first()).toBeVisible();
      await check(page, 'arama', theme, false);
      await page.locator('#food-results').getByRole('button').first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.waitForTimeout(350);
      await check(page, 'porsiyon', theme, false);
    });
  });
}
