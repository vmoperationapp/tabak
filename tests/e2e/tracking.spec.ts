import { expect, test, type Page } from '@playwright/test';
import { addFood, createProfile, heroNumber, idbCount, openAddMeal, saveMeal, startWithoutProfile } from './helpers';

/** Tarayıcıda büyük, sentetik bir JPEG üretir (gerçek fotoğraf değildir). */
async function syntheticPhoto(page: Page, w = 2400, h = 1800): Promise<Buffer> {
  const b64 = await page.evaluate(
    ([w, h]) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#c0392b');
      g.addColorStop(1, '#f1c40f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, h / 3, 0, Math.PI * 2);
      ctx.fill();
      return c.toDataURL('image/jpeg', 0.92).split(',')[1];
    },
    [w, h],
  );
  return Buffer.from(b64, 'base64');
}

test('galeriden fotoğraf: cihazda küçültülür, öğünle saklanır, yemek ve ek seçilir', async ({ page }) => {
  await startWithoutProfile(page);
  await openAddMeal(page);
  const buffer = await syntheticPhoto(page);
  expect(buffer.length).toBeGreaterThan(50_000);
  await page.getByLabel('Galeriden fotoğraf seç').setInputFiles({ name: 'tabak.jpg', mimeType: 'image/jpeg', buffer });
  await expect(page.getByRole('img', { name: 'Öğün fotoğrafı önizlemesi' })).toBeVisible();

  // Aynı ekranda yemek, porsiyon ve yağ/sos eki
  await addFood(page, 'kuru fasulye', 'Kuru fasulye');
  await page.getByRole('button', { name: /Beyaz ekmek/ }).click();
  await page.getByRole('button', { name: /Zeytinyağı/ }).click();
  await expect(page.locator('.selected-items li')).toHaveCount(3);
  await saveMeal(page);

  const row = page.locator('a.list-row:not(.suggestion)', { hasText: 'Kuru fasulye' });
  await expect(row.locator('img.thumb')).toBeVisible();

  const dims = await page.evaluate(
    () =>
      new Promise<{ w: number; h: number; size: number; type: string }>((resolve) => {
        const req = indexedDB.open('tabak');
        req.onsuccess = () => {
          const get = req.result.transaction('photos').objectStore('photos').getAll();
          get.onsuccess = () => {
            const p = get.result[0];
            resolve({ w: p.width, h: p.height, size: p.data.byteLength, type: p.mime });
          };
        };
      }),
  );
  expect(Math.max(dims.w, dims.h)).toBe(1024);
  expect(dims.w / dims.h).toBeCloseTo(2400 / 1800, 2);
  expect(dims.type).toBe('image/jpeg');
  expect(dims.size).toBeLessThan(buffer.length);

  // Fotoğrafı kaldırıp güncelleyince fotoğraf silinir
  await row.click();
  await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).click();
  await saveMeal(page);
  expect(await idbCount(page, 'photos')).toBe(0);
});

test('kamera girişi arka kamerayı ister', async ({ page }) => {
  await startWithoutProfile(page);
  await openAddMeal(page);
  await expect(page.getByLabel('Kamerayla fotoğraf çek')).toHaveAttribute('capture', 'environment');
  await expect(page.getByLabel('Kamerayla fotoğraf çek')).toHaveAttribute('accept', 'image/*');
});

test('su: hızlı ekleme, özel miktar, geri alma, hekim sınırı ve şişkinlik notu', async ({ page }) => {
  await createProfile(page, { age: '40', height: '175', weight: '80', sex: 'Erkek' });
  const water = page.locator('section.water');
  await water.getByRole('button', { name: /\+200 ml/ }).click();
  await water.getByRole('button', { name: /\+500 ml/ }).click();
  await expect(water).toContainText('700 ml');
  await water.getByRole('button', { name: /Başka/ }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Miktar' }).fill('330');
  await page.getByRole('dialog').getByRole('button', { name: 'Suyu ekle' }).click();
  await expect(water).toContainText('1.030 ml');
  await page.getByRole('button', { name: 'Geri al' }).click();
  await expect(water).toContainText('700 ml');

  // Hekim sınırı (en fazla 600 ml)
  await water.getByRole('button', { name: 'Başka' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Günlük hedefi değiştir' }).click();
  await page.getByText('Hekimimin belirlediği sıvı hedefi').click();
  await page.getByText('En fazla', { exact: true }).click();
  await page.getByLabel('Günlük miktar').fill('600');
  await page.getByRole('button', { name: 'Su hedefini kaydet' }).click();
  await expect(page.getByRole('heading', { name: 'Ayarlar', level: 1 })).toBeVisible();
  await page.goto('./#/');
  await expect(water).toContainText('Hekim sınırı: en fazla 600 ml');
  await expect(water).toContainText('sınırın 100 ml üzerindesiniz');

  // İsteğe bağlı şişkinlik notu: öneri üretmez
  await page.getByRole('button', { name: 'Şişkinlik notu' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Hafif', { exact: true }).click();
  await dialog.getByLabel('Not').fill('Akşam ayak bileklerinde hafif şişlik');
  await expect(dialog).toContainText('Şişlik aniyse, belirginse ya da nefes darlığı varsa hekime başvurun.');
  await expect(dialog).not.toContainText(/tuz.*azalt|takviye al|daha fazla su iç/i);
  await dialog.getByRole('button', { name: 'Notu kaydet' }).click();
  await expect(page.getByText('Şişkinlik: Hafif')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/tuz.*azalt|takviye al|daha fazla su iç/i);
});

test('kilo: ölçümler, grafik ve 7 günlük ortalama', async ({ page }) => {
  await startWithoutProfile(page);
  const days = await page.evaluate(() =>
    [6, 4, 2, 0].map((n) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }),
  );
  await page.goto('./#/kilo');
  await expect(page.getByText('Henüz kilo kaydı yok.')).toBeVisible();
  const values = ['80,4', '80,2', '79,8', '79,6'];
  for (let i = 0; i < days.length; i++) {
    await page.getByLabel('Tarih').fill(days[i]);
    await page.getByLabel('Kilo', { exact: true }).fill(values[i]);
    await page.getByRole('button', { name: 'Kiloyu kaydet' }).click();
    await expect(page.locator('.list')).toContainText(values[i] + ' kg');
  }
  await expect(page.locator('.stat-line')).toContainText('79,6');
  // (80,4 + 80,2 + 79,8 + 79,6) / 4 = 80
  await expect(page.locator('.stat-line div').filter({ hasText: '7 günlük ortalama' })).toContainText(/(79,9|80)/);
  await expect(page.locator('.stat-line')).toContainText('4 ölçüm');
  await expect(page.getByText('Tek günlük değişim yağ kaybı ya da artışı anlamına gelmez')).toBeVisible();
  await expect(page.getByRole('img', { name: /Kilo grafiği/ })).toBeVisible();
  await expect(page.locator('.chart .pts circle')).toHaveCount(4);
  await expect(page.locator('.chart path.avg')).toHaveCount(1);
});

test('Türkçe tarih ve sayı biçimi', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00+03:00'));
  await startWithoutProfile(page);
  await expect(page.locator('.date-title .sub')).toHaveText('30 Kasım Pazartesi');
  await openAddMeal(page);
  await addFood(page, 'baklava', 'Fıstıklı baklava', { plus: 4 }); // 3 dilim = 120 g = 516 kcal
  await saveMeal(page);
  await expect(heroNumber(page)).toContainText('516');
});

test('gece yarısında gün kendiliğinden değişir', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T23:58:00+03:00') });
  await startWithoutProfile(page);
  await expect(page.locator('.date-title .sub')).toHaveText('30 Kasım Pazartesi');
  await page.locator('section.water').getByRole('button', { name: /\+200 ml/ }).click();
  await openAddMeal(page);
  await addFood(page, 'ayran', 'Ayran');
  await saveMeal(page);
  await expect(heroNumber(page)).toContainText('74');
  await expect(page.locator('section.water')).toContainText('200 ml');

  await page.clock.runFor('03:00'); // 3 dakika → 00:01
  await expect(page.locator('.date-title .sub')).toHaveText('1 Aralık Salı');
  await expect(heroNumber(page)).toHaveText(/^0\s*kcal$/);
  await expect(page.locator('section.water')).toContainText('0 ml');

  // Dünün kayıtları yerinde
  await page.getByRole('link', { name: 'Önceki gün' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('30 Kasım Pazartesi');
  await expect(heroNumber(page)).toContainText('74');
});
