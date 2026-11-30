import { expect, test } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openAddMeal, startWithoutProfile } from './helpers';
import { CATALOG_BY_ID } from '../../src/data/catalog';

// İsteğe bağlı ölçüm testi: modeli Hugging Face'ten indirir (~64 MB) ve yerel değerlendirme
// fotoğraflarını (eval/photos, depoda yok) kullanır. Çalıştırma: VISION_E2E=1 npx playwright test vision
const DIR = 'eval/photos';
// Değerlendirme dışı tutulan (yemek olmayan veya belirsiz) görseller
const EXCLUDE = new Set<string>(JSON.parse(readFileSync('scripts/eval-exclude.json', 'utf8')).dosyalar);
const PHOTOS = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.jpg') && !EXCLUDE.has(f)).sort() : [];


test.skip(!process.env.VISION_E2E, 'VISION_E2E=1 ile çalışır');
test.skip(PHOTOS.length === 0, 'eval/photos yok');
test.setTimeout(600_000);

test('cihazda görsel model: indirme, yükleme ve inceleme süresi', async ({ page, browserName }, testInfo) => {
  const logs: string[] = [];
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && logs.push(m.text()));

  await startWithoutProfile(page);
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); // orta sınıf telefon yaklaşımı
  }

  await page.goto('./#/ayarlar/gorsel');
  const t0 = Date.now();
  await page.getByRole('button', { name: /Modeli indir ve aç/ }).click();
  await expect(page.getByText('Özellik açık.')).toBeVisible({ timeout: 480_000 });
  const firstLoadMs = Date.now() - t0;

  const results: { file: string; ms: number; guesses: string[]; rank: number }[] = [];
  await page.goto('./#/');
  await openAddMeal(page);
  for (const file of PHOTOS) {
    if (results.length) {
      await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).click();
    }
    await page.getByLabel('Galeriden fotoğraf seç').setInputFiles({
      name: file,
      mimeType: 'image/jpeg',
      buffer: readFileSync(join(DIR, file)),
    });
    const panel = page.locator('.panel', { hasText: 'Fotoğraftan olası yemekler' });
    await expect(panel.getByText(/İnceleme .* sn sürdü|tanınamadı|incelenemedi/)).toBeVisible({ timeout: 180_000 });
    if (await panel.getByText('incelenemedi').count()) {
      results.push({ file, ms: NaN, guesses: ['HATA'], rank: -1 });
      continue;
    }
    const text = (await panel.innerText()).replace(/\s+/g, ' ');
    const ms = Number((/İnceleme ([\d,]+) sn/.exec(text)?.[1] ?? 'NaN').replace(',', '.')) * 1000;
    const guesses = await panel.getByRole('group', { name: 'Olası yemekler' }).getByRole('button').allInnerTexts().catch(() => []);
    const truth = CATALOG_BY_ID.get(file.replace(/_\d+\.jpg$/, ''))?.name;
    results.push({ file, ms, guesses, rank: guesses.findIndex((g) => g === truth) + 1 });
  }

  const ok = results.filter((r) => !Number.isNaN(r.ms));
  const report = {
    browser: browserName,
    cpuThrottle: browserName === 'chromium' ? 4 : 1,
    firstLoadMs,
    images: results.length,
    top1: results.filter((r) => r.rank === 1).length,
    top3: results.filter((r) => r.rank >= 1).length,
    avgInferMs: Math.round(ok.reduce((a, r) => a + r.ms, 0) / Math.max(1, ok.length)),
    results,
    errors: logs,
  };
  await testInfo.attach('gorsel-olcum.json', { body: JSON.stringify(report, null, 2), contentType: 'application/json' });
  console.log(JSON.stringify(report));
  expect(results.every((r) => !r.guesses.includes('HATA'))).toBe(true);

  // Öneriye dokununca yalnız porsiyon ekranı açılır; kalori onaydan sonra hesaplanır
  const first = page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button').first();
  await first.click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Öğüne ekle' })).toBeVisible();
});
