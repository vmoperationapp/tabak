import { expect, test } from '@playwright/test';

// Yalnız yayındaki siteye karşı: YEMILO_URL=https://ziftbase.com/yemilo/ npx playwright test live
const LIVE = process.env.YEMILO_URL ?? '';
test.skip(!LIVE.startsWith('https://'), 'yalnız canlı adreste');

test('barındırıcı sayfaya betik eklemez, uygulama yalnız kendi klasöründen dosya alır', async ({ page, baseURL }) => {
  const outside: string[] = [];
  const blocked: string[] = [];
  page.on('console', (m) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(m.text())) blocked.push(m.text());
  });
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
  expect(blocked).toEqual([]);
});

test('güvenlik başlıkları canlıda da gelir', async ({ request }) => {
  const h = (await request.get('./')).headers();
  expect(h['content-security-policy']).toMatch(/script-src 'self' 'wasm-unsafe-eval' 'sha256-[^;]+; .*frame-ancestors 'none'/);
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['cache-control']).toContain('no-transform');
});

// Yapay zekâ hakkı harcanmaz: yabancı adresten gelen istek modele sorulmadan reddedilir
test('fotoğraf ucu çalışıyor ve yabancı adresi reddediyor', async ({ request }) => {
  const res = await request.post('./api/foto', { headers: { origin: 'https://baska.example' }, data: 'x' });
  expect([res.status(), await res.json()]).toEqual([403, { error: 'adres' }]);
});

test('http ve www ile açılınca tek adrese gelinir', async ({ page, baseURL }) => {
  await page.goto(baseURL!.replace('https:', 'http:') + '#/kilo');
  await expect(page).toHaveURL(`${baseURL}#/kilo`);
  await page.goto(baseURL!.replace('https://', 'https://www.'));
  await expect(page).toHaveURL(new RegExp(`^${baseURL}`));
});
