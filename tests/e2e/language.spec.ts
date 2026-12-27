import { expect, test, type Page } from '@playwright/test';

test.use({ locale: 'en-US' });

// Türkçe harf veya sık geçen Türkçe sözcük; yemeklerin parantez içindeki özgün adları hariç
const TURKISH = /[ğĞışŞİ]|\b(Kaydet|Kalan|Hedef|Geri|Kapat|Ekle|eklendi|silindi|yemek|dilim|porsiyon|kase|adet)\b/;

async function expectEnglish(page: Page, where: string) {
  const text = (await page.locator('body').innerText())
    .split('\n')
    .map((l) => l.replace(/\([^)]*\)/g, '').replace(/karnıyarık–imam bayıldı|Türkçe kullan|Türkçe/g, ''))
    .filter((l) => TURKISH.test(l));
  expect(text, where).toEqual([]);
}

test('İngilizce cihazda ana akış ve tüm ekranlar İngilizcedir', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'What did you eat today?' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
  await expectEnglish(page, 'karşılama');

  await page.getByRole('link', { name: 'Create profile' }).click();
  await page.getByLabel('Age').fill('35');
  await page.getByLabel('Height').fill('168');
  await page.getByLabel('Weight', { exact: true }).fill('72.5');
  await page.getByText('Female', { exact: true }).click();
  await expectEnglish(page, 'profil 1');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expectEnglish(page, 'profil 2');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByText('Lose weight', { exact: true }).click();
  await expectEnglish(page, 'profil');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.locator('.hero-sum .goal')).toHaveText('1,480 kcal'); // Türkçedekiyle aynı hesap

  await page.locator('.add-next a').click();
  await page.getByLabel('Search foods').fill('lentil soup');
  await page.locator('#food-results').getByRole('button', { name: /Lentil soup/ }).first().click();
  await expectEnglish(page, 'porsiyon');
  await page.getByRole('dialog').getByRole('button', { name: 'Add to meal' }).click();
  await page.getByLabel('Search foods').fill('mercimek'); // Türkçe adla da bulunur
  await expect(page.locator('#food-results')).toContainText('Lentil soup');
  await page.getByLabel('Search foods').fill('');
  await expectEnglish(page, 'öğün ekle');
  await page.locator('.savebar').getByRole('button', { name: 'Save meal' }).click();
  await expect(page.locator('.hero-number')).toContainText('1,305');
  await expect(page.locator('a.suggestion').first()).toBeVisible();
  await expectEnglish(page, 'bugün');

  for (const r of ['gecmis', 'rapor', 'rapor?tur=ay', 'plan', 'alisveris', 'tarif', 'tarif/karniyarik', 'tarif/yeni', 'ekle?plan=1', 'kilo', 'ayarlar', 'ayarlar/hatirlatici', 'ayarlar/hatalar', 'ayarlar/su', 'ayarlar/tercihler', 'ayarlar/yemekler', 'ayarlar/yedek', 'ayarlar/gorsel', 'ayarlar/hakkinda', 'ayarlar/gizlilik', 'ayarlar/bilgi', 'ayarlar/yapay-zeka', 'ayarlar/kaynaklar', 'tasi', 'yok']) {
    await page.goto(`./#/${r}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('Loading…')).toHaveCount(0);
    await expectEnglish(page, r);
  }

  await page.goto('./#/ayarlar');
  await page.getByText('Türkçe', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ayarlar', level: 1 })).toBeVisible();
  await page.goto('./#/');
  await expect(page.locator('a.list-row', { hasText: 'Mercimek çorbası' })).toBeVisible();
});

test('eski sürümden kaydı olan kullanıcı İngilizce telefonda da Türkçe görmeye devam eder', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Start without a profile' }).click();
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
  // Dil seçeneği gelmeden önceki durum: kayıt var, dil kaydı yok
  await page.evaluate(() => localStorage.removeItem('tabak-dil'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
});
