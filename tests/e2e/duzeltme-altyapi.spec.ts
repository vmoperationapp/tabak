import { expect, test, type Page } from '@playwright/test';
import { addFood, openAddMeal, saveMeal, startWithoutProfile } from './helpers';

// Kabuk: veritabanı bozulunca, fotoğraf inmeyince ve bildirim dururken ekran değişince uygulama kullanılabilir kalır.

// Sahte yanıtlar sayfanın kendi isteklerini bekler; service worker ilk ziyarette devralıp araya girmesin (onun testi: offline.spec.ts)
test.use({ serviceWorkers: 'block' });

const tabs = (page: Page) => page.getByRole('navigation', { name: 'Ana bölümler' });

async function cannotOpen(page: Page) {
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Kayıtlar açılamadı.', { timeout: 15_000 });
  await expect(alert.getByRole('button', { name: 'Sayfayı yenile' })).toBeVisible();
  await expect(tabs(page).getByRole('link', { name: 'Kilo' })).toBeVisible();
}

test('veritabanı hiç açılmazsa boş sayfa değil, açıklama ve düğme görünür', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('denied', 'SecurityError');
    };
  });
  await page.goto('./');
  await cannotOpen(page);
  // Sekmeler çalışır; öteki ekranda da sonsuz "Yükleniyor…" yok
  await tabs(page).getByRole('link', { name: 'Geçmiş' }).click();
  await cannotOpen(page);
});

test('biçim dosyası bir kez inmezse yeniden istenir', async ({ page }) => {
  let asked = 0;
  await page.route('**/assets/index-*.css', (r) => (asked++ ? r.continue() : r.abort()));
  await page.goto('./');
  await expect(page.locator('h1')).toBeVisible();
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('Manrope');
  expect(asked).toBe(2);
});

for (const [lang, text, button] of [['tr-TR', 'Yemilo açılamadı.', 'Sayfayı yenile'], ['en-US', 'Yemilo could not open.', 'Reload page']])
  test.describe(`açılış dosyası inmezse, ${lang}`, () => {
    test.use({ locale: lang, serviceWorkers: 'block' });
    test('sayfa boş kalmaz, yenileyince açılır', async ({ page }) => {
      let broken = true;
      await page.route('**/assets/react-*.js', (r) => (broken ? r.abort() : r.continue()));
      await page.goto('./');
      await expect(page.getByRole('alert')).toContainText(text);
      broken = false;
      await page.getByRole('button', { name: button }).click();
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
    });
  });

test('veritabanı yanıt vermezse beklemede kalmaz', async ({ page }) => {
  // Dil seçilmemiş İngilizce telefonda uygulama açılmadan önce de veritabanına sorulur
  await page.addInitScript(() => {
    localStorage.removeItem('tabak-dil');
    Object.defineProperty(navigator, 'languages', { get: () => ['en-US'] });
    Object.defineProperty(navigator, 'language', { get: () => 'en-US' });
    IDBFactory.prototype.open = () => new EventTarget() as IDBOpenDBRequest;
  });
  await page.goto('./');
  await expect(page.getByRole('alert')).toContainText('Your records could not be opened.', { timeout: 25_000 });
  await expect(page.getByRole('button', { name: 'Reload page' })).toBeVisible();
  // Geç kalan veritabanı yüzünden dil seçimi kalıcı yazılmaz
  expect(await page.evaluate(() => localStorage.getItem('tabak-dil'))).toBeNull();
});

test('kullanırken veritabanı koparsa sekmeler ekranda kalır', async ({ page }) => {
  await page.addInitScript(() => {
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...a) {
      if ((window as unknown as { broken?: boolean }).broken) throw new DOMException('Connection to Indexed Database server lost', 'UnknownError');
      return real.apply(this, a);
    };
  });
  await startWithoutProfile(page);
  await page.evaluate(() => ((window as unknown as { broken: boolean }).broken = true));
  await page.goto('./#/gun/2026-12-20');
  await expect(page.getByRole('alert')).toContainText('Bu ekran açılamadı.');
  await expect(tabs(page).getByRole('link', { name: 'Ayarlar' })).toBeVisible();
  // Düzelince başka ekrana geçmek yeter
  await page.evaluate(() => ((window as unknown as { broken: boolean }).broken = false));
  await tabs(page).getByRole('link', { name: 'Kilo' }).click();
  await expect(page.getByRole('heading', { name: 'Kilo', level: 1 })).toBeVisible();
});

test('kamera düğmesi fotoğrafı doğru güne ve sıradaki öğüne götürür', async ({ page }) => {
  await startWithoutProfile(page);
  await page.goto('./#/gun/2026-12-20');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles('public/yemek/kuru-fasulye.webp');
  await expect(page).toHaveURL(/#\/ekle\?tarih=2026-12-20&ogun=ara$/);
});

test('kamera düğmesi yarım tarifi sormadan silmez', async ({ page }) => {
  await startWithoutProfile(page);
  await page.goto('./#/tarif/yeni');
  const name = page.locator('main input[type=text]').first();
  await name.fill('Deneme çorbası');
  const camera = page.getByLabel('Fotoğrafla öğün ekle');
  await camera.setInputFiles('public/yemek/kuru-fasulye.webp');
  const ask = page.getByRole('dialog', { name: 'Kaydetmeden çıkılsın mı?' });
  await ask.getByRole('button', { name: 'Vazgeç' }).click();
  await expect(name).toHaveValue('Deneme çorbası');
  await camera.setInputFiles('public/yemek/kuru-fasulye.webp');
  await ask.dispatchEvent('close');
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Kaydetmeden çık' }).click();
  await expect(page).toHaveURL(/#\/ekle\?tarih=/);
  await expect(page.locator('main img[src^="blob:"]').first()).toBeVisible();
});

test('"Geri al" bildirimi başka ekrana geçince kapanır, silince gelinen ekranda durur', async ({ page }) => {
  await startWithoutProfile(page);
  await openAddMeal(page);
  await addFood(page, 'menemen', 'Menemen');
  await saveMeal(page);
  const row = page.locator('a.list-row', { hasText: 'Menemen' });
  const remove = async () => {
    await row.click();
    await page.getByRole('button', { name: 'Öğünü sil' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Öğünü sil' }).click();
  };
  const undo = page.getByRole('button', { name: 'Geri al' });
  await remove();
  await undo.click();
  await expect(row).toBeVisible();
  // Düğme kaybolunca klavye ve ekran okuyucu sayfanın başına düşmez
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('main');

  await remove();
  await expect(undo).toBeVisible();
  await tabs(page).getByRole('link', { name: 'Kilo' }).click();
  await expect(page.getByRole('heading', { name: 'Kilo', level: 1 })).toBeVisible();
  await expect(undo).toHaveCount(0);
});

test('büyük fotoğraf inmezken küçüğü görünür', async ({ page }) => {
  // İstek yanıtsız kalır: hata da gelmez
  await page.route('**/yemek/b/**', () => {});
  await startWithoutProfile(page);
  await page.goto('./#/tarif/kuru-fasulye');
  const photo = page.locator('.recipe-hero img');
  await expect(photo).toBeVisible();
  expect(await photo.evaluate((i) => getComputedStyle(i).backgroundImage)).toContain('/yemek/kuru-fasulye.webp');
});

test('küçük fotoğraf yüklenemezse boş tabak yerine baş harfi görünür', async ({ page }) => {
  await page.route(/\/yemek\/[^/]+\.webp$/, (r) => r.abort());
  await startWithoutProfile(page);
  await page.goto('./#/ekle');
  await page.getByLabel('Yemek ara').fill('menemen');
  await expect(page.locator('#food-results .dish.blank[data-letter="M"]').first()).toBeVisible();
});

test('ekran çizilirken değişen adres kaçmaz', async ({ page }) => {
  await startWithoutProfile(page);
  // İlk çizimden hemen sonra, yönlendirici daha dinlemeye başlamadan adres değişir
  await page.addInitScript(() => {
    const watch = new MutationObserver(() => {
      if (!document.getElementById('root')?.childElementCount) return;
      watch.disconnect();
      history.replaceState(null, '', '#/kilo');
      dispatchEvent(new HashChangeEvent('hashchange'));
    });
    watch.observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Kilo', level: 1 })).toBeVisible();
});
