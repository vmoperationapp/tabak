import { expect, test } from '@playwright/test';
import { addFood, heroNumber, openAddMeal, saveMeal, startWithoutProfile } from './helpers';

// Playwright'ın WebKit sürümünde service worker desteği sınırlı olduğu için bu test
// Chromium'da çalışır. iPhone'da gerçek cihaz testi ayrıca gerekir (README).
test('ilk yüklemeden sonra çevrimdışı yeniden açılır ve kayıt eklenir', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service worker testi yalnız Chromium’da');
  await startWithoutProfile(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Sayfa SW denetimine girsin
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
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

test('çevrimdışı hazır bildirimi "Geri al" düğmesini ekrandan silmez', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service worker testi yalnız Chromium’da');
  // "Geri al" 10 sn durur; canlıda 194 dosyanın inmesi 16-40 sn sürüyor (ölçüldü), iki bildirim hiç karşılaşmaz
  test.skip(!!process.env.YEMILO_URL?.startsWith('https://'), 'bildirim sırası yerel derlemede sınanır');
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
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForTimeout(500);
  await undo.click();
  await expect(page.locator('a.list-row', { hasText: 'Menemen' })).toBeVisible();
  // Bekleyen bildirim sırası gelince görünür
  await expect(page.locator('.toast')).toContainText('çevrimdışı kullanıma hazır');
});
