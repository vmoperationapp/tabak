import { chromium, devices, expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { addFood, heroNumber, idbCount, openAddMeal, saveMeal, startWithoutProfile } from './helpers';

// Sahte Open Food Facts yanıtı sayfanın isteğine verilir; ilk ziyarette devralan service worker'dan geçen istek yakalanmaz
test.use({ serviceWorkers: 'block' });

// Open Food Facts yanıtları burada taklit edilir (sentetik ürün); testler ağa bağlı değildir.
const BARCODE = '3017620422003';
const FULL = {
  product: {
    product_name: 'Örnek kakaolu krema',
    brands: 'Örnek Marka',
    serving_quantity: 15,
    nutriments: { 'energy-kcal_100g': 540, proteins_100g: 6, carbohydrates_100g: 58, fat_100g: 31 },
    allergens_tags: ['en:milk'],
  },
};

async function mockOff(page: Page, body: unknown, status = 200) {
  let calls = 0;
  await page.context().route('https://world.openfoodfacts.org/**', (route) => {
    calls++;
    return route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
  return () => calls;
}

async function enterBarcode(page: Page, code: string) {
  await page.getByRole('button', { name: 'Barkod', exact: true }).click();
  await page.getByLabel('Barkod numarası').fill(code);
  await page.getByRole('button', { name: 'Ürünü bul' }).click();
}

test('barkod: ürün bulunur, kaydedilir ve ikinci seferde ağ olmadan gelir', async ({ page }) => {
  const calls = await mockOff(page, FULL);
  await startWithoutProfile(page);
  await openAddMeal(page);

  await enterBarcode(page, '3017620422004'); // yanlış kontrol basamağı
  await expect(page.getByText('Barkod numarasını kontrol edin')).toBeVisible();
  expect(calls()).toBe(0);

  await page.getByLabel('Barkod numarası').fill(BARCODE);
  await page.getByRole('button', { name: 'Ürünü bul' }).click();
  const portion = page.getByRole('dialog', { name: 'Örnek kakaolu krema' });
  await expect(portion).toContainText('Open Food Facts');
  await expect(portion.locator('.nutri-facts')).toContainText('81'); // 15 g × 540/100
  await portion.getByRole('button', { name: 'Öğüne ekle' }).click();

  await enterBarcode(page, BARCODE);
  await expect(page.getByRole('dialog', { name: 'Örnek kakaolu krema' })).toBeVisible();
  expect(calls()).toBe(1); // cihazdaki kayıttan geldi
  await page.getByRole('dialog').getByRole('button', { name: 'Kapat' }).click();
  await saveMeal(page);
  await expect(heroNumber(page)).toContainText('81');
  expect(await idbCount(page, 'foods')).toBe(1);
});

test('barkod: eksik enerji 0 sayılmaz, kullanıcıdan istenir', async ({ page }) => {
  await mockOff(page, { product: { product_name: 'Örnek bisküvi', nutriments: { fat_100g: 10 } } });
  await startWithoutProfile(page);
  await openAddMeal(page);
  await enterBarcode(page, BARCODE);
  const d = page.getByRole('dialog');
  await expect(d).toContainText('Eksik değerleri paketin 100 g sütunundan yazın.');
  await d.getByRole('button', { name: 'Ürünü kaydet' }).click();
  await expect(d.getByText('Paketteki değeri girin.').first()).toBeVisible();
  expect(await idbCount(page, 'foods')).toBe(0);
  await d.getByLabel('Enerji (100 g)').fill('450');
  await d.getByLabel('Protein (100 g)').fill('7,5');
  await d.getByLabel('Karbonhidrat (100 g)').fill('70');
  await d.getByRole('button', { name: 'Ürünü kaydet' }).click();
  await expect(page.getByRole('dialog', { name: 'Örnek bisküvi' }).locator('.nutri-facts')).toContainText('450');
});

test('barkod: bulunamayan ürün ve servis hatası elle girişe yönlendirir', async ({ page }) => {
  await mockOff(page, {}, 404);
  await startWithoutProfile(page);
  await openAddMeal(page);
  await enterBarcode(page, BARCODE);
  await expect(page.getByRole('alert')).toContainText('Ürün bulunamadı');
  await page.getByRole('alert').getByRole('button', { name: 'Özel yemek ekle' }).click();
  await expect(page.getByRole('dialog', { name: 'Özel yemek ekle' })).toBeVisible();
});

test('barkod: arama sürerken kapatılan sayfa sonradan açılan yemeği değiştirmez', async ({ page }) => {
  let answered = false;
  await page.context().route('https://world.openfoodfacts.org/**', async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(FULL) }).catch(() => {});
    answered = true;
  });
  await startWithoutProfile(page);
  await openAddMeal(page);
  await enterBarcode(page, BARCODE);
  await expect(page.getByText('Ürün aranıyor…')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Kapat' }).click();
  await page.getByLabel('Yemek ara').fill('ayran');
  await page.locator('#food-results').getByRole('button', { name: 'Ayran' }).first().click();
  await expect.poll(() => answered, { timeout: 5000 }).toBe(true);
  await page.waitForTimeout(300);
  await expect(page.getByRole('dialog', { name: 'Ayran' })).toBeVisible();
  expect(await idbCount(page, 'foods')).toBe(0); // vazgeçilen ürün kaydedilmez
});

test('USDA yemeği ve favoriler', async ({ page }) => {
  await startWithoutProfile(page);
  await openAddMeal(page);
  await page.getByLabel('Yemek ara').fill('cheeseburger');
  await page.locator('#food-results').getByRole('button', { name: /Çizburger/ }).click();
  const d = page.getByRole('dialog');
  await expect(d).toContainText('USDA');
  await d.getByRole('button', { name: 'Favorilere ekle' }).click();
  await expect(d.getByRole('button', { name: 'Favorilerden çıkar' })).toHaveAttribute('aria-pressed', 'true');
  await d.getByRole('button', { name: 'Öğüne ekle' }).click();
  await saveMeal(page);
  await expect(heroNumber(page)).toContainText('488'); // 165 g × 296/100

  await openAddMeal(page);
  await expect(page.getByRole('heading', { name: 'Favorileriniz' })).toBeVisible();
  // Tek dokunuş: son yenen miktarla eklenir, geri alınabilir
  await page.locator('#food-results').getByRole('button', { name: 'Çizburger' }).click();
  await expect(page.locator('.selected-items .list > li')).toHaveCount(1);
  await page.getByRole('button', { name: 'Geri al' }).click();
  await expect(page.locator('.selected-items .list > li')).toHaveCount(0);
  await page.locator('#food-results').getByRole('button', { name: 'Çizburger' }).click();
  await addFood(page, 'ayran', 'Ayran');
  await saveMeal(page);
  await expect(heroNumber(page)).toContainText('1.051'); // 488,4 × 2 + 74
});

test('kamera gerçek EAN-13 görüntüsünü okur', async ({ browserName, baseURL }, testInfo) => {
  test.skip(browserName !== 'chromium', 'Sahte kamera görüntüsü yalnız Chromium’da verilebiliyor');
  // Barkod görüntüsünü tarayıcıda çiz, tek karelik MJPEG olarak sahte kameraya ver
  const draw = await chromium.launch();
  const p = await draw.newPage();
  const b64 = await p.evaluate((code) => {
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
    const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
    const inv = (s: string) => [...s].map((c) => (c === '1' ? '0' : '1')).join('');
    const d = [...code].map(Number);
    let bits = '101';
    for (let i = 1; i <= 6; i++) bits += PARITY[d[0]][i - 1] === 'L' ? L[d[i]] : [...inv(L[d[i]])].reverse().join('');
    bits += '01010';
    for (let i = 7; i <= 12; i++) bits += inv(L[d[i]]);
    bits += '101';
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 480;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 640, 480);
    g.fillStyle = '#000';
    const w = 4;
    const x0 = Math.round((640 - bits.length * w) / 2);
    [...bits].forEach((b, i) => b === '1' && g.fillRect(x0 + i * w, 120, w, 220));
    return c.toDataURL('image/jpeg', 0.95).split(',')[1];
  }, BARCODE);
  await draw.close();
  const file = testInfo.outputPath('kamera.mjpeg');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(b64, 'base64'));

  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${file}`],
  });
  try {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'tr-TR', baseURL, permissions: ['camera'] });
    const page = await ctx.newPage();
    const external: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith(baseURL!) && /^https?:/.test(r.url())) external.push(new URL(r.url()).host);
    });
    await mockOff(page, FULL);
    await startWithoutProfile(page);
    await openAddMeal(page);
    await page.getByRole('button', { name: 'Barkod', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Örnek kakaolu krema' })).toBeVisible({ timeout: 20_000 });
    // Çözücü CDN'den değil uygulamadan gelir; dışarıya yalnız ürün sorgusu gider
    expect([...new Set(external)]).toEqual(['world.openfoodfacts.org']);
  } finally {
    await browser.close();
  }
});

test('USDA listesi: Türkçe kelimeyle cihazda aranır, eklenince saklanır; dışarı istek gitmez', async ({ page, baseURL }) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (r.url().startsWith('http') && new URL(r.url()).origin !== new URL(baseURL!).origin) outside.push(r.url());
  });
  await startWithoutProfile(page);
  await openAddMeal(page);
  await page.getByLabel('Yemek ara').fill('hindistan cevizi sütü');
  await page.getByLabel('Yemek ara').fill('kaju');
  await page.getByRole('button', { name: /USDA listesinde de ara/ }).click();
  const results = page.getByRole('list', { name: 'USDA arama sonuçları' });
  await expect(results.getByRole('listitem').first()).toContainText(/cashew/i);

  await results.getByRole('button', { name: /^Cashews, unsalted/ }).first().click();
  await page.getByRole('dialog').getByText('Gram', { exact: true }).click();
  await page.getByRole('dialog').getByLabel('Miktar').fill('30');
  await expect(page.getByRole('dialog')).toContainText('Değerler tahminidir (USDA).');
  await page.getByRole('dialog').getByRole('button', { name: 'Öğüne ekle' }).click();
  await expect(page.locator('.selected-items')).toContainText('Cashews');
  await saveMeal(page);
  expect(await idbCount(page, 'foods')).toBe(1);

  // Kaydedilen yemek artık sıradan aramada çıkar
  await openAddMeal(page);
  await page.getByLabel('Yemek ara').fill('cashews');
  await expect(page.locator('#food-results li').first()).toContainText('Cashews, unsalted');
  expect(outside).toEqual([]);
});
