import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { USDA_BY_ID } from '../../src/data/usda';
import { twinsOf } from '../../src/data/visionTwins';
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

test.use({ serviceWorkers: 'block' });
test.skip(!process.env.VISION_E2E, 'VISION_E2E=1 ile çalışır');
// Bilgisayar meşgulken VISION_TIMEOUT (ms) ile uzatın
test.setTimeout(Number(process.env.VISION_TIMEOUT ?? 600_000));

/** Özelliği açar (model önizleme sunucusundan iner); yükleme süresini döndürür. */
async function enableVision(page: Page): Promise<number> {
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/gorsel');
  const t0 = Date.now();
  await page.getByRole('button', { name: /^İndir \(/ }).click();
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible({ timeout: 300_000 });
  return Date.now() - t0;
}

async function readPanel(page: Page) {
  const panel = page.locator('.guesses');
  await expect(panel).toHaveAttribute('data-ms', /^\d+$/, { timeout: 120_000 });
  const ms = Number(await panel.getAttribute('data-ms'));
  // Parçalar bulunduysa bütün fotoğrafın önerileri katlanmıştır
  const more = panel.locator('details.fold:not([open]) summary');
  const folded = (await more.count()) > 0;
  if (folded) await more.click();
  const read = async (name: string) => (await panel.getByRole('group', { name }).locator('.name').allInnerTexts()).map((g) => g.trim());
  const parts = await read('Tabakta ayrı ayrı görünenler');
  // Adından emin olunmayan yiyecekler: ad iddia edilmez, seçenek sorulur
  const asked = (await panel.locator('.guess-ask .chip[aria-pressed]').allInnerTexts()).map((g) => g.trim());
  // Ayrı ayrı bulunanlar "Olası yemekler" listesinde yinelenmez; ekranda gösterilen bütün öneriler ikisinin toplamıdır
  const whole = await read('Hepsi tek yemekse');
  return { ms, folded, whole, parts, asked, questions: await panel.locator('.guess-ask').count(), guesses: [...whole, ...(await read('Olası yemekler')), ...parts, ...asked] };
}

/** Fotoğrafta ayırt edilemeyen yemekler tek öneridir: doğru yemek, ikizinin satırındaysa bulunmuş sayılır (src/data/visionTwins.ts) */
const rankOf = (list: string[], id: string) => list.findIndex((n) => [id, ...twinsOf(id)].some((x) => nameOf(x) === n)) + 1;
const nameOf = (id: string) => (CATALOG_BY_ID.get(id) ?? USDA_BY_ID.get(id))!.name;

for (let chunk = 0; chunk < CHUNKS; chunk++) {
  test(`cihazda görsel model, parça ${chunk + 1}/${CHUNKS}`, async ({ page, browserName }) => {
    test.skip(PHOTOS.length === 0, 'eval/photos yok');
    const photos = PHOTOS.filter((_, i) => i % CHUNKS === chunk);
    const loadMs = await enableVision(page);

    const results: { file: string; ms: number; rank: number; seen: number; parts: number; guesses: string[] }[] = [];
    await page.goto('./#/');
    await openAddMeal(page);
    for (const file of photos) {
      if (results.length) await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).click();
      await page.getByLabel('Galeriden fotoğraf seç').setInputFiles({ name: file, mimeType: 'image/jpeg', buffer: readFileSync(join(DIR, file)) });
      const { ms, folded, guesses, whole, parts, asked } = await readPanel(page);
      const id = file.replace(/_\d+\.jpg$/, '');
      // seen: katlanmış "Başka öneriler" açılmadan görünenler arasında mı
      results.push({ file, ms, guesses, parts: parts.length + asked.length, rank: rankOf(guesses, id), seen: rankOf(folded ? [...whole, ...parts, ...asked] : guesses, id) });
    }
    console.log(`OLCUM ${JSON.stringify({ browserName, loadMs, results })}`);

    // Adetli yemekler miktar sorar, diğerleri tahmin olarak eklenir.
    const asks = await page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button').first().innerText();
    await page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button').first().click();
    if (asks.includes('Adedi gir')) await expect(page.getByLabel('Kaç parça yedin?')).toHaveValue('');
    else await expect(page.locator('.selected-items')).toContainText('yaklaşık');
  });
}

/** Aynısı ya da aynı sofrası eğitimde olan fotoğraf ölçülmez (scripts/ml/tray-audit.mjs ile aynı) */
const TWIN = (v: object) => 'egitimde_esi_var' in v;

// Çok yiyecekli tabaklar: işaretli her yiyeceğe dokunulur. Başka set için VISION_TAPS=<json> VISION_TAP_DIR=<klasör>
const PLATES = process.env.VISION_TAP_DIR ?? 'eval/plates';
const TAP_SET = process.env.VISION_TAPS ?? 'scripts/ml/plate-set.json';
for (let part = 0; part < 2; part++) {
  test(`dokunarak tanıma, parça ${part + 1}/2`, async ({ page, browserName }) => {
    test.skip(!existsSync(PLATES), 'tabak fotoğrafları yok');
    const set = JSON.parse(readFileSync(TAP_SET, 'utf8')).gorseller as Record<string, { yiyecekler: { id: string; kabul?: string[]; x: number; y: number }[] }>;
    const plates = Object.entries(set).filter(([, v]) => !TWIN(v)).filter((_, i) => i % 2 === part);
    await enableVision(page);
    await page.goto('./#/');
    await openAddMeal(page);
    const results: { file: string; id: string; whole: number; tap: number }[] = [];
    for (const [i, [file, { yiyecekler }]] of plates.entries()) {
      if (i) {
        await page.getByRole('button', { name: 'Bütün fotoğrafa dön' }).click();
        await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).click();
      }
      await page.getByLabel('Galeriden fotoğraf seç').setInputFiles({ name: file, mimeType: 'image/jpeg', buffer: readFileSync(join(PLATES, file)) });
      const whole = (await readPanel(page)).guesses;
      await page.getByRole('button', { name: 'Fotoğrafa dokunarak seç' }).click();
      const layer = page.getByRole('button', { name: 'Fotoğraf: tanınacak yiyeceğe dokunun' });
      for (const f of yiyecekler) {
        const box = (await layer.boundingBox())!;
        await layer.click({ position: { x: f.x * box.width, y: f.y * box.height } });
        await expect(page.getByRole('heading', { name: 'Dokunduğunuz yerde görünenler' })).toBeVisible();
        const { guesses } = await readPanel(page);
        const rank = (list: string[]) => Math.min(...[f.id, ...(f.kabul ?? [])].map((id) => rankOf(list, id) || Infinity));
        results.push({ file, id: f.id, whole: Number.isFinite(rank(whole)) ? rank(whole) : 0, tap: Number.isFinite(rank(guesses)) ? rank(guesses) : 0 });
      }
    }
    console.log(`TABAK ${JSON.stringify({ browserName, results })}`);
  });
}

// Kendiliğinden ayırma. Varsayılan: kör set. Fotoğraflar depoda değildir; başka set için VISION_PLATES=<json> VISION_BLIND=<klasör>
const BLIND = process.env.VISION_BLIND ?? 'eval/plates-blind';
const BLIND_SET = process.env.VISION_PLATES ?? 'scripts/ml/plate-blind-set.json';
for (let part = 0; part < 2; part++) {
  test(`kendiliğinden ayırma, parça ${part + 1}/2`, async ({ page, browserName }) => {
    test.skip(!existsSync(BLIND), 'kör set fotoğrafları yok');
    const set = JSON.parse(readFileSync(BLIND_SET, 'utf8')).gorseller as Record<string, { grup?: string; belirsiz?: string[]; yiyecekler: { id: string; kabul?: string[] }[] }>;
    await enableVision(page);
    await page.goto('./#/');
    await openAddMeal(page);
    const c = { browserName, total: 0, parts: 0, partsWrong: 0, partsOrAsked: 0, questions: 0, shown: 0, ms: [] as number[], groups: {} as Record<string, number[]>, photos: {} as Record<string, unknown> };
    for (const [i, [file, { yiyecekler, belirsiz = [], grup = '' }]] of Object.entries(set).filter(([, v]) => !TWIN(v)).filter((_, k) => k % 2 === part).entries()) {
      if (i) await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).click();
      await page.getByLabel('Galeriden fotoğraf seç').setInputFiles({ name: file, mimeType: 'image/jpeg', buffer: readFileSync(join(BLIND, file)) });
      const { guesses, parts, asked, questions, ms } = await readPanel(page);
      // `kabul`: aynı yiyeceğin katalogdaki öteki doğru adları; `belirsiz`: fotoğraftan kesin söylenemeyen, yanlış sayılmayan adlar
      const truth = [...new Map(yiyecekler.map((f) => [f.id, [f.id, ...(f.kabul ?? [])]])).values()];
      const found = (list: string[]) => truth.filter((ids) => ids.some((id) => rankOf(list, id))).length;
      const wrong = parts.filter((n) => ![...truth.flat(), ...belirsiz].some((id) => rankOf([n], id)));
      c.total += truth.length;
      c.parts += found(parts);
      c.partsWrong += wrong.length;
      c.partsOrAsked += found([...parts, ...asked]);
      c.questions += questions;
      c.shown += found(guesses);
      const g = (c.groups[grup] ??= [0, 0, 0, 0]);
      [found(parts), truth.length, wrong.length, found(guesses)].forEach((v, k) => (g[k] += v));
      c.photos[file] = { parts, asked, wrong };
      c.ms.push(ms);
    }
    console.log(`AYIRMA ${JSON.stringify(c)}`);
  });
}
