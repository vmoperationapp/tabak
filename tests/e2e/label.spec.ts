import { expect, test } from '@playwright/test';
import { createProfile } from './helpers';

const person = { sex: 'Kadın' as const, age: '35', height: '165', weight: '68' };

/** Sentetik besin etiketi: gerçek okuyucu (PaddleOCR modelleri) gerçek bir PNG üzerinde çalışır. */
async function drawLabel(page: import('@playwright/test').Page, rows: [string, string][]): Promise<Buffer> {
  const url = await page.evaluate((lines) => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 160 + lines.length * 74;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#111';
    g.font = 'bold 38px Arial, Helvetica, sans-serif';
    g.fillText('BESİN DEĞERLERİ', 40, 64);
    g.font = '34px Arial, Helvetica, sans-serif';
    g.fillText('100 g', 640, 112);
    lines.forEach(([a, b], i) => {
      g.fillText(a, 40, 180 + i * 74);
      g.fillText(b, 640, 180 + i * 74);
    });
    return c.toDataURL('image/png');
  }, rows);
  return Buffer.from(url.split(',')[1], 'base64');
}

async function openCustomFood(page: import('@playwright/test').Page) {
  await createProfile(page, person);
  // Deneysel özellik varsayılan kapalıdır
  await page.goto('./#/ayarlar/gorsel');
  const box = page.getByRole('checkbox', { name: /Özel yemek formunda göster/ });
  await box.click();
  await expect(box).toBeChecked();
  await page.goto('./#/ekle');
  await page.getByLabel('Yemek ara').fill('zzz bisküvi');
  await page.getByRole('button', { name: 'Özel yemek ekle' }).click();
  return page.getByRole('dialog');
}

const pick = (buffer: Buffer) => ({ name: 'etiket.png', mimeType: 'image/png', buffer });

test('besin etiketi okunur, forma yazılır ve kullanıcı onayıyla kaydedilir', async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) && !/^(data:|blob:)/.test(r.url())) outside.push(r.url());
  });
  const dialog = await openCustomFood(page);
  const label = await drawLabel(page, [
    ['Enerji (kJ/kcal)', '2025 / 484'],
    ['Yağ (g)', '22,5'],
    ['Doymuş yağ (g)', '10,8'],
    ['Karbonhidrat (g)', '62,0'],
    ['Şekerler (g)', '24,1'],
    ['Lif (g)', '3,2'],
    ['Protein (g)', '7,4'],
    ['Tuz (g)', '0,75'],
  ]);
  await dialog.getByLabel('Galeriden besin etiketi fotoğrafı seç').setInputFiles(pick(label));
  await expect(dialog.getByText('Kaydetmeden önce paketle karşılaştırın.')).toBeVisible({ timeout: 90_000 });
  await expect(dialog.locator('input[name=kcal]')).toHaveValue('484');
  await expect(dialog.locator('input[name=protein]')).toHaveValue('7,4');
  await expect(dialog.locator('input[name=carb]')).toHaveValue('62');
  await expect(dialog.locator('input[name=fat]')).toHaveValue('22,5');
  await dialog.getByRole('button', { name: 'Yemeği kaydet' }).click();
  await expect(page.getByRole('dialog', { name: 'zzz bisküvi' })).toBeVisible();
  // Fotoğraf cihazdan çıkmaz, okuyucu dışarıdan dosya indirmez
  expect(outside).toEqual([]);
});

test('okuma dosyaları bir kez indikten sonra etiket çevrimdışı da okunur', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service worker testi yalnız Chromium’da');
  test.setTimeout(120_000);
  const rows: [string, string][] = [
    ['Enerji (kJ/kcal)', '2025 / 484'],
    ['Yağ (g)', '22,5'],
    ['Karbonhidrat (g)', '62,0'],
    ['Lif (g)', '3,2'],
    ['Protein (g)', '7,4'],
  ];
  let dialog = await openCustomFood(page);
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const open = async () => {
    await page.getByLabel('Yemek ara').fill('zzz bisküvi');
    await page.getByRole('button', { name: 'Özel yemek ekle' }).click();
    return page.getByRole('dialog');
  };
  dialog = await open();
  const label = pick(await drawLabel(page, rows));
  await dialog.getByLabel('Galeriden besin etiketi fotoğrafı seç').setInputFiles(label);
  await expect(dialog.locator('input[name=kcal]')).toHaveValue('484', { timeout: 60_000 });

  await context.setOffline(true);
  await page.reload();
  dialog = await open();
  await dialog.getByLabel('Galeriden besin etiketi fotoğrafı seç').setInputFiles(label);
  await expect(dialog.locator('input[name=kcal]')).toHaveValue('484', { timeout: 60_000 });
  await expect(dialog.locator('input[name=protein]')).toHaveValue('7,4');
  // Önbellekte yalnız bu sürümün dört dosyası durur
  expect(await page.evaluate(async () => (await (await caches.open('tabak-etiket-okuma')).keys()).length)).toBe(4);
  await context.setOffline(false);
});

test('protein okunamayınca sonuç şüphelidir: forma hiçbir sayı yazılmaz', async ({ page }) => {
  test.setTimeout(120_000);
  const dialog = await openCustomFood(page);
  const label = await drawLabel(page, [
    ['Enerji (kJ/kcal)', '2025 / 484'],
    ['Yağ (g)', '22,5'],
    ['Karbonhidrat (g)', '62,0'],
    ['Tuz (g)', '0,75'],
  ]);
  await dialog.getByLabel('Galeriden besin etiketi fotoğrafı seç').setInputFiles(pick(label));
  await expect(dialog.getByText(/Etiket güvenilir okunamadı/)).toBeVisible({ timeout: 90_000 });
  for (const n of ['kcal', 'protein', 'carb', 'fat']) await expect(dialog.locator(`input[name=${n}]`)).toHaveValue('');
});

test('etiket olmayan görselde değer uydurulmaz, elle giriş açık kalır', async ({ page }) => {
  test.setTimeout(120_000);
  const dialog = await openCustomFood(page);
  const blank = await drawLabel(page, []);
  await dialog.getByLabel('Galeriden besin etiketi fotoğrafı seç').setInputFiles(pick(blank));
  await expect(dialog.getByText(/Etiketteki değerler okunamadı/)).toBeVisible({ timeout: 90_000 });
  await expect(dialog.locator('input[name=kcal]')).toHaveValue('');
});

test('etiket okuma kendiliğinden açık değildir', async ({ page }) => {
  await createProfile(page, person);
  await page.goto('./#/ekle');
  await page.getByLabel('Yemek ara').fill('zzz bisküvi');
  await page.getByRole('button', { name: 'Özel yemek ekle' }).click();
  await expect(page.getByRole('dialog').locator('input[name=kcal]')).toBeVisible();
  await expect(page.getByLabel('Galeriden besin etiketi fotoğrafı seç')).toHaveCount(0);
});

test('ilk fotoğraf güvenilir okunmazsa forma yazılmaz, ikinci fotoğrafla birlikte okunur', async ({ page }) => {
  test.setTimeout(120_000);
  const dialog = await openCustomFood(page);
  const rows: [string, string][] = [
    ['Enerji (kJ/kcal)', '2025 / 484'],
    ['Yağ (g)', '22,5'],
    ['Karbonhidrat (g)', '62,0'],
    ['Lif (g)', '3,2'],
    ['Protein (g)', '7,4'],
    ['Tuz (g)', '0,75'],
  ];
  const gallery = dialog.getByLabel('Galeriden besin etiketi fotoğrafı seç');
  // Protein satırı kadraja girmemiş
  await gallery.setInputFiles(pick(await drawLabel(page, rows.filter(([name]) => !name.startsWith('Protein')))));
  await expect(dialog.getByText(/Bir fotoğraf daha çekin/)).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByLabel(/^Enerji/)).toHaveValue('');
  await gallery.setInputFiles(pick(await drawLabel(page, rows)));
  await expect(dialog.getByText(/Değerler forma yazıldı/)).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByLabel(/^Enerji/)).toHaveValue('484');
  await expect(dialog.getByLabel(/^Protein/)).toHaveValue('7,4');
});
