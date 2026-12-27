import { expect, test } from '@playwright/test';
import { addFood, openAddMeal, openWhen, saveMeal, startWithoutProfile } from './helpers';

test('takvim: kayıtlı gün enerjisiyle görünür, güne gidilir, gelecek gün açılmaz', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00+03:00'));
  await startWithoutProfile(page);
  await openAddMeal(page);
  await openWhen(page);
  await page.getByLabel('Tarih').fill('2026-11-28');
  await addFood(page, 'ayran', 'Ayran');
  await saveMeal(page);

  await page.goto('./#/gecmis');
  const cal = page.locator('.calendar');
  await expect(cal.getByRole('heading')).toHaveText('Aralık 2026');
  await expect(cal.getByRole('button', { name: 'Sonraki ay' })).toBeDisabled();
  await expect(cal.getByRole('link', { name: /^10 Aralık/ })).toHaveAttribute('aria-current', 'date');
  await expect(cal.getByRole('link', { name: /^11 Aralık/ })).toHaveCount(0);

  await cal.getByRole('button', { name: 'Önceki ay' }).click();
  await expect(cal.getByRole('heading')).toHaveText('Kasım 2026');
  await cal.getByRole('link', { name: '28 Kasım Cumartesi, 74 kcal' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('28 Kasım Cumartesi');
});

test('tema: cihaz ayarını izler, seçim yenilemede korunur', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await startWithoutProfile(page);
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  expect(await theme()).toBe('light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(theme).toBe('dark');

  await page.goto('./#/ayarlar');
  await page.getByText('Açık tema', { exact: true }).click();
  expect(await theme()).toBe('light');
  await page.reload();
  expect(await theme()).toBe('light');
  await expect(page.getByRole('radio', { name: 'Açık tema' })).toBeChecked();
  await page.getByText('Cihaz ayarı', { exact: true }).click();
  expect(await theme()).toBe('dark');
});
