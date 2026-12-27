import { expect, test, type Page } from '@playwright/test';
import { createProfile, startWithoutProfile } from './helpers';

// Sahte worker: indirme ekranı ve akışı sınanır. İlerlemeyi hemen bildirir, "bitti" iletisini test izin verince yollar.
test.use({ serviceWorkers: 'block' });
const WORKER = `
const done = new BroadcastChannel('test-indirme');
onmessage = (e) => {
  if (e.data.type === 'init') {
    postMessage({ type: 'progress', loaded: 30e6, total: 121e6 });
    done.onmessage = async () => {
      done.onmessage = null;
      done.postMessage('alindi');
      const c = await caches.open('tabak-gorsel-siglip2');
      for (const f of ['model.json', 'tabak-ayir-1.onnx']) await c.put('/sahte/' + f, new Response('{}'));
      postMessage({ type: 'ready', ms: 1 });
    };
  }
  if (e.data.type === 'classify') postMessage({ type: 'result', id: e.data.id, ms: 9, guesses: [{ id: 'cacik', score: 0.09 }, { id: 'nohut', score: 0.08 }] });
};`;
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const fakeWorker = (page: Page) => page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body: WORKER }));
// Worker'ın kanalı tarayıcıya geç kaydolabilir; ileti alındı yanıtı gelene kadar yinelenir
const finish = (page: Page) => page.evaluate(() => new Promise<void>((ok) => {
  const c = new BroadcastChannel('test-indirme');
  const again = setInterval(() => c.postMessage('bitir'), 50);
  c.onmessage = () => (clearInterval(again), c.close(), ok());
}));
const get = (page: Page) => page.getByRole('button', { name: /^İndir \(yaklaşık 121 MB\)/ });
const progress = (page: Page) => page.getByRole('progressbar', { name: 'İlerleme' });

test('kısa telefonda karşılamanın bütün düğmeleri kaydırmadan görünür; dokunmadan hiçbir dosya inmez', async ({ page }) => {
  const heavy: string[] = [];
  page.on('request', (r) => /\/(models|ort|ocr)\//.test(r.url()) && heavy.push(r.url()));
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('./');
  for (const b of [
    page.getByRole('link', { name: 'Profil oluştur' }),
    page.getByRole('button', { name: 'Profilsiz başla' }),
    get(page),
    page.getByRole('button', { name: 'Use in English' }),
    page.getByRole('link', { name: 'Tabak’taki kayıtlarımı getir' }),
  ]) await expect(b).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  expect(heavy).toEqual([]);
});

test('karşılama açılırken düğmeler yer değiştirmez', async ({ page }) => {
  await page.addInitScript(() => {
    const seen: number[] = ((window as unknown as { seen: number[] }).seen = []);
    const look = () => {
      const b = [...document.querySelectorAll('.welcome button')].find((x) => x.textContent === 'Profilsiz başla');
      if (b) seen.push(Math.round(b.getBoundingClientRect().top));
      requestAnimationFrame(look);
    };
    look();
  });
  await page.goto('./');
  await expect(page.getByRole('button', { name: /^İndir/ })).toBeVisible();
  await page.waitForTimeout(800);
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
  // Yazı tipi yerleşirken bir iki piksel oynayabilir; kartın gelişi düğmeyi 70 px kaydırıyordu
  expect(Math.max(...seen) - Math.min(...seen)).toBeLessThanOrEqual(2);
});

test('karşılamada başlayan indirme ekran değişince sürer, bitince kart kalkar ve fotoğraf hemen incelenir', async ({ page }) => {
  await fakeWorker(page);
  await page.goto('./');
  await get(page).click();
  await expect(progress(page)).toHaveAttribute('aria-valuetext', '30 / 121 MB');
  await page.getByRole('button', { name: 'Profilsiz başla' }).click();
  // Aynı indirme Bugün'de ve Ayarlar'da da görünür
  await expect(page.locator('.ai-today').getByText('30 / 121 MB')).toBeVisible();
  await page.evaluate(() => (location.hash = '#/ayarlar/gorsel'));
  await expect(progress(page)).toHaveAttribute('aria-valuetext', '30 / 121 MB');
  await page.evaluate(() => (location.hash = '#/gecmis'));
  await finish(page);
  await expect(page.getByText('Yapay zekâ hazır.')).toBeVisible();
  await page.evaluate(() => (location.hash = '#/'));
  await expect(page.locator('.add-next')).toBeVisible();
  await expect(page.locator('.ai-card')).toHaveCount(0);
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  await expect(page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button')).toHaveCount(2);
});

test('indirme durdurulur ve yeniden başlar; "Şimdi değil" kartı kalıcı kapatır', async ({ page }) => {
  await fakeWorker(page);
  await startWithoutProfile(page);
  await get(page).click();
  await page.getByRole('button', { name: 'Durdur' }).click();
  await expect(progress(page)).toHaveCount(0);
  await get(page).click();
  await expect(progress(page)).toBeVisible();
  await page.getByRole('button', { name: 'Durdur' }).click();
  await page.getByRole('button', { name: 'Şimdi değil' }).click();
  await expect(page.locator('.ai-card')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.add-next')).toBeVisible();
  await expect(page.locator('.ai-card')).toHaveCount(0);
  // Ayarlar'dan yine açılabilir; kapatınca dosyalar silinir
  await page.goto('./#/ayarlar/gorsel');
  await get(page).click();
  await expect(progress(page)).toBeVisible();
  await finish(page);
  await page.getByRole('button', { name: 'Kapat ve sil' }).click();
  await expect(get(page)).toBeVisible();
  expect(await page.evaluate(async () => (await (await caches.open('tabak-gorsel-siglip2')).keys()).length)).toBe(0);
});

test('fotoğraf önerisinde alerjen uyarısı görünür', async ({ page }) => {
  await fakeWorker(page);
  await createProfile(page, { sex: 'Kadın', age: '35', height: '165', weight: '68' });
  await page.goto('./#/ayarlar/tercihler');
  await page.getByText('Süt', { exact: false }).first().click();
  await page.getByRole('button', { name: 'Tercihleri kaydet' }).click();
  await expect(page).not.toHaveURL(/tercihler/); // kayıt bitince kendisi döner
  await page.goto('./#/ayarlar/gorsel');
  await get(page).click();
  await expect(progress(page)).toBeVisible();
  await finish(page);
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  await page.goto('./#/');
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  const list = page.getByRole('group', { name: 'Olası yemekler' });
  await expect(list.getByRole('button', { name: /Cacık/ })).toContainText('İçerir ya da içerebilir: Süt');
  await expect(list.getByRole('button', { name: /Nohut/ })).not.toContainText('İçerir');
});

test('kısa telefonda ana düğme sekme çubuğunun üstündedir; öğün satırında ad ve kalori okunur', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await createProfile(page, { sex: 'Kadın', age: '35', height: '165', weight: '68' });
  const cta = (await page.locator('.add-next a').boundingBox())!;
  const camera = (await page.locator('.camera-btn').boundingBox())!;
  expect(cta.y + cta.height).toBeLessThanOrEqual(camera.y + 4);

  await page.evaluate(async () => {
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const item = (foodId: string, name: string) => ({ uid: foodId, foodId, name, measure: 'g', quantity: 100, grams: 100, per100: { kcal: 100, protein: 5, carb: 10, fat: 4 } });
    const items = [item('kuru-fasulye', 'Kuru fasulye'), item('pirinc-pilavi', 'Pirinç pilavı'), item('cacik', 'Cacık')];
    await new Promise<void>((ok) => {
      const open = indexedDB.open('tabak');
      open.onsuccess = () => {
        const tx = open.result.transaction('meals', 'readwrite');
        for (const id of ['a', 'b']) tx.objectStore('meals').put({ id, date, time: '12:30', type: 'ogle', items, createdAt: 1, updatedAt: 1 });
        tx.oncomplete = () => (open.result.close(), ok());
      };
    });
  });
  await page.reload();
  const row = page.locator('.meal-card a.list-row').first();
  await expect(row).toContainText('300 kcal');
  expect((await row.locator('.grow').boundingBox())!.width).toBeGreaterThan(120);
  await expect(row.locator('.dish:visible')).toHaveCount(2);

  // Hedef aşılınca çıkan not düğmeyi aşağı itmez
  await page.evaluate(
    () =>
      new Promise<void>((ok) => {
        const open = indexedDB.open('tabak');
        open.onsuccess = () => {
          const tx = open.result.transaction('meals', 'readwrite');
          const meals = tx.objectStore('meals');
          const get = meals.get('a');
          get.onsuccess = () => meals.put({ ...get.result, items: get.result.items.map((i: object) => ({ ...i, grams: 1500, quantity: 1500 })) });
          tx.oncomplete = () => (open.result.close(), ok());
        };
      }),
  );
  await page.reload();
  await expect(page.getByText('Hedefin üzerinde')).toBeVisible();
  await expect(page.getByText(/Öğün atlamanız ya da telafi etmeniz gerekmez/)).toBeVisible();
  const after = (await page.locator('.add-next a').boundingBox())!;
  expect(after.y + after.height).toBeLessThanOrEqual(camera.y + 4);
});

test('etiket okuma dosyaları inerken sayı görünür ve vazgeçilebilir', async ({ page }) => {
  await page.route('**/ocr/ppocr-1/*.onnx', () => {}); // hiç yanıt gelmez
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('checkbox', { name: /Besin etiketini oku/ }).click();
  await page.goto('./#/ekle');
  await page.getByLabel('Yemek ara').fill('zzz bisküvi');
  await page.getByRole('button', { name: 'Özel yemek ekle' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Galeriden besin etiketi fotoğrafı seç').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  // Çalıştırıcı modelleri beklemeden iner
  await expect(dialog.getByText('Okuma dosyaları iniyor, 4 / 8 MB')).toBeVisible();
  await dialog.getByRole('button', { name: 'Vazgeç' }).first().click();
  await expect(progress(page)).toHaveCount(0);
  await expect(dialog.getByLabel('Galeriden besin etiketi fotoğrafı seç')).toBeEnabled();
});
