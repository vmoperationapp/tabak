import { expect, test } from '@playwright/test';
import { heroNumber, startWithoutProfile } from './helpers';

// Model yerine sabit yanıt veren sahte worker: burada tanıma değil, ekran akışı sınanır.
// Gerçek modelin doğruluğu ve süresi: tests/e2e/vision.spec.ts ve docs/gorsel-model.md
test.use({ serviceWorkers: 'block' });
const WORKER = `onmessage = (e) => {
  // Gerçek worker gibi indirmenin bittiğini önbelleğe yazar (src/lib/visionDownload.ts)
  if (e.data.type === 'init') caches.open('tabak-gorsel-siglip2').then((c) => Promise.all(['model.json', 'tabak-ayir-2.onnx'].map((f) => c.put('/sahte/' + f, new Response('{}'))))).then(() => postMessage({ type: 'ready', ms: 1 }));
  // Dokunulan yer kare ve küçük gelir: ona başka yanıt ver
  if (e.data.type === 'classify' && e.data.width === 70 && e.data.height === 70) postMessage({ type: 'result', id: e.data.id, ms: 900, guesses: [{ id: 'cacik', score: 0.09 }] });
  else if (e.data.type === 'classify') postMessage({ type: 'result', id: e.data.id, ms: 900, guesses: [
    { id: 'kuru-fasulye', score: 0.09 }, { id: 'pirinc-pilavi', score: 0.08 }, { id: 'nohut', score: 0.07 } ] });
};`;
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('sushi için adet uydurulmaz, işaretlenebilir ve 14 parça girilebilir', async ({ page }) => {
  await page.route(/vision\.worker[-.]/, r => r.fulfill({ contentType: 'text/javascript', body: WORKER.replace('kuru-fasulye','us-sushi') }));
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('button', { name: /^İndir \(/ }).click();
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  await page.goto('./#/');
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles('public/yemek/kuru-fasulye.webp');
  await page.getByRole('button', { name: /^Sushi/ }).click();
  const d = page.getByRole('dialog');
  const count = d.getByLabel('Kaç parça yedin?');
  await expect(count).toHaveValue('');
  const submit = d.getByRole('button', { name: 'Öğüne ekle' });
  await expect(submit).toBeDisabled();
  const picture = d.getByLabel('Fotoğrafta parça işaretle');
  for (const y of [35, 80]) {
    await d.getByRole('button', { name: 'Düz sırayı say' }).click();
    for (const x of [18, 38, 138]) await picture.click({ position: { x, y } });
  }
  await expect(count).toHaveValue('14');
  await d.getByText('İşaretleri temizle').click();
  await expect(submit).toBeDisabled();
  await picture.click({ position: { x: 30, y: 30 } });
  await picture.click({ position: { x: 80, y: 30 } });
  await expect(count).toHaveValue('2');
  await d.getByText('Son işareti kaldır').click();
  await expect(count).toHaveValue('1');
  await count.fill('14');
  await expect(d.getByRole('status')).toContainText('420 g');
  await d.getByRole('combobox').selectOption('fdc-2708969');
  await expect(d.getByRole('status')).toContainText('490 g');
  await submit.click();
  await expect(page.locator('.selected-items')).toContainText('14 parça (490 g)');
  await page.locator('.savebar').getByRole('button', { name: 'Öğünü kaydet' }).click();
  await expect(page.locator('main')).toContainText('Somonlu nigiri');
});

test('fotoğraftan kayda üç dokunuş; birden çok yemek seçilir, porsiyon düzeltilir', async ({ page }) => {
  await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body: WORKER }));
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('button', { name: /^İndir \(/ }).click();
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  await page.goto('./#/');

  // 1: fotoğraf
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  const guesses = page.getByRole('group', { name: 'Olası yemekler' });
  await expect(guesses.getByRole('button')).toHaveCount(3);
  await expect(page.locator('.savebar .totals strong')).toHaveText('0 kcal'); // onaysız hiçbir şey eklenmez

  // 2: öneri
  await guesses.getByRole('button', { name: 'Kuru fasulye' }).click();
  await expect(page.locator('.selected-items')).toContainText('yaklaşık 1 porsiyon (220 g)');
  await expect(page.locator('.savebar .totals strong')).toHaveText('242 kcal');

  // Miktar tahmindir: olası aralık yazılır, tek dokunuşla küçülür ya da büyür
  await expect(page.locator('.savebar .range')).toHaveText('tahmini, 120–330 arası olabilir');
  const sizes = page.getByRole('group', { name: /^Kuru fasulye.*: tabaktaki miktar$/ });
  await sizes.getByRole('button', { name: 'Bol' }).click();
  await expect(page.locator('.selected-items')).toContainText('1,5 porsiyon (330 g)');
  await expect(page.locator('.savebar .totals strong')).toHaveText('363 kcal');
  await sizes.getByRole('button', { name: 'Orta' }).click();
  await expect(page.locator('.savebar .totals strong')).toHaveText('242 kcal');
  await expect(page.locator('.savebar .range')).toHaveText('tahmini, 180–300 arası olabilir');

  // İsteğe bağlı: tabaktaki ikinci yemek, vazgeçme ve gram düzeltme
  const rice = guesses.getByRole('button', { name: 'Pirinç pilavı' });
  await rice.click();
  await expect(rice).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.savebar .totals strong')).toHaveText('497 kcal');
  await rice.click();
  await expect(page.locator('.savebar .totals strong')).toHaveText('242 kcal');
  await page.locator('.selected-items').getByRole('button', { name: /Porsiyonu düzenle/ }).click();
  await page.getByRole('dialog').getByText('Gram', { exact: true }).click();
  await page.getByLabel('Boş tabak ağırlığını çıkar').check();
  await page.locator('[name=gross]').fill('480,5');
  await page.locator('[name=tare]').fill('500');
  await page.getByRole('dialog').getByRole('button', { name: 'Porsiyonu güncelle' }).click();
  await expect(page.getByText('Dolu tabak boş tabaktan ağır olmalı.')).toBeVisible();
  await page.locator('[name=tare]').fill('180,5');
  await expect(page.getByText('Net miktar: 300 g')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Porsiyonu güncelle' }).click();
  await expect(page.locator('.selected-items')).not.toContainText('yaklaşık');

  // 3: kaydet
  await page.locator('.savebar').getByRole('button', { name: 'Öğünü kaydet' }).click();
  await expect(heroNumber(page)).toContainText('330');
  await expect(page.locator('img.thumb')).toBeVisible();
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: PIXEL });
  await guesses.getByRole('button', { name: 'Kuru fasulye' }).click();
  await page.getByRole('button', { name: 'Önceki miktarı kullan: 300 g' }).click();
  await expect(page.locator('.savebar .totals strong')).toHaveText('330 kcal');
  await sizes.getByRole('button', { name: 'Orta' }).click();
  await expect(page.locator('.savebar .totals strong')).toHaveText('242 kcal');
});

test('tabaktaki yiyeceğe dokununca yalnız orası incelenir; önceki seçim korunur', async ({ page }) => {
  await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body: WORKER }));
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('button', { name: /^İndir \(/ }).click();
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  await page.goto('./#/');
  // 200×400 dikey fotoğraf: önizlemede kırpılan yerlere de dokunulabilmeli
  const tall = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 400;
    c.getContext('2d')!.fillRect(0, 0, 200, 400);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from(tall, 'base64') });
  const guesses = page.getByRole('group', { name: 'Olası yemekler' });
  await guesses.getByRole('button', { name: 'Kuru fasulye' }).click();

  await page.getByRole('button', { name: 'Fotoğrafa dokunarak seç' }).click();
  await expect(page.getByText('Yukarıdaki fotoğrafta bir yiyeceğin ortasına dokunun.')).toBeVisible();
  const layer = page.getByRole('button', { name: 'Fotoğraf: tanınacak yiyeceğe dokunun' });
  const box = (await layer.boundingBox())!;
  expect(box.height / box.width).toBeCloseTo(2, 1);
  // Köşedeki yiyeceğe de dokunulabilir: orada "Fotoğrafı kaldır" düğmesi durmaz
  await expect(page.getByRole('button', { name: 'Fotoğrafı kaldır' })).toHaveCount(0);
  await layer.click({ position: { x: box.width - 30, y: 30 } });
  await expect(page.getByRole('heading', { name: 'Dokunduğunuz yerde görünenler' })).toBeVisible();
  await layer.click({ position: { x: box.width * 0.5, y: box.height * 0.75 } });
  await expect(page.getByRole('heading', { name: 'Dokunduğunuz yerde görünenler' })).toBeVisible();
  await expect(guesses.getByRole('button')).toHaveText([/^Cacık/]);
  const spot = (await page.locator('.spot').boundingBox())!;
  const now = (await layer.boundingBox())!;
  expect((spot.y + spot.height / 2 - now.y) / now.height).toBeCloseTo(0.75, 1);
  await guesses.getByRole('button', { name: 'Cacık' }).click();
  await expect(page.locator('.selected-items')).toContainText('Kuru fasulye');
  await expect(page.locator('.selected-items')).toContainText('Cacık');

  // Başka bir yere dokunulduğu anda önceki yerin önerileri ekrandan kalkar; yoksa o anda dokunan yanlış yemeği ekler
  const stale = await layer.evaluate(async (el: HTMLElement) => {
    el.click();
    await new Promise<void>((r) => queueMicrotask(r));
    return { spot: document.querySelector<HTMLElement>('.spot')!.style.top, guesses: document.querySelectorAll('[role=group][aria-label="Olası yemekler"] button').length };
  });
  expect(parseFloat(stale.spot)).toBeLessThan(50); // çerçeve yeni yere geçti
  expect(stale.guesses).toBe(0);
  await expect(guesses.getByRole('button')).toHaveText([/^Cacık/]);

  await page.getByRole('button', { name: 'Bütün fotoğrafa dön' }).click();
  await expect(guesses.getByRole('button')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'Fotoğrafı kaldır' })).toBeVisible();
});

test('tabakta ayrı ayrı görünen yiyecekler numarayla gösterilir; dokunmadan hiçbiri eklenmez', async ({ page }) => {
  // Bütün fotoğraf istenince iki ayrı yiyecek ve yerleri de gelir
  const body = WORKER.replaceAll("ms: 900, guesses: [\n", "ms: 900, parts: e.data.parts ? [{ id: 'cacik', x: 0.25, y: 0.5 }, { id: 'kuru-fasulye', x: 0.75, y: 0.5 }] : [], guesses: [\n");
  await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body }));
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('button', { name: /^İndir \(/ }).click();
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  await page.goto('./#/');
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });

  const parts = page.getByRole('group', { name: 'Tabakta ayrı ayrı görünenler' });
  await expect(parts.getByRole('button')).toHaveText([/Cacık/, /Kuru fasulye/]);
  await expect(page.locator('.part-pin')).toHaveText(['1', '2']);
  await expect(page.getByText('Başka öneriler')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button')).toHaveText([/Pirinç pilavı/, /Nohut/]);
  await expect(page.locator('.savebar .totals strong')).toHaveText('0 kcal');

  await parts.getByRole('button', { name: 'Kuru fasulye' }).click();
  await expect(page.locator('.selected-items')).toContainText('yaklaşık');
  await expect(page.locator('.savebar .totals strong')).toHaveText('242 kcal');
});

test('model cihazda yoksa sormadan indirilmez; indirince aynı fotoğraf incelenir', async ({ page }) => {
  await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body: WORKER }));
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('button', { name: /^İndir \(/ }).click();
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  // Eski sürümde özelliği açmış kişi: ayar açık, yeni model yok
  await page.evaluate(() => caches.delete('tabak-gorsel-siglip2'));
  await page.goto('./');
  await page.reload();
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  const get = page.getByRole('button', { name: /^İndir \(/ });
  await expect(get).toBeVisible();
  await expect(page.getByRole('group', { name: 'Olası yemekler' })).toHaveCount(0);
  await get.click();
  await expect(page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button')).toHaveCount(3);
});

test('eski sürümden gelen kişiye yalnız eksik olan küçük dosya sorulur', async ({ page }) => {
  await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body: WORKER }));
  await startWithoutProfile(page);
  // Eski sürümden kalan durum: özellik açık, önbellekte ana model var ama ayırıcı yok. Sayfa yenilenmez: Playwright'ın WebKit'i service
  // worker kapalıyken önbelleği yenilemede boşaltıyor.
  await page.evaluate(async () => {
    await (await caches.open('tabak-gorsel-siglip2')).put('/sahte/model.json', new Response('{}'));
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('tabak');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction('settings', 'readwrite');
        tx.objectStore('settings').put({ key: 'visionEnabled', value: true });
        tx.objectStore('settings').put({ key: 'cloudCardClosed', value: true }); // internette inceleme soruldu, istenmedi
        tx.oncomplete = () => (open.result.close(), resolve());
      };
    });
  });
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  const get = page.getByRole('button', { name: /^İndir \(yaklaşık \d{1,2} MB\)/ });
  await get.click();
  await expect(page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button')).toHaveCount(3);
});

test('emin olunmayan yiyecekte ad iddia edilmez, numarasıyla sorulur', async ({ page }) => {
  const outline = 'M100 300L400 300L400 700L100 700Z';
  const body = WORKER.replaceAll("ms: 900, guesses: [\n", `ms: 900, parts: e.data.parts ? [{ id: 'pirinc-pilavi', x: 0.75, y: 0.5, outline: '${outline}' }, { id: 'cacik', choices: ['cacik', 'yogurt', 'ayran'], x: 0.25, y: 0.5, outline: '${outline}' }] : [], guesses: [\n`);
  await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body }));
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('button', { name: /^İndir \(/ }).click();
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  await page.goto('./#/');
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  const ask = page.getByRole('group', { name: '2 numaralı yiyecek hangisi?' });
  await expect(ask.getByRole('button')).toHaveText([/Cacık/, /Yoğurt/, /Ayran/]);
  await expect(page.locator('.part-lines path')).toHaveCount(2);
  // Tek yemek de parçalanmış olabilir: bütün fotoğrafın ilk tahmini katlanmadan görünür
  await expect(page.getByRole('group', { name: 'Hepsi tek yemekse' }).getByRole('button')).toHaveText([/Kuru fasulye/]);
  await ask.getByRole('button', { name: 'Ayran' }).click();
  await expect(page.locator('.selected-items')).toContainText('Ayran');
  await expect(page.locator('.part-pin.on')).toHaveText(['2']);
  await expect(page.locator('.part-lines path.on')).toHaveCount(1);
});

test('fotoğrafta ayırt edilemeyen yemekler tek satırda, türü seçilerek eklenir', async ({ page }) => {
  const body = WORKER.replace("{ id: 'nohut', score: 0.07 }", "{ id: 'et-doner-durum', score: 0.07, twins: ['tavuk-doner-durum'] }");
  await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body }));
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('button', { name: /^İndir \(/ }).click();
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  await page.goto('./#/');
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  await expect(page.locator('.guess')).toHaveCount(3);
  const twin = page.locator('.twins').getByRole('button', { name: /Tavuk döner dürüm/ });
  await twin.click();
  await expect(twin).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.selected-items')).toContainText('Tavuk döner dürüm');
  await expect(page.locator('.selected-items')).not.toContainText('Et döner dürüm');
});

test('Etiket düğmesi yiyecek adayı sayılmaz ve kendiliğinden okuma başlatmaz', async ({ page }) => {
  let requests = 0;
  await page.route(/ocr\.worker|det\.onnx|rec\.onnx/, route => {
    requests++;
    return route.abort();
  });
  const outline = 'M100 300L400 300L400 700L100 700Z';
  const body = WORKER.replaceAll("ms: 900, guesses: [\n", `ms: 900, parts: e.data.parts ? [{ id: 'pirinc-pilavi', x: 0.75, y: 0.5, outline: '${outline}' }, { id: 'kola', choices: ['kola', 'sut', 'ayran'], x: 0.25, y: 0.5, outline: '${outline}' }] : [], guesses: [\n`);
  await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body }));
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('button', { name: /^İndir \(/ }).click();
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  await page.goto('./#/');
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  const ask = page.getByRole('group', { name: '2 numaralı yiyecek hangisi?' });
  await expect(ask.getByRole('button', {name:'İçecek etiketini oku'})).toBeVisible();
  await expect(ask.locator('.chip[aria-pressed]')).toHaveCount(3);
  await ask.getByRole('button', {name:'Ayran'}).click();
  await expect(page.locator('.selected-items')).toContainText('Ayran');
  expect(requests).toBe(0);
});
