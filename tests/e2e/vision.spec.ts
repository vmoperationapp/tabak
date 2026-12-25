import { expect, test } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { USDA_BY_ID } from '../../src/data/usda';
import { openAddMeal, startWithoutProfile } from './helpers';

// İsteğe bağlı ölçüm: gerçek model, uygulamanın gerçek yolu (galeri → 1024 px JPEG → worker → öneri).
// Yerel fotoğraflar (eval/photos) depoda yoktur. Çalıştırma: VISION_E2E=1 npx playwright test vision
// Süre ölçerken --workers=1 kullanın. Chromium'un işlemci yavaşlatması (setCPUThrottlingRate) modelin
// çalıştığı worker'ı ETKİLEMEZ (×20'de süre aynı kaldı); telefon hızı ancak gerçek telefonda ölçülür.
const DIR = 'eval/photos';
const CHUNKS = Number(process.env.VISION_CHUNKS ?? 4);
const EXCLUDE = new Set<string>(JSON.parse(readFileSync('scripts/eval-exclude.json', 'utf8')).dosyalar);
// VISION_NEW=1: yalnız scripts/eval-set.json'da olmayan (henüz ölçülmemiş) görseller
const SKIP = new Set<string>(process.env.VISION_NEW ? Object.keys(JSON.parse(readFileSync('scripts/eval-set.json', 'utf8')).gorseller) : []);
const PHOTOS = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.jpg') && !EXCLUDE.has(f) && !SKIP.has(f)).sort() : [];
// Node betiklerinin indirdiği model kopyası varsa ağdan yeniden indirme
const CACHE = 'node_modules/@huggingface/transformers/.cache';

test.use({ serviceWorkers: 'block' });
test.skip(!process.env.VISION_E2E, 'VISION_E2E=1 ile çalışır');
test.skip(PHOTOS.length === 0, 'eval/photos yok');
test.setTimeout(600_000);

for (let chunk = 0; chunk < CHUNKS; chunk++) {
  test(`cihazda görsel model, parça ${chunk + 1}/${CHUNKS}`, async ({ page, browserName }) => {
    const photos = PHOTOS.filter((_, i) => i % CHUNKS === chunk);
    await page.context().route('https://huggingface.co/**', (route) => {
      const m = /huggingface\.co\/(.+?)\/resolve\/([^/]+)\/([^?]+)/.exec(route.request().url());
      const local = m && [join(CACHE, m[1], m[2], m[3]), join(CACHE, m[1], m[3])].find(existsSync);
      return local ? route.fulfill({ path: local, headers: { 'access-control-allow-origin': '*' } }) : route.continue();
    });
    await startWithoutProfile(page);
    await page.goto('./#/ayarlar/gorsel');
    const t0 = Date.now();
    await page.getByRole('button', { name: /Modeli indir ve aç/ }).click();
    await expect(page.getByText('Özellik açık.')).toBeVisible({ timeout: 300_000 });
    const loadMs = Date.now() - t0;

    const results: { file: string; ms: number; rank: number; guesses: string[] }[] = [];
    await page.goto('./#/');
    await openAddMeal(page);
    for (const file of photos) {
      if (results.length) await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).click();
      await page.getByLabel('Galeriden fotoğraf seç').setInputFiles({ name: file, mimeType: 'image/jpeg', buffer: readFileSync(join(DIR, file)) });
      const panel = page.locator('.panel', { hasText: 'Fotoğraftan olası yemekler' });
      await expect(panel.getByText(/İnceleme .* sn sürdü|tanınamadı/)).toBeVisible({ timeout: 120_000 });
      const ms = Number((/İnceleme ([\d,]+) sn/.exec(await panel.innerText())?.[1] ?? 'NaN').replace(',', '.')) * 1000;
      const guesses = (await panel.getByRole('group', { name: 'Olası yemekler' }).getByRole('button').allInnerTexts()).map((g) => g.trim());
      const id = file.replace(/_\d+\.jpg$/, '');
      const truth = (CATALOG_BY_ID.get(id) ?? USDA_BY_ID.get(id))!.name;
      results.push({ file, ms, guesses, rank: guesses.indexOf(truth) + 1 });
    }
    console.log(`OLCUM ${JSON.stringify({ browserName, loadMs, results })}`);

    // Öneriye dokununca tipik porsiyonla eklenir ve öyle işaretlenir
    await page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button').first().click();
    await expect(page.locator('.selected-items')).toContainText('tipik porsiyon');
  });
}
