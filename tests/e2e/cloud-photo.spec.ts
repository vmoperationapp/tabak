import { expect, test, type Page } from '@playwright/test';
import { rows, start } from './denetim-yardim';

// Fotoğrafı internette inceleme: uç yerine sabit yanıt. Ucun kendisi tests/unit/cloudphoto.test.ts ve docs/hibrit-mimari.md'dedir.
test.use({ serviceWorkers: 'block' });
const PHOTO = 'public/yemek/kuru-fasulye.webp';
const FOODS = [
  { id: 'kuru-fasulye', grams: 250, sure: true },
  { id: 'siyah-zeytin', grams: 20, sure: true },
  { name: 'haşlanmış havuç', grams: 80, sure: true, kcal: 28, protein: 0.6, carb: 6, fat: 0.1 },
];

/** Uca gelen istekler; `reply` verilmezse üç yiyecek döner */
async function endpoint(page: Page, reply: { status?: number; json: unknown } = { json: { foods: FOODS } }) {
  const sent: { body: Buffer; url: string; headers: Record<string, string> }[] = [];
  await page.route('**/api/foto*', async (r) => {
    sent.push({ body: r.request().postDataBuffer() ?? Buffer.alloc(0), url: r.request().url(), headers: await r.request().allHeaders() });
    await r.fulfill(reply);
  });
  return sent;
}
const cloudOn = { settings: [{ key: 'onboarded', value: true }, { key: 'cloudPhoto', value: true }] };
const list = (page: Page) => page.getByRole('group', { name: 'Tabakta ayrı ayrı görünenler' });
const pick = (page: Page) => page.getByLabel('Galeriden fotoğraf seç').setInputFiles(PHOTO);

test('izin verilmeden gönderilmez; izinle bulunur, hepsi tek dokunuşla eklenir ve kaydedilir', async ({ page }) => {
  const sent = await endpoint(page);
  await start(page, '/ekle');
  await pick(page);
  await page.getByRole('button', { name: 'Hemen aç' }).click();
  const ask = page.getByRole('dialog', { name: 'Fotoğraf internette incelensin mi?' });
  await expect(ask).toContainText('Cloudflare’e gönderilir');
  await ask.getByRole('button', { name: 'Vazgeç' }).click();
  expect(sent).toHaveLength(0);

  await page.getByRole('button', { name: 'Hemen aç' }).click();
  await ask.getByRole('button', { name: 'İzin ver' }).click();
  await expect(list(page).getByRole('button')).toHaveCount(3);
  await expect(page.locator('.savebar .totals strong')).toHaveText('0 kcal'); // onaysız hiçbir şey eklenmez
  // Zeytin için adet sorulmaz: miktar fotoğraftan tahmin edildi
  await expect(list(page)).toContainText('yaklaşık 20 g');

  await page.getByRole('button', { name: 'Hepsini ekle' }).click();
  await expect(page.locator('.selected-items .item')).toHaveCount(3);
  await expect(page.locator('.selected-items')).toContainText('yaklaşık 250 g');
  await expect(page.locator('.savebar .range')).toContainText('tahmini');
  await expect(page.getByRole('button', { name: /ekle$/ }).filter({ hasText: /Hepsini|Kalanları/ })).toHaveCount(0);
  await list(page).getByRole('button', { name: /Haşlanmış havuç/ }).click();
  await expect(page.locator('.selected-items .item')).toHaveCount(2);
  await page.getByRole('button', { name: 'Kalanları ekle' }).click();
  await page.locator('.savebar').getByRole('button', { name: 'Öğünü kaydet' }).click();
  await expect(page.locator('main')).toContainText('Haşlanmış havuç');

  // Giden yalnız küçültülmüş JPEG'dir; konum gibi ek bilgi taşımaz
  expect(sent).toHaveLength(1);
  expect(sent[0].url).toMatch(/\/api\/foto\?dil=tr$/);
  expect(sent[0].headers.cookie).toBeUndefined();
  expect(sent[0].headers.origin).toBe(new URL(page.url()).origin); // uç yabancı ya da boş adresi reddeder
  if (sent[0].body.length) {
    expect(sent[0].body.subarray(0, 2).toString('hex')).toBe('ffd8');
    expect(sent[0].body.includes('Exif')).toBe(false);
  }

  // Kayıtlı öğünü açmak fotoğrafı yeniden göndermez
  await page.getByRole('link', { name: /Kuru fasulye/ }).first().click();
  await expect(page.locator('.selected-items .item')).toHaveCount(3);
  await expect(page.getByAltText('Öğün fotoğrafı önizlemesi')).toBeVisible();
  await page.waitForTimeout(500);
  expect(sent).toHaveLength(1);
});

test('yalnız fotoğrafla kaydedilen öğünde kişi isteyince incelenir; listede olmayan yiyecek favoriye eklenince saklanır', async ({ page }) => {
  const sent = await endpoint(page);
  await start(page, '/ekle');
  await pick(page);
  await page.locator('.savebar').getByRole('button', { name: 'Yalnız fotoğrafı kaydet' }).click();
  await expect(page.locator('.savebar')).toBeHidden();
  const open = () => page.locator('main a[href^="#/ogun/"]').first().click();
  await open();
  // İzin verilen karttan hemen incelenir
  await page.getByRole('button', { name: 'Hemen aç' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'İzin ver' }).click();
  await expect(list(page).getByRole('button')).toHaveCount(3);
  expect(sent).toHaveLength(1);
  // Yeniden açılınca kendiliğinden gitmez
  await page.getByRole('button', { name: 'Geri' }).click();
  await open();
  await expect(page.getByRole('button', { name: 'Yemekleri bul' })).toBeVisible();
  await page.waitForTimeout(400);
  expect(sent).toHaveLength(1);
  await page.getByRole('button', { name: 'Yemekleri bul' }).press('Enter');
  await expect(list(page).getByRole('button')).toHaveCount(3);
  expect(sent).toHaveLength(2);

  await list(page).getByRole('button', { name: /Haşlanmış havuç/ }).click();
  await page.locator('.selected-items .item').getByRole('button', { name: /Haşlanmış havuç/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Favorilere ekle' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Favorilerden çıkar' })).toBeVisible();
  const kept = await rows(page, 'foods');
  expect(kept.map((f) => [f.id, f.source])).toEqual([['ai-haşlanmış-havuç', 'ozel']]);
});

test('hak bitince söylenir, telefondaki model açıksa ona geçilir', async ({ page }) => {
  const sent = await endpoint(page, { status: 429, json: { error: 'hak' } });
  await start(page, '/ekle', cloudOn);
  await pick(page);
  await expect(page.getByText('Bugünkü inceleme hakkı doldu. Yemeği aşağıdan arayın.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Yeniden dene' })).toHaveCount(0);
  expect(sent).toHaveLength(1);

  await start(page, '/ekle', { settings: [...cloudOn.settings, { key: 'visionEnabled', value: true }] });
  await pick(page);
  // Modelin dosyaları bu testte inmedi; onun ekranı açıldıysa geçiş olmuştur
  await expect(page.getByText('Yapay zekânın dosyaları eksik.')).toBeVisible();
  // Kişi sonucun hangi yapay zekâdan geldiğini bilir
  await expect(page.getByText('Bugünkü inceleme hakkı doldu, telefondaki yapay zekâ baktı.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Yeniden dene' })).toHaveCount(0);
  expect(sent).toHaveLength(2);
});

const both = { settings: [...cloudOn.settings, { key: 'visionEnabled', value: true }] };
const phoneOnly = { settings: [{ key: 'onboarded', value: true }, { key: 'visionEnabled', value: true }] };

test('telefondaki model açıkken ilk fotoğrafta internette inceleme sorulur; izin verilince hep o bakar', async ({ page }) => {
  const sent = await endpoint(page);
  await start(page, '/ekle', phoneOnly);
  await pick(page);
  const ask = page.getByRole('dialog', { name: 'Fotoğraf internette incelensin mi?' });
  await expect(ask).toBeVisible();
  // Yanıt beklenirken daha az isabetli olan kendiliğinden bakmaz, fotoğraf da gitmez
  await page.waitForTimeout(400);
  await expect(page.getByText('Yapay zekânın dosyaları eksik.')).toHaveCount(0);
  expect(sent).toHaveLength(0);
  await ask.getByRole('button', { name: 'İzin ver' }).click();
  await expect(list(page).getByRole('button')).toHaveCount(3);
  await page.locator('.savebar').getByRole('button', { name: 'Yalnız fotoğrafı kaydet' }).click();
  await expect(page.locator('.savebar')).toBeHidden();
  await page.goto('./#/ekle');
  await pick(page);
  await expect(list(page).getByRole('button')).toHaveCount(3);
  await expect(ask).toHaveCount(0);
  expect(sent).toHaveLength(2);
});

test('sorulunca istemeyene yeniden sorulmaz, düğmesi fotoğrafın yanında kalır', async ({ page }) => {
  const sent = await endpoint(page);
  await start(page, '/ekle', phoneOnly);
  await pick(page);
  const ask = page.getByRole('dialog', { name: 'Fotoğraf internette incelensin mi?' });
  await ask.getByRole('button', { name: 'Şimdi değil' }).click();
  await expect(page.getByText('Yapay zekânın dosyaları eksik.')).toBeVisible();
  await expect(ask).toHaveCount(0);
  expect(sent).toHaveLength(0);
  await page.getByRole('button', { name: 'İnternette incele' }).click();
  expect(sent).toHaveLength(0);
  await ask.getByRole('button', { name: 'İzin ver' }).click();
  await expect(list(page).getByRole('button')).toHaveCount(3);
  await expect(page.getByRole('button', { name: 'İnternette incele' })).toHaveCount(0);
  expect(sent).toHaveLength(1);
});

test('internette incelenemezse nedeni yazar ve yeniden denenir; kayıtlı fotoğrafa telefondaki model kendiliğinden bakmaz', async ({ page }) => {
  await endpoint(page, { status: 502, json: { error: 'model' } });
  await start(page, '/ekle', both);
  await pick(page);
  await expect(page.getByText('İnternette incelenemedi, telefondaki yapay zekâ baktı.')).toBeVisible();
  await page.unroute('**/api/foto*');
  const sent = await endpoint(page);
  await page.getByRole('button', { name: 'Yeniden dene' }).click();
  await expect(list(page).getByRole('button')).toHaveCount(3);

  await page.locator('.savebar').getByRole('button', { name: 'Yalnız fotoğrafı kaydet' }).click();
  await page.locator('main a[href^="#/ogun/"]').first().click();
  await expect(page.getByRole('button', { name: 'Yemekleri bul' })).toBeVisible();
  await expect(page.getByText('Yapay zekânın dosyaları eksik.')).toHaveCount(0);
  expect(sent).toHaveLength(1);
  await page.getByRole('button', { name: 'Yemekleri bul' }).click();
  await expect(list(page).getByRole('button')).toHaveCount(3);
});

test('hata olunca yeniden denenir; yemek yoksa uydurulmaz', async ({ page }) => {
  await endpoint(page, { status: 502, json: { error: 'model' } });
  await start(page, '/ekle', cloudOn);
  await pick(page);
  await expect(page.getByText('Fotoğraf incelenemedi. Yemeği aşağıdan arayın.')).toBeVisible();
  await page.unroute('**/api/foto*');
  await endpoint(page, { json: { foods: [] } });
  await page.getByRole('button', { name: 'Yeniden dene' }).click();
  await expect(page.getByText('Yemek tanınamadı. Aşağıdan arayın.')).toBeVisible();
});

test('Ayarlar’dan açılır ve kapanır; telefondaki modeli kullanana Bugün’de bir kez sorulur', async ({ page }) => {
  const sent = await endpoint(page);
  await start(page, '/', { settings: [{ key: 'onboarded', value: true }, { key: 'visionEnabled', value: true }] });
  const card = page.getByRole('region', { name: 'Yapay zekâ' });
  await expect(card).toContainText('daha iyi tanıyor');
  await card.getByRole('button', { name: 'Şimdi değil' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(card).toHaveCount(0);

  await page.goto('./#/ayarlar/gorsel');
  const box = page.getByRole('checkbox', { name: /Fotoğrafı internette incele/ });
  await expect(box).not.toBeChecked();
  await box.click();
  await expect(box).toBeChecked();
  await page.reload();
  await expect(box).toBeChecked();
  await box.click();
  await expect(box).not.toBeChecked();
  await page.goto('./#/ekle');
  await pick(page);
  await page.waitForTimeout(500);
  expect(sent).toHaveLength(0);
});
