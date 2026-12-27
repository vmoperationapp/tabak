import { expect, test, type Page } from '@playwright/test';
import { createProfile, idbCount, openAddMeal, saveMeal, startWithoutProfile } from './helpers';

const BARCODE = '3017620422003';

/** Open Food Facts burada taklit edilir; ağa çıkılmaz */
async function mockOff(page: Page, body: unknown, status = 200) {
  let calls = 0;
  await page.context().route('https://world.openfoodfacts.org/**', (route) => {
    calls++;
    return route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
  return () => calls;
}

async function enterBarcode(page: Page) {
  await page.getByRole('button', { name: 'Barkod', exact: true }).click();
  await page.getByLabel('Barkod numarası').fill(BARCODE);
  await page.getByRole('button', { name: 'Ürünü bul' }).click();
}

const setProfile = (page: Page, patch: object) =>
  page.evaluate(
    (p) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('tabak');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction('profile', 'readwrite');
          const s = tx.objectStore('profile');
          const g = s.get('me');
          g.onsuccess = () => s.put({ ...g.result, ...p });
          tx.oncomplete = () => {
            req.result.close();
            resolve();
          };
        };
      }),
    patch,
  );

async function findText(page: Page, text: string) {
  await page.getByRole('button', { name: 'Yaz, söyle' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Ne yediniz?').fill(text);
  await d.getByRole('button', { name: 'Yemekleri bul' }).click();
  return d;
}

test('bulunamayan barkod elle girilir ve bir dahaki sefere internetsiz bulunur', async ({ page }) => {
  const calls = await mockOff(page, {}, 404);
  await startWithoutProfile(page);
  await openAddMeal(page);
  await enterBarcode(page);
  await page.getByRole('alert').getByRole('button', { name: 'Özel yemek ekle' }).click();
  const d = page.getByRole('dialog', { name: 'Özel yemek ekle' });
  await expect(d.getByLabel('100 g için')).toBeChecked();

  // 100 g'da olamayacak değerler kaydedilmez
  await d.getByLabel('Yemeğin adı').fill('Örnek gofret');
  await d.getByLabel('Enerji (100 g)').fill('950');
  await d.getByRole('button', { name: 'Yemeği kaydet' }).click();
  await expect(d).toContainText('100 g en çok 900 kcal olabilir.');
  await d.getByLabel('Enerji (100 g)').fill('500');
  await d.getByLabel('Karb.').fill('80');
  await d.getByLabel('Yağ', { exact: true }).fill('30');
  await d.getByRole('button', { name: 'Yemeği kaydet' }).click();
  await expect(d).toContainText('Protein, karbonhidrat ve yağ toplamı');
  expect(await idbCount(page, 'foods')).toBe(0);
  await d.getByLabel('Karb.').fill('60');
  await d.getByLabel('Yağ', { exact: true }).fill('25');
  await d.getByRole('button', { name: 'Yemeği kaydet' }).click();
  const portion = page.getByRole('dialog', { name: 'Örnek gofret' });
  await portion.getByRole('button', { name: 'Öğüne ekle' }).click();
  await expect(portion).toBeHidden();

  const before = calls();
  await enterBarcode(page);
  await expect(page.getByRole('dialog', { name: 'Örnek gofret' })).toBeVisible();
  expect(calls()).toBe(before);
});

test('özel yemek kaydedilemezse düğme takılı kalmaz', async ({ page }) => {
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/yemekler');
  await expect(page.getByRole('heading', { name: 'Özel yemeklerim', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Özel yemek ekle' }).click();
  const d = page.getByRole('dialog', { name: 'Özel yemek ekle' });
  await d.getByLabel('Yemeğin adı').fill('Örnek çorba');
  await d.getByLabel('Ölçü gramajı').fill('250');
  await d.getByLabel(/^Enerji/).fill('120');
  await page.evaluate(() => {
    const w = window as unknown as { put: unknown };
    w.put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('dolu', 'QuotaExceededError');
    };
  });
  await d.getByRole('button', { name: 'Yemeği kaydet' }).click();
  await expect(d.getByText('Kaydedilemedi. Yeniden deneyin.')).toBeVisible();
  await expect(d.getByRole('button', { name: 'Yemeği kaydet' })).toBeEnabled();
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = (window as unknown as { put: typeof IDBObjectStore.prototype.put }).put;
  });
  await d.getByRole('button', { name: 'Yemeği kaydet' }).click();
  await expect(d).toBeHidden();
  expect(await idbCount(page, 'foods')).toBe(1);
});

test('yazarak ekleme alerjeni söyler, sonradan yazılan miktarı ve azı uygular', async ({ page }) => {
  await createProfile(page, { age: '30', height: '165', weight: '65', sex: 'Kadın' });
  await setProfile(page, { allergens: ['sut'] });
  await page.reload();
  await openAddMeal(page);
  let d = await findText(page, '2 bardak su');
  await expect(d).toContainText('Suyu Bugün ekranından ekleyin.');
  await d.getByLabel('Ne yediniz?').fill('döner, yumurta 2 tane, az pilav, 3 zürafa');
  await d.getByRole('button', { name: 'Yemekleri bul' }).click();
  const rows = d.getByRole('list', { name: 'Bulunan yemekler' }).locator('li');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('İçerir ya da içerebilir: Süt');
  await expect(rows.nth(1)).toContainText('2 adet (100 g)');
  await expect(rows.nth(1)).not.toContainText('İçerir');
  await expect(rows.nth(2)).toContainText('75 g');
  await expect(rows.nth(2)).not.toContainText('tipik porsiyon');
  await expect(d.getByText('Anlaşılamayan: 3 zürafa')).toBeVisible();
  await d.getByRole('button', { name: '3 yemeği ekle' }).click();
  await expect(d).toBeHidden();
  await saveMeal(page);
  expect(await idbCount(page, 'meals')).toBe(1);
});
