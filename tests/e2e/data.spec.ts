import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { addFood, consumed, createProfile, heroNumber, idbCount, openAddMeal, saveMeal } from './helpers';

test('yedek: indir → tümünü sil → doğrula → geri yükle', async ({ page }, testInfo) => {
  await createProfile(page, { age: '45', height: '180', weight: '90', sex: 'Erkek', lose: true });
  await openAddMeal(page);
  await addFood(page, 'lahmacun', 'Lahmacun');
  await saveMeal(page);
  await expect(consumed(page)).toHaveText('368');

  await page.goto('./#/ayarlar/yedek');
  // Yedeğin içeriği açıkça gösterilir
  await expect(page.getByText('İçerir: kişisel kayıtlar')).toBeVisible();
  await page.getByText('Fotoğrafları dahil et').click(); // kapat
  await expect(page.getByText('İçermez: öğün fotoğrafları')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Yedeği indir' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^yemilo-yedek-tam-fotografsiz-\d{4}-\d{2}-\d{2}\.json$/);
  const file = testInfo.outputPath('yedek.json');
  await download.saveAs(file);
  const json = JSON.parse(await readFile(file, 'utf8'));
  expect(json.format).toBe('tabak-yedek');
  expect(json.version).toBe(4);
  expect(json.contents).toEqual({ personal: true, photos: false });
  expect(json.data.meals).toHaveLength(1);

  // Tümünü sil (SİL yazarak onay)
  await page.getByRole('button', { name: 'Tüm kişisel kayıtları sil' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Kalıcı olarak sil' }).click();
  await expect(dialog).toBeVisible(); // onay yazılmadan silinmez
  await dialog.getByLabel('Onaylamak için SİL yazın').fill('sil');
  await dialog.getByRole('button', { name: 'Kalıcı olarak sil' }).click();
  await expect(page.getByRole('heading', { name: 'Bugün ne yediniz?' })).toBeVisible();
  expect(await idbCount(page, 'meals')).toBe(0);
  expect(await idbCount(page, 'profile')).toBe(0);

  // Geri yükle: önce önizleme, sonra onay
  await page.goto('./#/ayarlar/yedek');
  await page.getByLabel('Yedek dosyası seç').setInputFiles(file);
  await expect(page.getByText('Geri yükleme bu cihazdaki tüm kayıtların yerini alır.')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: '1 öğün' })).toBeVisible();
  await page.getByRole('button', { name: 'Geri yükle' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Evet, geri yükle' }).click();
  await expect(consumed(page)).toHaveText('368');
  expect(await idbCount(page, 'profile')).toBe(1);
});

test('bozuk veya yabancı yedek mevcut kayıtları bozmaz', async ({ page }) => {
  await createProfile(page, { age: '30', height: '160', weight: '60', sex: 'Kadın' });
  await openAddMeal(page);
  await addFood(page, 'simit', 'Simit');
  await saveMeal(page);
  await expect(heroNumber(page)).toBeVisible();
  const before = await idbCount(page, 'meals');

  await page.goto('./#/ayarlar/yedek');
  const input = page.getByLabel('Yedek dosyası seç');

  await input.setInputFiles({ name: 'yarim.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"tabak-yedek","version":1,"data":[') });
  await expect(page.getByRole('alert')).toContainText('Kayıtlarınız değişmedi');
  await expect(page.getByRole('alert')).toContainText('Dosya bozuk ya da yarım kalmış');

  await input.setInputFiles({ name: 'baska.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ foo: 1 })) });
  await expect(page.getByRole('alert')).toContainText('Yemilo yedeği değil');

  const bad = {
    format: 'tabak-yedek',
    version: 1,
    exportedAt: new Date().toISOString(),
    contents: { personal: true, photos: false },
    data: { meals: [{ id: 'x', date: '2026-02-31', time: '25:00', type: 'ogle', items: [], createdAt: 1, updatedAt: 1 }] },
  };
  await input.setInputFiles({ name: 'hatali.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) });
  // Alan yolu değil, hangi kaydın neyi bozuk olduğu söylenir
  await expect(page.getByRole('alert')).toContainText(/Öğün \(.+\): tarih geçersiz\./);
  await expect(page.getByRole('alert')).not.toContainText('data.');
  await expect(page.getByRole('button', { name: 'Geri yükle' })).toHaveCount(0);

  expect(await idbCount(page, 'meals')).toBe(before);
  expect(await idbCount(page, 'profile')).toBe(1);
});

test('yalnız özel yemek yedeği kişisel kayıt içermez', async ({ page }, testInfo) => {
  await createProfile(page, { age: '30', height: '160', weight: '60', sex: 'Kadın' });
  await page.goto('./#/ayarlar/yemekler');
  await page.getByRole('button', { name: 'Özel yemek ekle' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Yemeğin adı').fill('Deneme pilavı');
  await d.getByLabel('Ölçü gramajı').fill('200');
  await d.getByLabel(/Enerji/).fill('300');
  await d.getByRole('button', { name: 'Yemeği kaydet' }).click();
  await expect(page.locator('.list')).toContainText('Deneme pilavı');

  await page.goto('./#/ayarlar/yedek');
  await page.getByText('Yalnızca özel yemeklerim').click();
  await expect(page.getByText('İçermez: kişisel kayıtlar')).toBeVisible();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Yedeği indir' }).click();
  const file = testInfo.outputPath('yemekler.json');
  await (await dl).saveAs(file);
  const text = await readFile(file, 'utf8');
  const json = JSON.parse(text);
  expect(json.contents.personal).toBe(false);
  expect(json.data.profile).toBeUndefined();
  expect(json.data.meals).toHaveLength(0);
  expect(json.data.foods).toHaveLength(1);
  expect(text).not.toContain('"age"');
});

test('yedek ekranı: yedek inerken aşağıdaki düğmeler yerinden oynamaz', async ({ page }) => {
  await createProfile(page, { age: '45', height: '180', weight: '90', sex: 'Erkek' });
  await page.goto('./#/ayarlar/yedek');
  const wipe = page.getByRole('button', { name: 'Tüm kişisel kayıtları sil' });
  await expect(page.getByText('Henüz yedek alınmadı')).toBeVisible();
  const top = () => wipe.evaluate((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));
  const before = await top();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Yedeği indir' }).click();
  await download;
  await expect(page.getByText(/Son yedek: /)).toBeVisible();
  expect(await top()).toBe(before);
  // Bilgi bildirimi altındaki düğmeye giden dokunuşu yutmaz
  const toast = page.locator('.toast');
  await expect(toast).toContainText('Yedek hazırlandı');
  expect(await toast.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  })).toBe(false);
});
