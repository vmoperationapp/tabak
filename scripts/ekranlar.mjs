/**
 * Bütün ekranların görüntüsünü sentetik verilerle çeker (tasarım karşılaştırması ve gözle denetim için).
 *   node scripts/ekranlar.mjs <adres> <çıktı klasörü> [--ekran ad,ad] [--tema light,dark] [--foto öğün.jpg] [--tabak tabak.jpg] [--genislik 412] [--dil tr]
 * Adres bir üretim derlemesi olmalı (`vite preview`). --foto kendi öğün fotoğrafı yerine geçer; --tabak verilirse cihazdaki gerçek
 * model yüklenip o fotoğraf incelenir. Saat sabittir: 14 Ekim 2026 Çarşamba 18:40.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, devices } from 'playwright';
import { fill, NOW, sampleData } from './ornek-veri.mjs';

const [, , url = 'http://localhost:4173/', out = 'eval/ekranlar'] = process.argv;
const opt = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const only = opt('ekran')?.split(',');
const themes = (opt('tema') ?? 'light,dark').split(',');
const width = Number(opt('genislik') ?? 412);
mkdirSync(out, { recursive: true });

const seed = sampleData(!!opt('foto'));
const browser = await chromium.launch();
const problems = [];
async function run(theme, part) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width, height: 860 }, deviceScaleFactor: 2, colorScheme: theme, locale: opt('dil') === 'en' ? 'en-GB' : 'tr-TR', timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(`${theme}: ${e.message}`));
  await page.clock.setFixedTime(NOW);
  const shot = async (name, full = true) => {
    if (only && !only.some((o) => name.startsWith(o))) return;
    await page.waitForTimeout(650);
    if (full) await page.evaluate(() => scrollTo(0, 0));
    // Fotoğraflar inmeden çekilmesin; tam sayfada ekran dışındakiler de istenir
    await page.evaluate((all) => { for (const i of document.images) if (all) i.loading = 'eager'; }, full);
    const missing = await page.evaluate(() => Promise.all([...document.images].filter((i) => i.loading !== 'lazy').map((i) => i.decode().then(() => 0, () => 1))).then((r) => r.reduce((a, b) => a + b, 0)));
    if (missing) problems.push(`${theme} ${name}: ${missing} fotoğraf inmedi`);
    // Telefon öykünmesinde innerWidth taşan içerikle büyür; ölçü istenen genişliktir
    const over = await page.evaluate((w) => document.documentElement.scrollWidth - w, width);
    if (over > 0) problems.push(`${theme} ${name}: ${over} px yana taşma`);
    // Tabağın dolma animasyonu bitmeden çekilirse yapraklar yarım görünür (sonsuz dönenler beklenmez)
    await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
    await page.screenshot({ path: `${out}/${name}-${theme}.png`, fullPage: full });
  };
  const step = async (name, f) => { if (only && !only.some((o) => name.startsWith(o) || o.startsWith(name))) return; try { await f(); } catch (e) { problems.push(`${theme} ${name}: ${String(e).split('\n')[0]}`); } };
  // Önce boş ekrana gidilir: aynı adrese dönünce arama kutusu eski yazıyı tutmasın
  const go = async (h) => { await page.goto(`${url}#/yok`); await page.goto(`${url}#/${h}`); await page.waitForTimeout(300); };

  await page.goto(url);
  await page.getByRole('link', { name: /Profil oluştur|Create/ }).waitFor();
  if (part === 'ana') await shot('01-karsilama', false);
  if (part === 'ana') await step('02-kurulum', async () => {
    await page.getByRole('link', { name: 'Profil oluştur' }).click();
    await shot('02-kurulum-1', false);
    await page.getByLabel('Yaş').fill('36');
    await page.getByLabel('Boy').fill('166');
    await page.getByLabel('Kilo', { exact: true }).fill('68');
    await page.getByRole('button', { name: 'Devam' }).click();
    await shot('02-kurulum-2', false);
    await page.getByRole('button', { name: 'Devam' }).click();
    await shot('02-kurulum-3', false);
  });
  await page.goto(url);
  await page.waitForTimeout(400);
  await fill(page, { settings: seed.settings });
  await page.reload();
  if (part === 'ana') await shot('03-bugun-bos', false);
  await fill(page, seed, opt('foto') && readFileSync(opt('foto')).toString('base64'));
  await page.reload();
  if (part === 'ana') await screens();
  async function screens() {
  await shot('04-bugun-ilk', false);
  await shot('05-bugun');
  for (const [name, h, full = true] of [
    ['06-ekle', 'ekle?ogun=aksam'], ['12-gecmis', 'gecmis', false], ['13-rapor-hafta', 'rapor?tur=hafta'], ['14-rapor-ay', 'rapor?tur=ay'], ['15-tarifler', 'tarif'],
    ['16-tarif', 'tarif/karniyarik'], ['17-tarif-yeni', 'tarif/yeni'], ['18-plan', 'plan'], ['20-kilo', 'kilo'], ['21-ayarlar', 'ayarlar'], ['22-profil', 'ayarlar/profil'],
    ['23-su', 'ayarlar/su'], ['24-tercihler', 'ayarlar/tercihler'], ['25-yedek', 'ayarlar/yedek'], ['26-hatirlatici', 'ayarlar/hatirlatici'], ['27-gorsel', 'ayarlar/gorsel'],
    ['28-gizlilik', 'ayarlar/gizlilik'], ['29-hakkinda', 'ayarlar/hakkinda'], ['30-yemekler', 'ayarlar/yemekler'], ['31-uyelik', 'uyelik'],
  ]) await step(name, async () => { await go(h); await shot(name, full); });
  await step('07-arama', async () => { await go('ekle?ogun=aksam'); await page.getByLabel('Yemek ara').fill('köfte'); await shot('07-arama', false); });
  await step('08-porsiyon', async () => { await go('ekle?ogun=aksam'); await page.getByLabel('Yemek ara').fill('mercimek'); await page.locator('#food-results').getByRole('button').first().click(); await shot('08-porsiyon', false); await page.keyboard.press('Escape'); });
  await step('09-barkod', async () => { await go('ekle?ogun=aksam'); await page.getByRole('button', { name: /^Barkod/ }).click(); await shot('09-barkod', false); await page.keyboard.press('Escape'); });
  await step('10-yaz', async () => { await go('ekle?ogun=aksam'); await page.getByRole('button', { name: /^Yaz/ }).click(); await page.getByLabel('Ne yediniz?').fill('2 yumurta, 1 dilim ekmek, beyaz peynir ve bir bardak çay'); await page.getByRole('button', { name: 'Yemekleri bul' }).click(); await shot('10-yaz', false); await page.keyboard.press('Escape'); });
  await step('19-alisveris', async () => { await go('plan'); await page.getByRole('button', { name: 'Listeyi hazırla' }).click(); await page.waitForTimeout(400); await go('alisveris'); await page.locator('input[type=checkbox]').nth(1).click(); await shot('19-alisveris'); });
  }
  if (part === 'foto') await step('11-foto', async () => {
    page.setDefaultTimeout(90000);
    await go('ayarlar/gorsel');
    await page.getByRole('button', { name: /^İndir \(/ }).click();
    await page.getByRole('button', { name: 'Kapat ve sil' }).waitFor();
    await go('');
    await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles(opt('tabak'));
    await page.locator('.guesses[data-ms]').waitFor();
    await shot('11-foto-1', false);
    await shot('11-foto-2');
    for (const b of (await page.locator('.guesses .guess, .guess-ask .chip:first-child').all()).slice(0, 3)) await b.click().catch(() => {});
    await shot('11-foto-3');
  });
  await ctx.close();
}
await Promise.all(themes.flatMap((t) => [run(t, 'ana'), ...(opt('tabak') ? [run(t, 'foto')] : [])]));
await browser.close();
console.log(problems.length ? problems.join('\n') : 'sorun yok');
