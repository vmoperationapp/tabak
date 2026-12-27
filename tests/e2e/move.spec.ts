import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { fill, sampleData } from '../../scripts/ornek-veri.mjs';

// Kayıtların eski adresten (GitHub Pages) yenisine taşınması. İki gerçek adres de derlenen dosyalardan açılır; ağa çıkılmaz.
// Tarayıcı iki adresi ayrı sayar: kayıtlar canlıdaki gibi ayrıdır. Kayıtlar sentetiktir.
test.use({ serviceWorkers: 'block' });
const OLD = 'https://vmoperationapp.github.io/tabak/';
const NEW = 'https://ziftbase.com/yemilo/';
// Windows'taki WebKit derlemesi satır başına ~15 ms yazar; yüzlerce kayıt bu yüzden birkaç saniye sürer
const SLOW = { timeout: 25_000 };
/** Sınanan derleme: yayın klasörü sınanıyorsa o, yoksa Playwright'ın az önce derlediği */
const BUILD = process.env.YEMILO_URL ? 'dist-site/yemilo' : 'dist';
/** Canlı site sınanıyorsa iki adres de gerçekten ağdan açılır; yalnız uydurma site ve dışarı istekler yakalanır */
const LIVE = !!process.env.YEMILO_URL?.startsWith('https://');
const PHOTO = readFileSync('public/yemek/kuru-fasulye.webp').toString('base64');

async function serve(context: BrowserContext) {
  const outside: string[] = [];
  await context.route(/^https?:\/\/(?!localhost)/, (route) => {
    const url = new URL(route.request().url());
    const file = join(BUILD, decodeURIComponent(url.pathname).replace(/^\/(tabak|yemilo)\//, '/').replace(/\/$/, '/index.html'));
    if (url.host === 'baska.example') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' });
    if (!['vmoperationapp.github.io', 'ziftbase.com'].includes(url.host)) outside.push(url.href);
    else if (LIVE) return route.continue();
    else if (existsSync(file) && statSync(file).isFile()) return route.fulfill({ path: file });
    return route.fulfill({ status: 404, body: '' });
  });
  return outside;
}

/** Sekiz tablonun bütün satırları; fotoğraflar bayt bayt, alan sırası önemsiz */
const dump = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open('tabak');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    const names = ['profile', 'meals', 'photos', 'water', 'dayNotes', 'weights', 'foods', 'favorites', 'plans', 'shopping'];
    const tx = db.transaction(names);
    const all: Record<string, string[]> = {};
    for (const n of names) {
      const rows = await new Promise<unknown[]>((ok) => {
        const r = tx.objectStore(n).getAll();
        r.onsuccess = () => ok(r.result);
      });
      all[n] = rows.map((row) => JSON.stringify(row, (_, v) => (v instanceof ArrayBuffer ? [...new Uint8Array(v)].join() : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)));
    }
    db.close();
    return all;
  });

async function oldSite(page: Page) {
  await page.goto(OLD);
  await expect(page.getByText('Tabak artık Yemilo. Yeni adresi')).toBeVisible();
  const data = sampleData(true) as Record<string, unknown[]>;
  data.dayNotes = [{ date: '2026-10-13', bloating: 'hafif', text: 'Akşam yürüyüşü yaptım.', updatedAt: 1 }];
  data.shopping = [{ id: 's1', name: 'Mercimek', aisle: 'Kuru gıda', source: 'manual', done: true, createdAt: 1 }];
  data.settings.push({ key: 'reminders', value: { meals: { ogle: '12:45' }, water: ['10:00'] } }, { key: 'visionEnabled', value: true });
  await fill(page, data, PHOTO);
  await page.evaluate(() => localStorage.setItem('tabak-tema', 'dark'));
  await page.reload();
  await expect(page.getByText('Kayıtlarınızı yeni adresine taşıyın')).toBeVisible();
}

test('eski adresten tek dokunuşla taşınır; her kayıt aynen gelir, eskisi durur', async ({ page, context }) => {
  const outside = await serve(context);
  await oldSite(page);
  const before = await dump(page);
  expect(before.meals.length).toBeGreaterThan(80);
  expect(before.photos).toHaveLength(1);

  await page.getByRole('link', { name: 'Taşı', exact: true }).click();
  await expect(page.getByText(`${before.meals.length} öğün`, { exact: true })).toBeVisible();
  const opened = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Kayıtlarımı Yemilo’ya taşı' }).click();
  const next = await opened;
  await expect(next.getByText(`${before.meals.length} öğün`, { exact: true })).toBeVisible();
  expect(next.url()).toBe(`${NEW}#/tasi`);
  // Onaylanmadan hiçbir şey yazılmaz
  expect((await dump(next)).meals).toHaveLength(0);
  await expect(page.getByText('Açılan sayfada onaylayın')).toBeVisible();

  await next.getByRole('button', { name: 'Kayıtları Yemilo’ya ekle' }).click();
  await expect(next.getByText('kayıt eklendi ve tek tek doğrulandı')).toBeVisible(SLOW);
  await expect(next.getByText('Model yeni adrese bir kez daha indirilir')).toBeVisible();
  expect(await dump(next)).toEqual(before);
  expect(await next.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await next.getByRole('link', { name: 'Bugün ekranına git' }).click();
  await expect(next.getByRole('heading', { name: 'Bugün', level: 1, exact: true })).toBeVisible();
  await next.goto(`${NEW}#/ayarlar/hatirlatici`);
  await expect(next.locator('input[value="12:45"]')).toBeVisible();
  await next.close();

  await expect(page.getByText('Yemilo bütün kayıtları tek tek karşılaştırıp doğruladı')).toBeVisible(SLOW);
  expect(await dump(page)).toEqual(before);
  await page.goto(`${OLD}#/`);
  await expect(page.getByText('Kayıtlarınız Yemilo’ya taşındı')).toBeVisible();

  // Eski adreste sonradan eklenen kayıt haber verilir ve yeniden taşınınca yalnız o eklenir
  await page.getByRole('button', { name: /200 ml/ }).first().click();
  await expect(page.getByText('Taşıdıktan sonra burada 1 kayıt eklendi')).toBeVisible();
  await page.getByRole('link', { name: 'Taşı', exact: true }).click();
  const again = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Kayıtlarımı Yemilo’ya taşı' }).click();
  const second = await again;
  await expect(second.getByText('Buradaki kayıtlarınız silinmez')).toBeVisible();
  await second.getByRole('button', { name: 'Kayıtları Yemilo’ya ekle' }).click();
  await expect(second.getByText('1 kayıt eklendi ve tek tek doğrulandı')).toBeVisible(SLOW);
  expect((await dump(second)).water).toHaveLength(before.water.length + 1);
  expect(outside).toEqual([]);
});

test('sayfa açılmazsa dosyayla taşınır', async ({ page, context }, info) => {
  await serve(context);
  await page.addInitScript(() => (window.open = () => null));
  await oldSite(page);
  const before = await dump(page);
  await page.goto(`${OLD}#/tasi`);
  // iPhone'da ana ekrandaki uygulama ayrı kayıt tuttuğu için dosya yolu öndedir
  const first = page.locator('main h2').first();
  await expect(first).toHaveText(info.project.name.startsWith('webkit') ? 'Ana ekrana ekleyecekseniz: dosyayla' : 'Tek dokunuşla taşı');
  await page.getByRole('button', { name: 'Kayıtlarımı Yemilo’ya taşı' }).click();
  await expect(page.getByText('Tarayıcı yeni sayfayı açtırmadı')).toBeVisible();
  const wait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Dosyayı kaydet' }).click();
  const file = info.outputPath('yemilo.json');
  await (await wait).saveAs(file);

  await page.goto(NEW);
  await page.getByRole('link', { name: 'Tabak’taki kayıtlarımı getir' }).click();
  await page.getByLabel('Dosya seç').setInputFiles({ name: 'bozuk.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"tabak-yedek"') });
  await expect(page.getByRole('alert')).toContainText('Buradaki kayıtlarınız değişmedi');
  await page.getByLabel('Dosya seç').setInputFiles(file);
  await page.getByRole('button', { name: 'Kayıtları Yemilo’ya ekle' }).click();
  await expect(page.getByText('tek tek doğrulandı')).toBeVisible(SLOW);
  expect(await dump(page)).toEqual(before);
});

test('iPhone ana ekranından açılan eski uygulamada yalnız dosya yolu vardır', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('webkit'), 'yalnız iPhone');
  await serve(context);
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.goto(`${OLD}#/tasi`);
  await expect(page.getByRole('heading', { name: 'Dosyayla taşı' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dosyayı kaydet' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Kayıtlarımı Yemilo’ya taşı' })).toHaveCount(0);
  // Kayıt oraya taşınsa bir daha görünmezdi
  await page.goto(`${NEW}#/tasi`);
  await expect(page.getByText('kayıtlarınızı orada getirin')).toHaveCount(0);
});

test('onaylanmadan kapanan sayfa ve yabancı bir site hiçbir kaydı değiştirmez', async ({ page, context }) => {
  await serve(context);
  await oldSite(page);
  const before = await dump(page);
  await page.goto(`${OLD}#/tasi`);
  const opened = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Kayıtlarımı Yemilo’ya taşı' }).click();
  const next = await opened;
  await expect(next.getByRole('button', { name: 'Kayıtları Yemilo’ya ekle' })).toBeVisible();
  await next.close();
  await expect(page.getByText('taşıma bitmeden kapandı')).toBeVisible();
  expect(await dump(page)).toEqual(before);

  const json = JSON.stringify({ format: 'tabak-yedek', version: 4, exportedAt: 'x', contents: { personal: true, photos: false }, data: {} });
  const other = await context.newPage();
  await other.goto('https://baska.example/');
  const popup = context.waitForEvent('page');
  await other.evaluate((url) => void ((window as unknown as { w: Window }).w = window.open(url)!), `${NEW}#/tasi`);
  const target = await popup;
  await expect(target.getByText('Eski sayfadan kayıtlarınız bekleniyor')).toBeVisible();
  await other.evaluate((j) => (window as unknown as { w: Window }).w.postMessage({ tag: 'yemilo-tasima', type: 'veri', json: j, extra: {} }, '*'), json);
  await target.waitForTimeout(600);
  await expect(target.getByRole('button', { name: 'Kayıtları Yemilo’ya ekle' })).toHaveCount(0);
  await expect(target.getByText('Eski sayfadan kayıtlarınız bekleniyor')).toBeVisible();
});
