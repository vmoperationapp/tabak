import { expect, test } from '@playwright/test';
import { dump, NEW, OLD, oldSite, serve, SLOW } from './move-helpers';

// Kayıtların eski adresten (GitHub Pages) yenisine taşınması. İki gerçek adres de derlenen dosyalardan açılır; ağa çıkılmaz.
// Tarayıcı iki adresi ayrı sayar: kayıtlar canlıdaki gibi ayrıdır. Kayıtlar sentetiktir.
test.use({ serviceWorkers: 'block' });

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
  await expect(next.getByText(/^\d+ kayıt eklendi\.$/)).toBeVisible(SLOW);
  await expect(next.getByText('Yapay zekâyı Ayarlar’dan yeniden açın')).toBeVisible();
  expect(await dump(next)).toEqual(before);
  expect(await next.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await next.getByRole('link', { name: 'Bugün ekranına git' }).click();
  await expect(next.getByRole('heading', { name: 'Bugün', level: 1, exact: true })).toBeVisible();
  await next.goto(`${NEW}#/ayarlar/hatirlatici`);
  await expect(next.locator('input[value="12:45"]')).toBeVisible();
  await next.close();

  await expect(page.getByText('Taşındı. Buradaki kopya duruyor.')).toBeVisible(SLOW);
  expect(await dump(page)).toEqual(before);
  await page.goto(`${OLD}#/`);
  await expect(page.getByText('Kayıtlarınız taşındı')).toBeVisible();

  // Eski adreste sonradan eklenen kayıt haber verilir ve yeniden taşınınca yalnız o eklenir
  await page.getByRole('button', { name: /200 ml/ }).first().click();
  await expect(page.getByText('Taşıdıktan sonra burada 1 kayıt değişti')).toBeVisible();
  await page.getByRole('link', { name: 'Taşı', exact: true }).click();
  const again = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Kayıtlarımı Yemilo’ya taşı' }).click();
  const second = await again;
  await expect(second.getByText('Eski adresten gelen kayıtlar:')).toBeVisible();
  // Aynı kayıtlar için soru ya da uyarı çıkmaz
  await expect(second.getByText('Hangi profil kalsın?')).toHaveCount(0);
  await expect(second.getByText('iki yerde farklı')).toHaveCount(0);
  await second.getByRole('button', { name: 'Kayıtları Yemilo’ya ekle' }).click();
  await expect(second.getByText('1 kayıt eklendi.', { exact: true })).toBeVisible(SLOW);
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
  await expect(page.getByText('Yeni sayfa açılamadı')).toBeVisible();
  const wait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Dosyayı kaydet' }).click();
  const file = info.outputPath('yemilo.json');
  await (await wait).saveAs(file);

  await page.goto(NEW);
  await page.getByRole('link', { name: 'Tabak’taki kayıtlarımı getir' }).click();
  await page.getByLabel('Dosya seç').setInputFiles({ name: 'bozuk.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"tabak-yedek"') });
  await expect(page.getByRole('alert')).toContainText('Buradakiler değişmedi');
  await page.getByLabel('Dosya seç').setInputFiles(file);
  await page.getByRole('button', { name: 'Kayıtları Yemilo’ya ekle' }).click();
  await expect(page.getByText(/^\d+ kayıt eklendi\.$/)).toBeVisible(SLOW);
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
  await expect(page.getByLabel('Dosya seç')).toBeAttached();
  await expect(page.getByText('kayıtları orada getirin')).toHaveCount(0);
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
  await expect(page.getByText('Yeni sayfa kapandı, taşıma bitmedi')).toBeVisible();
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
