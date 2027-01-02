import { expect, test, type Page } from '@playwright/test';
import { item, own, person, start } from './denetim-yardim';

// 1.10.0 öncesi son düzeltmeler: bildirimin altındaki satır, silme onayı, odak, inmiş modelin düğmesi, büyük yazı, aralık

test.use({ serviceWorkers: 'block' });

/** Modelin dosyaları cihazdaymış gibi */
const cached = (page: Page) => page.evaluate(async () => {
  const c = await caches.open('tabak-gorsel-siglip2');
  for (const f of ['model.json', 'tabak-ayir-2.onnx']) await c.put(`/sahte/${f}`, new Response('{}'));
});
const files = (page: Page) => page.evaluate(async () => (await (await caches.open('tabak-gorsel-siglip2')).keys()).length);
const AI_OFF = [{ key: 'onboarded', value: true }, { key: 'visionEnabled', value: false }, { key: 'aiCardClosed', value: false }];

test('bildirime dokununca kapanır, altında kalan satır çalışmaz; "Geri al" çalışır', async ({ page }) => {
  const foods = ['Bir', 'İki', 'Üç', 'Dört', 'Beş', 'Altı', 'Yedi', 'Sekiz'].map((n, i) => own(`ozel-${i}`, `Deneme ${n}`));
  const meals = foods.map((f, i) => ({ id: `m${i}`, date: '2026-10-10', time: `1${i}:00`, type: 'ogle', items: [item(f.id as string, f.name as string)], createdAt: i, updatedAt: i }));
  await start(page, '/ekle', { profile: [person()], foods, meals });
  const list = page.locator('section', { has: page.getByRole('heading', { name: 'Son yedikleriniz' }) }).getByRole('button', { name: /Deneme/ });
  const added = page.getByRole('button', { name: /kalemini çıkar/ });
  await list.first().click();
  await expect(added).toHaveCount(1);
  const toast = page.locator('.toast');
  await expect(toast).toContainText('eklendi');
  // Yeri değişen satıra arka arkaya dokunmayı önleyen süre geçsin
  await page.waitForTimeout(900);
  const box = (await toast.locator('.msg').boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // Sıradaki satır bildirimin tam altına gelsin
  await list.nth(1).evaluate((el, y) => {
    const r = el.getBoundingClientRect();
    window.scrollBy(0, r.y + r.height / 2 - y);
  }, at.y);
  await page.waitForTimeout(200);
  const row = (await list.nth(1).boundingBox())!;
  expect(Math.abs(row.y + row.height / 2 - at.y)).toBeLessThan(8);
  await page.touchscreen.tap(at.x, at.y);
  await expect(toast).toHaveCount(0);
  await expect(added).toHaveCount(1);
  // Artık görünen satır tek dokunuşla eklenir
  await page.waitForTimeout(600);
  await page.touchscreen.tap(at.x, at.y);
  await expect(added).toHaveCount(2);

  // Düğmenin az kenarına dokunmak da geri alır; altındaki satıra geçmez
  const undo = (await toast.getByRole('button', { name: 'Geri al' }).boundingBox())!;
  await page.touchscreen.tap(undo.x - 8, undo.y + undo.height / 2);
  await expect(added).toHaveCount(1);
  // Ekran okuyucu bildirimi yine okur
  await expect(page.locator('[role=status].toast-region')).toHaveAttribute('aria-live', 'polite');
});

test('"Dosyaları sil" önce sorar', async ({ page }) => {
  await start(page, '/', { profile: [person()], settings: AI_OFF });
  await cached(page);
  for (const screen of ['./#/', './#/ayarlar/gorsel']) {
    await page.goto('./#/kilo');
    await page.goto(screen);
    const remove = page.locator('#main').getByRole('button', { name: 'Dosyaları sil' });
    await remove.press('Enter');
    const sheet = page.getByRole('dialog', { name: 'Yapay zekâ dosyaları silinsin mi?' });
    await sheet.getByRole('button', { name: 'Vazgeç' }).click();
    await expect(sheet).toHaveCount(0);
    expect(await files(page)).toBe(2);
    await expect(remove).toBeFocused();
  }
  await page.locator('#main').getByRole('button', { name: 'Dosyaları sil' }).press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Dosyaları sil' }).press('Enter');
  await expect(page.getByText('Yapay zekâ dosyaları silindi.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^İndir/ })).toBeVisible();
  expect(await files(page)).toBe(0);
  await expect(page.getByRole('heading', { name: 'İnternetsiz inceleme' })).toBeFocused();
});

test('N-18: fotoğraf kaldırılınca odak ekranın başlığında kalır', async ({ page }) => {
  await start(page, '/ekle', { profile: [person()] });
  await page.locator('input[name=photo-gallery]').setInputFiles('public/yemek/b/kuru-fasulye.webp');
  await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Fotoğrafı kaldır' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Öğün ekle', level: 1 })).toBeFocused();
});

test('N-19: inmiş dosyalar sayılırken düğme yanlış bir şey yazmaz, ekran kaymaz', async ({ page }) => {
  // WebKit büyük önbelleği saniyelerce sayıyor
  await page.addInitScript(() => {
    const real = Cache.prototype.keys;
    Cache.prototype.keys = async function (...a) {
      await new Promise((r) => setTimeout(r, 1500));
      return real.apply(this, a);
    };
  });
  /** Kart çizildiğinden beri görünen düğme yazıları ve altındaki öğenin yerleri */
  const watch = (below: string) => page.evaluate(async (sel) => {
    const texts = new Set<string>();
    const tops = new Set<number>();
    for (const end = performance.now() + 2600; performance.now() < end; await new Promise(requestAnimationFrame)) {
      for (const b of document.querySelectorAll<HTMLElement>('#main button')) if (/^(İndir|Aç)/.test(b.innerText) && getComputedStyle(b).visibility === 'visible') texts.add(b.innerText.replace(/\s/g, ' '));
      const el = document.querySelector(sel);
      if (el) tops.add(Math.round(el.getBoundingClientRect().top));
    }
    return { texts: [...texts], tops: [...tops] };
  }, below);
  await start(page, '/', { profile: [person()], settings: AI_OFF });
  for (const [has, text] of [[false, 'İndir (yaklaşık 121 MB)'], [true, 'Aç']] as const) {
    if (has) await cached(page);
    for (const [screen, below] of [['./#/ayarlar/gorsel', '.ai-settings + .choice'], ['./#/', '.ai-card + *']] as const) {
      await page.goto('./#/kilo');
      await expect(page.locator('h1').first()).toHaveText('Kilo');
      await page.goto(screen);
      await expect(page.locator(below)).toBeVisible();
      const seen = await watch(below);
      expect(seen.texts, `${screen} ${text}`).toEqual([text]);
      expect(seen.tops, `${screen} ${text}`).toHaveLength(1);
    }
  }
});

test('N-20: büyük yazıda "Galeri" düğmesi kartın içinde kalır', async ({ page }) => {
  await start(page, '/ekle', { profile: [person()] });
  const clipped = () => page.evaluate(() => {
    const card = document.querySelector('.shoot')!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>('.shoot-btns .btn')].filter((b) => {
      const r = b.getBoundingClientRect();
      return r.right > card.right - 8 || r.left < card.left + 8 || b.scrollWidth > b.clientWidth + 1;
    }).map((b) => b.innerText);
  });
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 760 });
    for (const size of [100, 150, 175, 200]) {
      await page.evaluate((s) => void (document.documentElement.style.fontSize = `${s}%`), size);
      expect(await clipped(), `${width} px, %${size}`).toEqual([]);
    }
  }
});

test('N-21: arama alanı altındaki listeye yapışmaz', async ({ page }) => {
  const foods = Array.from({ length: 21 }, (_, i) => own(`ozel-${i}`, `Yemek ${i}`));
  const meals = ['2026-10-10', '2026-10-11'].map((date, i) => ({ id: `m${i}`, date, time: '12:00', type: 'ogle', items: [item('ozel-1', 'Yemek 1')], createdAt: 1, updatedAt: 1 }));
  await start(page, '/gecmis', { profile: [person()], foods, meals });
  const gap = async () => {
    const field = (await page.locator('#main input[type=search]').boundingBox())!;
    const list = (await page.locator('#main .field:has(input[type=search]) ~ .list').boundingBox())!;
    return list.y - field.y - field.height;
  };
  expect(await gap()).toBeGreaterThanOrEqual(10);
  await page.locator('#history-food').fill('Yemek 1');
  await expect(page.getByText('2 günde bulundu.')).toBeVisible();
  const note = (await page.getByText('2 günde bulundu.').boundingBox())!;
  const field = (await page.locator('#history-food').boundingBox())!;
  const list = (await page.locator('#main ul.list').boundingBox())!;
  expect(note.y - field.y - field.height).toBeGreaterThanOrEqual(8);
  expect(list.y - note.y - note.height).toBeGreaterThanOrEqual(8);
  await page.goto('./#/ayarlar/yemekler');
  await expect(page.getByRole('searchbox', { name: 'Özel yemek ara' })).toBeVisible();
  expect(await gap()).toBeGreaterThanOrEqual(10);
});
