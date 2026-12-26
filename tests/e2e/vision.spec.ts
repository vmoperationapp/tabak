import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { USDA_BY_ID } from '../../src/data/usda';
import { openAddMeal, startWithoutProfile } from './helpers';

// İsteğe bağlı ölçüm: gerçek model, uygulamanın gerçek yolu (galeri → 1024 px JPEG → worker → öneri).
// Yerel fotoğraflar (eval/photos) depoda yoktur. Çalıştırma: VISION_E2E=1 npx playwright test vision
// Süre ölçerken --workers=1 kullanın. Chromium'un işlemci yavaşlatması (setCPUThrottlingRate) modelin
// çalıştığı worker'ı ETKİLEMEZ (×20'de süre aynı kaldı); telefon hızı ancak gerçek telefonda ölçülür.
// VISION_DIR: başka bir klasörü ölçmek için (dosya adı: <yemek kimliği>_NN.jpg)
const DIR = process.env.VISION_DIR ?? 'eval/photos';
const CHUNKS = Number(process.env.VISION_CHUNKS ?? 4);
const EXCLUDE = new Set<string>(JSON.parse(readFileSync('scripts/eval-exclude.json', 'utf8')).dosyalar);
// VISION_NEW=1: yalnız scripts/eval-set.json'da olmayan (henüz ölçülmemiş) görseller
const SKIP = new Set<string>(process.env.VISION_NEW ? Object.keys(JSON.parse(readFileSync('scripts/eval-set.json', 'utf8')).gorseller) : []);
const PHOTOS = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.jpg') && !EXCLUDE.has(f) && !SKIP.has(f)).sort() : [];
// Node betiklerinin indirdiği model kopyası varsa ağdan yeniden indirme
const CACHE = 'node_modules/@huggingface/transformers/.cache';

test.use({ serviceWorkers: 'block' });
test.skip(!process.env.VISION_E2E, 'VISION_E2E=1 ile çalışır');
test.setTimeout(600_000);

/** Modeli yerel kopyadan verir, özelliği açar; yükleme süresini döndürür. */
async function enableVision(page: Page): Promise<number> {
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
  return Date.now() - t0;
}

async function readPanel(page: Page) {
  const panel = page.locator('.panel', { hasText: 'olası yemekler' });
  await expect(panel.getByText(/İnceleme .* sn sürdü|tanınamadı/)).toBeVisible({ timeout: 120_000 });
  const ms = Number((/İnceleme ([\d,]+) sn/.exec(await panel.innerText())?.[1] ?? 'NaN').replace(',', '.')) * 1000;
  const read = async (name: string) => (await panel.getByRole('group', { name }).getByRole('button').allInnerTexts()).map((g) => g.replace(/^\s*\d+\s*/, '').trim());
  const parts = await read('Tabakta ayrı ayrı görünenler');
  // Ayrı ayrı bulunanlar "Olası yemekler" listesinde yinelenmez; ekranda gösterilen bütün öneriler ikisinin toplamıdır
  return { ms, parts, guesses: [...(await read('Olası yemekler')), ...parts] };
}

const nameOf = (id: string) => (CATALOG_BY_ID.get(id) ?? USDA_BY_ID.get(id))!.name;

for (let chunk = 0; chunk < CHUNKS; chunk++) {
  test(`cihazda görsel model, parça ${chunk + 1}/${CHUNKS}`, async ({ page, browserName }) => {
    test.skip(PHOTOS.length === 0, 'eval/photos yok');
    const photos = PHOTOS.filter((_, i) => i % CHUNKS === chunk);
    const loadMs = await enableVision(page);

    const results: { file: string; ms: number; rank: number; parts: number; guesses: string[] }[] = [];
    await page.goto('./#/');
    await openAddMeal(page);
    for (const file of photos) {
      if (results.length) await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).click();
      await page.getByLabel('Galeriden fotoğraf seç').setInputFiles({ name: file, mimeType: 'image/jpeg', buffer: readFileSync(join(DIR, file)) });
      const { ms, guesses, parts } = await readPanel(page);
      const truth = nameOf(file.replace(/_\d+\.jpg$/, ''));
      results.push({ file, ms, guesses, parts: parts.length, rank: guesses.indexOf(truth) + 1 });
    }
    console.log(`OLCUM ${JSON.stringify({ browserName, loadMs, results })}`);

    // Öneriye dokununca tipik porsiyonla eklenir ve öyle işaretlenir
    await page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button').first().click();
    await expect(page.locator('.selected-items')).toContainText('tipik porsiyon');
  });
}

// Çok yiyecekli tabaklar: işaretli her yiyeceğe dokunulur (scripts/ml/plate-set.json, fotoğraflar eval/plates)
const PLATES = 'eval/plates';
for (let part = 0; part < 2; part++) {
  test(`dokunarak tanıma, parça ${part + 1}/2`, async ({ page, browserName }) => {
    test.skip(!existsSync(PLATES), 'eval/plates yok');
    const set = JSON.parse(readFileSync('scripts/ml/plate-set.json', 'utf8')).gorseller as Record<string, { yiyecekler: { id: string; x: number; y: number }[] }>;
    const plates = Object.entries(set).filter((_, i) => i % 2 === part);
    await enableVision(page);
    await page.goto('./#/');
    await openAddMeal(page);
    const results: { file: string; id: string; whole: number; tap: number }[] = [];
    for (const [i, [file, { yiyecekler }]] of plates.entries()) {
      if (i) await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).click();
      await page.getByLabel('Galeriden fotoğraf seç').setInputFiles({ name: file, mimeType: 'image/jpeg', buffer: readFileSync(join(PLATES, file)) });
      const whole = (await readPanel(page)).guesses;
      await page.getByRole('button', { name: 'Tabaktaki yiyeceklere tek tek dokun' }).click();
      const layer = page.getByRole('button', { name: 'Fotoğraf: tanınacak yiyeceğe dokunun' });
      for (const f of yiyecekler) {
        const box = (await layer.boundingBox())!;
        await layer.click({ position: { x: f.x * box.width, y: f.y * box.height } });
        await expect(page.getByRole('heading', { name: 'Dokunduğunuz yerdeki olası yemekler' })).toBeVisible();
        const { guesses } = await readPanel(page);
        results.push({ file, id: f.id, whole: whole.indexOf(nameOf(f.id)) + 1, tap: guesses.indexOf(nameOf(f.id)) + 1 });
      }
    }
    console.log(`TABAK ${JSON.stringify({ browserName, results })}`);
  });
}

// Kendiliğinden ayırma, kör set (scripts/ml/plate-blind-set.json; fotoğraflar depoda değil, klasör VISION_BLIND ile verilir)
const BLIND = process.env.VISION_BLIND ?? 'eval/plates-blind';
for (let part = 0; part < 2; part++) {
  test(`kendiliğinden ayırma, parça ${part + 1}/2`, async ({ page, browserName }) => {
    test.skip(!existsSync(BLIND), 'kör set fotoğrafları yok');
    const set = JSON.parse(readFileSync('scripts/ml/plate-blind-set.json', 'utf8')).gorseller as Record<string, { yiyecekler: { id: string }[] }>;
    await enableVision(page);
    await page.goto('./#/');
    await openAddMeal(page);
    const c = { browserName, total: 0, parts: 0, partsWrong: 0, shown: 0, ms: [] as number[] };
    for (const [i, [file, { yiyecekler }]] of Object.entries(set).filter((_, k) => k % 2 === part).entries()) {
      if (i) await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).click();
      await page.getByLabel('Galeriden fotoğraf seç').setInputFiles({ name: file, mimeType: 'image/jpeg', buffer: readFileSync(join(BLIND, file)) });
      const { guesses, parts, ms } = await readPanel(page);
      const truth = yiyecekler.map((f) => nameOf(f.id));
      c.total += truth.length;
      c.parts += truth.filter((n) => parts.includes(n)).length;
      c.partsWrong += parts.filter((n) => !truth.includes(n)).length;
      c.shown += truth.filter((n) => guesses.includes(n)).length;
      c.ms.push(ms);
    }
    console.log(`AYIRMA ${JSON.stringify(c)}`);
  });
}
