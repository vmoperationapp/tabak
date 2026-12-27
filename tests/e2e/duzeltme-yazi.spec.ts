import { expect, test, type Page } from '@playwright/test';
import { fill, NOW, sampleData } from '../../scripts/ornek-veri.mjs';
import { createProfile, startWithoutProfile } from './helpers';

// Kayıtlar sentetiktir.

/** Yazma işlemleri dolu depolamadaki gibi başarısız olur */
const breakWrites = (page: Page) =>
  page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('dolu', 'QuotaExceededError');
    };
  });

async function withData(page: Page, change: (d: ReturnType<typeof sampleData>) => void = () => {}) {
  await page.clock.setFixedTime(NOW);
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Profil oluştur' })).toBeVisible();
  const data = sampleData();
  change(data);
  await fill(page, data);
  await page.reload();
  // Uygulama açılmadan adres değişirse yeni ekrana geçilmeyebilir
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
}

test('Ayarlar’ın son satırı "Bilgi ve yasal"; uzun bilgiler orada, eski adresler çalışır', async ({ page }) => {
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar');
  await expect(page.locator('main a').last()).toHaveText(/Bilgi ve yasal/);
  for (const name of [/^Gizlilik/, /Hata kayıtları/, /Yöntem/]) await expect(page.locator('main').getByRole('link', { name })).toHaveCount(0);

  await page.locator('main a').last().click();
  await expect(page.getByRole('heading', { name: 'Bilgi ve yasal', level: 1 })).toBeVisible();
  for (const [link, inside] of [
    ['Gizlilik', 'Open Food Facts'],
    ['Hedefler nasıl hesaplanır', 'Mifflin–St Jeor'],
    ['Yapay zekâ nasıl çalışır', 'gönderilmez'],
    ['Veri kaynakları ve lisanslar', 'ODbL'],
    ['Hata kayıtları', 'Hata kaydı yok.'],
  ]) {
    await page.locator('main').getByRole('link', { name: link }).click();
    await expect(page.getByRole('heading', { name: link, level: 1 })).toBeVisible();
    await expect(page.locator('main')).toContainText(inside);
    await page.getByRole('link', { name: 'Geri: Bilgi ve yasal' }).click();
    await expect(page.getByRole('heading', { name: 'Bilgi ve yasal', level: 1 })).toBeVisible();
  }
  await expect(page.locator('main')).toContainText(/Yemilo sürüm \d+\.\d+/);

  for (const [old, h1] of [['gizlilik', 'Gizlilik'], ['hakkinda', 'Hedefler nasıl hesaplanır'], ['hatalar', 'Hata kayıtları']]) {
    await page.goto(`./#/ayarlar/${old}`);
    await expect(page.getByRole('heading', { name: h1, level: 1 })).toBeVisible();
  }
});

test('su hedefine litre yazılırsa ml istenir, kaydedilmez', async ({ page }) => {
  await createProfile(page, { age: '35', height: '170', weight: '70', sex: 'Kadın' });
  await page.goto('./#/ayarlar/su');
  for (const [typed, hint] of [['2', '2 litre = 2.000 ml'], ['1,5', '1,5 litre = 1.500 ml']]) {
    await page.getByLabel('Günlük miktar').fill(typed);
    await page.getByRole('button', { name: 'Su hedefini kaydet' }).click();
    await expect(page.locator('.error-text')).toContainText(hint);
  }
  await page.getByLabel('Günlük miktar').fill('90');
  await page.getByRole('button', { name: 'Su hedefini kaydet' }).click();
  await expect(page.locator('.error-text')).toContainText('250');
});

test('kayıt yazılamazsa Ayarlar formları bunu söyler ve ekranda kalır', async ({ page }) => {
  await createProfile(page, { age: '35', height: '170', weight: '70', sex: 'Kadın' });
  for (const [route, button] of [['su', 'Su hedefini kaydet'], ['tercihler', 'Tercihleri kaydet']]) {
    await page.goto(`./#/ayarlar/${route}`);
    await expect(page.getByRole('button', { name: button })).toBeVisible();
    await breakWrites(page);
    await page.getByRole('button', { name: button }).click();
    await expect(page.getByText('Kaydedilemedi: telefonda yer kalmadı.')).toBeVisible();
    await expect(page.getByRole('button', { name: button })).toBeVisible();
    await page.reload();
  }
});

test('yedek 30 günden eskiyse ya da hiç yoksa satır hatırlatır', async ({ page }) => {
  const day = 864e5;
  const row = page.locator('main a[href="#/ayarlar/yedek"]');
  await withData(page);
  await page.goto('./#/ayarlar');
  await expect(row).toContainText('Yedek alma zamanı');
  for (const [age, text] of [[40, 'Yedek alma zamanı'], [3, 'Son yedek']] as const) {
    await fill(page, { settings: [{ key: 'lastBackupAt', value: NOW.getTime() - age * day }] } as never);
    await page.reload();
    await expect(row).toContainText(text);
  }
});

test('az kayıtlı yeni kullanıcıya yedek hatırlatılmaz', async ({ page }) => {
  await withData(page, (d) => void (d.meals = d.meals.slice(0, 3)));
  await page.goto('./#/ayarlar');
  await expect(page.locator('main a[href="#/ayarlar/yedek"]')).toContainText('Henüz yedek alınmadı');
});

test('rapor bitmemiş günü ortalama diye göstermez, tek öğünlü günü söyler', async ({ page }) => {
  await withData(page, (d) => void (d.meals = d.meals.filter((m) => (m as { date: string }).date === '2026-10-14')));
  await page.goto('./#/rapor');
  await expect(page.getByRole('heading', { name: 'Bugün şu ana kadar' })).toBeVisible();
  await expect(page.locator('.lead')).not.toContainText('ortalama');

  const one = { ...(sampleData().meals[0] as object), id: 'dun', date: '2026-10-13' };
  await fill(page, { meals: [one] } as never);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Günlük ortalama' })).toBeVisible();
  await expect(page.locator('.lead')).toContainText('1 günün ortalaması');
  await expect(page.locator('.lead')).toContainText('1 günde yalnız bir öğün var');
});

test.describe('İngilizce', () => {
  test.use({ locale: 'en-US' });
  test('tema seçenekleri "Light" ve "Dark"', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: 'Start without a profile' }).click();
    await page.goto('./#/ayarlar');
    await page.getByText('Light', { exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
    await expect(page.getByRole('radio', { name: 'Dark' })).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/\bOn\b/);
  });
});
