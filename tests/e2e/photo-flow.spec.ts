import { expect, test } from '@playwright/test';
import { heroNumber, startWithoutProfile } from './helpers';

// Model yerine sabit yanıt veren sahte worker: burada tanıma değil, ekran akışı sınanır.
// Gerçek modelin doğruluğu ve süresi: tests/e2e/vision.spec.ts ve docs/gorsel-model.md
test.use({ serviceWorkers: 'block' });
const WORKER = `onmessage = (e) => {
  if (e.data.type === 'init') postMessage({ type: 'ready', ms: 1 });
  if (e.data.type === 'classify') postMessage({ type: 'result', id: e.data.id, ms: 900, guesses: [
    { id: 'kuru-fasulye', score: 0.09 }, { id: 'pirinc-pilavi', score: 0.08 }, { id: 'nohut', score: 0.07 } ] });
};`;
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test('fotoğraftan kayda üç dokunuş; birden çok yemek seçilir, porsiyon düzeltilir', async ({ page }) => {
  await page.route('**/vision.worker-*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: WORKER }));
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('button', { name: /Modeli indir ve aç/ }).click();
  await expect(page.getByText('Özellik açık.')).toBeVisible();
  await page.goto('./#/');

  // 1: fotoğraf
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  const guesses = page.getByRole('group', { name: 'Olası yemekler' });
  await expect(guesses.getByRole('button')).toHaveCount(3);
  await expect(page.locator('.savebar .totals strong')).toHaveText('0 kcal'); // onaysız hiçbir şey eklenmez

  // 2: öneri
  await guesses.getByRole('button', { name: 'Kuru fasulye' }).click();
  await expect(page.locator('.selected-items')).toContainText('1 porsiyon (220 g), tipik porsiyon');
  await expect(page.locator('.savebar .totals strong')).toHaveText('242 kcal');

  // İsteğe bağlı: tabaktaki ikinci yemek, vazgeçme ve gram düzeltme
  const rice = guesses.getByRole('button', { name: 'Pirinç pilavı' });
  await rice.click();
  await expect(rice).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.savebar .totals strong')).toHaveText('497 kcal');
  await rice.click();
  await expect(page.locator('.savebar .totals strong')).toHaveText('242 kcal');
  await page.locator('.selected-items').getByRole('button', { name: /Porsiyonu düzenle/ }).click();
  await page.getByRole('dialog').getByText('Gram', { exact: true }).click();
  await page.getByRole('dialog').getByLabel('Miktar').fill('300');
  await page.getByRole('dialog').getByRole('button', { name: 'Porsiyonu güncelle' }).click();
  await expect(page.locator('.selected-items')).not.toContainText('tipik porsiyon');

  // 3: kaydet
  await page.locator('.savebar').getByRole('button', { name: 'Öğünü kaydet' }).click();
  await expect(heroNumber(page)).toContainText('330');
  await expect(page.locator('img.thumb')).toBeVisible();
});
