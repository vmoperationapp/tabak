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
