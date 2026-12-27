import { expect, test } from '@playwright/test';

// Yalnız yayındaki siteye karşı: YEMILO_URL=https://ziftbase.com/yemilo/ npx playwright test live
const LIVE = process.env.YEMILO_URL ?? '';
test.skip(!LIVE.startsWith('https://'), 'yalnız canlı adreste');

test('barındırıcı sayfaya betik eklemez, uygulama yalnız kendi klasöründen dosya alır', async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) && /^https?:/.test(r.url())) outside.push(r.url());
  });
  for (const path of ['./', './privacypolicy', './boyle-bir-sayfa-yok']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  await page.goto('./#/ayarlar');
  await expect(page.getByRole('heading', { name: 'Ayarlar', level: 1 })).toBeVisible();
  // Service worker sayfanın kendi kopyasını verince de
  await page.waitForTimeout(3000);
  await page.reload();
  await page.waitForTimeout(1500);
  expect(outside).toEqual([]);
});

test('http ve www ile açılınca tek adrese gelinir', async ({ page, baseURL }) => {
  await page.goto(baseURL!.replace('https:', 'http:') + '#/kilo');
  await expect(page).toHaveURL(`${baseURL}#/kilo`);
  await page.goto(baseURL!.replace('https://', 'https://www.'));
  await expect(page).toHaveURL(new RegExp(`^${baseURL}`));
});
