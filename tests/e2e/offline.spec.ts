import { expect, test } from '@playwright/test';
import { addFood, heroNumber, openAddMeal, saveMeal, startWithoutProfile } from './helpers';

// Playwright'ın WebKit sürümünde service worker desteği sınırlı olduğu için bu testler
// Chromium'da çalışır. iPhone'da gerçek cihaz testi ayrıca gerekir (README).
test.skip(({ browserName }) => browserName !== 'chromium', 'Service worker testi yalnız Chromium’da');

const controlled = (page: import('@playwright/test').Page) => expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 40_000 }).toBe(true);

test('ilk ziyarette, sayfa yenilenmeden çevrimdışı çalışır', async ({ page, context }) => {
  await startWithoutProfile(page);
  await controlled(page);
  await context.setOffline(true);
  await expect(page.getByText('Çevrimdışısınız.')).toBeVisible();
  // Rapor ekranının dosyası daha önce hiç açılmadı
  await page.goto('./#/rapor');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Bu ekran açılamadı.')).toHaveCount(0);
  await page.goto('./#/');
  await openAddMeal(page);
  await addFood(page, 'menemen', 'Menemen');
  await saveMeal(page);
  await expect(heroNumber(page)).toContainText('230');
  await context.setOffline(false);
});

test('ilk yüklemeden sonra çevrimdışı yeniden açılır ve kayıt eklenir', async ({ page, context }) => {
  await startWithoutProfile(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Sayfa SW denetimine girsin
  await page.reload();
  await controlled(page);
  await page.waitForLoadState('networkidle');

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
  await expect(page.getByText('Çevrimdışısınız.')).toBeVisible();

  await openAddMeal(page);
  await addFood(page, 'menemen', 'Menemen');
  await saveMeal(page);
  await expect(heroNumber(page)).toContainText('230');

  // Başka bir ekrana doğrudan gidiş de çalışır
  await page.goto('./#/kilo');
  await expect(page.getByRole('heading', { name: 'Kilo', level: 1 })).toBeVisible();
  await context.setOffline(false);
});

test('dosyaların inmesi bildirim çıkarmaz, "Geri al" ekranda kalır', async ({ page, context }) => {
  // "Geri al" 10 sn durur; canlıda dosyaların inmesi 16-40 sn sürüyor (ölçüldü)
  test.skip(!!process.env.YEMILO_URL?.startsWith('https://'), 'sıra yerel derlemede sınanır');
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await context.route('**/sw.js', async (route) => {
    await held;
    await route.continue();
  });
  await startWithoutProfile(page);
  await openAddMeal(page);
  await addFood(page, 'menemen', 'Menemen');
  await saveMeal(page);
  await page.locator('a.list-row', { hasText: 'Menemen' }).click();
  await page.getByRole('button', { name: 'Öğünü sil' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Öğünü sil' }).click();
  const undo = page.getByRole('button', { name: 'Geri al' });
  await expect(undo).toBeVisible();
  release();
  await controlled(page);
  await page.waitForTimeout(500);
  await undo.click();
  await expect(page.locator('a.list-row', { hasText: 'Menemen' })).toBeVisible();
  await expect(page.locator('.toast')).toHaveCount(0);
});

test('ilk ziyarette gelen yeni sürüm "Güncelle" ile açılır', async ({ page, context }) => {
  test.skip(!!process.env.YEMILO_URL?.startsWith('https://'), 'yeni sürüm yalnız yerelde taklit edilir');
  let version = 1;
  await context.route('**/sw.js', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: `${await res.text()}\n// ${version}` });
  });
  await startWithoutProfile(page);
  await controlled(page);
  await page.evaluate(() => ((window as unknown as { old: boolean }).old = true));
  version = 2;
  await page.evaluate(async () => void (await (await navigator.serviceWorker.getRegistration())!.update()));
  await expect(page.getByText('Yeni sürüm hazır.')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Güncelle' }).click();
  // Yedek zamanlayıcıdan (3 sn) önce, yeni sürüm devralınca yenilenir
  await expect.poll(() => page.evaluate(() => 'old' in window).catch(() => true), { timeout: 2500 }).toBe(false);
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
  await expect(page.getByText('Yeni sürüm hazır.')).toHaveCount(0);
});
