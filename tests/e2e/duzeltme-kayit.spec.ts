import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { fill, sampleData } from '../../scripts/ornek-veri.mjs';
import { encryptText } from '../../src/lib/crypt';
import { dump, NEW, OLD, oldSite, PHOTO, serve, SLOW } from './move-helpers';

// Taşıma ve yedek: hiçbir kayıt sessizce ezilmez, silinen geri gelmez, bekleme bitmeden kalmaz. Kayıtlar sentetiktir.
test.use({ serviceWorkers: 'block' });

type Data = Record<string, unknown[]>;
const T = 1_790_000_000_000;
const backup = (data: Data = {}, extra: object = {}) => {
  const { settings: _s, profile, ...rest } = sampleData(false) as Data;
  const all = { ...rest, dayNotes: [], shopping: [], foods: [], photos: [], profile: profile[0], ...data };
  return { format: 'tabak-yedek', version: 4, exportedAt: '2026-10-14T15:40:00.000Z', contents: { personal: true, photos: false }, data: all, ...extra };
};
const asFile = (name: string, text: string) => ({ name, mimeType: 'application/json', buffer: Buffer.from(text) });

async function openMove(page: Page, context: BrowserContext): Promise<Page> {
  await page.goto(`${OLD}#/tasi`);
  const opened = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Kayıtlarımı Yemilo’ya taşı' }).click();
  return opened;
}
const add = (page: Page) => page.getByRole('button', { name: 'Kayıtları Yemilo’ya ekle' });

test('iki yerde farklı profil varsa hangisinin kalacağı sorulur; seçilen kalır', async ({ page, context }) => {
  await serve(context);
  await oldSite(page, (d) => Object.assign(d.profile[0] as object, { allergens: ['sut'] }));
  const mine = { ...(sampleData(false) as Data).profile[0] as object, allergens: ['yer_fistigi'], water: { goalMl: 1200, source: 'doctor', doctorKind: 'max' }, pantry: ['yogurt'], updatedAt: 5 };
  const fresh = await context.newPage();
  await fresh.goto(NEW);
  await expect(fresh.getByText('Tabak’taki kayıtlarımı getir')).toBeVisible(SLOW);
  await fill(fresh, { profile: [mine], settings: [{ key: 'onboarded', value: true }] }, undefined);
  await fresh.close();

  const next = await openMove(page, context);
  const old = next.getByRole('radio', { name: /Eski profil/ });
  const here = next.getByRole('radio', { name: /Buradaki profil/ });
  await expect(old).not.toBeChecked(SLOW);
  await expect(here).not.toBeChecked();
  await expect(next.locator('.choice', { has: old })).toContainText('Alerjenler: Süt');
  await expect(next.locator('.choice', { has: here })).toContainText('Alerjenler: Yer fıstığı');
  await expect(next.locator('.choice', { has: here })).toContainText('Su: en fazla 1.200 ml (hekim)');
  await add(next).click();
  await expect(next.getByText('Kalacak profili seçin.')).toBeVisible();
  expect((await dump(next)).meals).toHaveLength(0);
  await next.locator('.choice', { has: here }).click();
  await add(next).click();
  await expect(next.getByText('Buradaki profil kaldı.')).toBeVisible(SLOW);
  // Sonuç yalnız yazılanı söyler
  await expect(next.getByText('Profil ve hedefler')).toHaveCount(0);
  const p = JSON.parse((await dump(next)).profile[0]);
  expect(p).toMatchObject({ allergens: ['yer_fistigi'], water: { goalMl: 1200, source: 'doctor', doctorKind: 'max' } });
});

test('yeni adreste silinen öğün yeniden taşınınca geri gelmez; istenirse gelir', async ({ page, context }) => {
  await serve(context);
  await oldSite(page);
  const next = await openMove(page, context);
  await add(next).click(SLOW);
  await expect(next.getByText(/^\d+ kayıt eklendi\.$/)).toBeVisible(SLOW);
  const all = (await dump(next)).meals.length;
  await next.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('tabak');
      r.onsuccess = () => ok(r.result);
    });
    const tx = db.transaction('meals', 'readwrite');
    tx.objectStore('meals').delete('m0kahvalti');
    await new Promise((ok) => (tx.oncomplete = ok));
    db.close();
  });
  await next.close();
  await page.reload();

  const second = await openMove(page, context);
  await add(second).click(SLOW);
  await expect(second.getByText('Kayıtların hepsi zaten buradaydı.')).toBeVisible(SLOW);
  await expect(second.getByText('Burada sildiğiniz 1 kayıt getirilmedi.')).toBeVisible();
  expect((await dump(second)).meals).toHaveLength(all - 1);
  await second.getByRole('button', { name: 'Onları da getir' }).click();
  await expect(second.getByText('1 kayıt eklendi.', { exact: true })).toBeVisible(SLOW);
  expect((await dump(second)).meals).toHaveLength(all);
});

test('çok fotoğraf parça parça taşınır, hepsi bayt bayt gelir', async ({ page, context }) => {
  await serve(context);
  await oldSite(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => {
      const r = indexedDB.open('tabak');
      r.onsuccess = () => ok(r.result);
    });
    const tx = db.transaction(['meals', 'photos'], 'readwrite');
    const meals = tx.objectStore('meals');
    const list = await new Promise<{ photoId?: string }[]>((ok) => {
      const r = meals.getAll();
      r.onsuccess = () => ok(r.result);
    });
    for (const [i, m] of list.filter((x) => !x.photoId).slice(0, 24).entries()) {
      tx.objectStore('photos').put({ id: `k${i}`, data: new Uint8Array(2000).fill(i + 1).buffer, mime: 'image/jpeg', width: 10, height: 10, createdAt: 1 });
      meals.put({ ...m, photoId: `k${i}` });
    }
    await new Promise((ok) => (tx.oncomplete = ok));
    db.close();
  });
  const before = await dump(page);
  await context.addInitScript(() => {
    const w = window as unknown as { parts: number };
    w.parts = 0;
    addEventListener('message', (e) => void (w.parts += e.data?.type === 'foto' ? 1 : 0));
  });
  const next = await openMove(page, context);
  await expect(next.getByText('25 öğün fotoğrafı')).toBeVisible(SLOW);
  expect(await next.evaluate(() => (window as unknown as { parts: number }).parts)).toBe(3);
  await add(next).click();
  await expect(next.getByText(/^\d+ kayıt eklendi\.$/)).toBeVisible(SLOW);
  expect(await dump(next)).toEqual(before);
});

test('verilemeyen kayıt iki sayfada da adıyla söylenir; yeni sayfa beklemede kalmaz', async ({ page, context }) => {
  await serve(context);
  await oldSite(page, (d) => Object.assign(d.weights[0] as object, { kg: 'bozuk' }));
  const next = await openMove(page, context);
  await expect(page.getByRole('alert')).toContainText('Taşıma bitmedi. Buradaki kayıtlar değişmedi.', SLOW);
  await expect(page.getByRole('alert')).toContainText(/Kilo kaydı \(14 Ekim 2026.*\): kilo geçersiz\./);
  await expect(next.getByRole('alert')).toContainText('Kayıtlar alınamadı. Buradakiler değişmedi.', SLOW);
  await expect(next.getByText('Eski sayfadan kayıtlarınız bekleniyor')).toHaveCount(0);
  await expect(next.getByLabel('Dosya seç')).toBeAttached();
});

/** 1.8.0'ın yaptığı gibi: "hazir" gelince bütün yedek tek iletide verilir. `null`: hiç yanıt vermeyen sayfa */
async function openFrom180(page: Page, context: BrowserContext, json: string | null): Promise<Page> {
  await page.goto(OLD);
  const opened = context.waitForEvent('page');
  await page.evaluate(([url, j]) => {
    const w = window.open(url!, '_blank')!;
    const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
    addEventListener('message', (e) => {
      if (e.source !== w) return;
      if (e.data.type === 'hazir' && j && !seen.includes('hazir')) w.postMessage({ tag: 'yemilo-tasima', type: 'veri', json: j, extra: { theme: 'dark' } }, '*');
      seen.push(e.data.type + (e.data.ok ?? ''));
    });
  }, [`${NEW}#/tasi`, json] as const);
  return opened;
}

test('eski sayfa 1.8.0 ise de fotoğrafıyla taşınır', async ({ page, context }) => {
  await serve(context);
  const photos = [{ id: 'f1', mime: 'image/jpeg', width: 9, height: 7, createdAt: 1, dataUrl: `data:image/jpeg;base64,${PHOTO}` }];
  const next = await openFrom180(page, context, JSON.stringify(backup({ meals: (sampleData(true) as Data).meals, photos }, { contents: { personal: true, photos: true } })));
  await expect(next.getByText('1 öğün fotoğrafı')).toBeVisible(SLOW);
  await add(next).click();
  await expect(next.getByText(/^\d+ kayıt eklendi\.$/)).toBeVisible(SLOW);
  expect((await dump(next)).photos).toHaveLength(1);
  await expect.poll(() => page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(expect.arrayContaining(['geldi', 'sonuctrue']));
});

test('eski sayfa kapanırsa yeni sayfa beklemede kalmaz', async ({ page, context }) => {
  await serve(context);
  const next = await openFrom180(page, context, null);
  await expect(next.getByText('Eski sayfadan kayıtlarınız bekleniyor')).toBeVisible(SLOW);
  await page.close();
  await expect(next.getByRole('alert')).toContainText('Eski sayfa kapandı');
  await expect(next.getByText('Eski sayfadan kayıtlarınız bekleniyor')).toHaveCount(0);
  await expect(next.getByLabel('Dosya seç')).toBeAttached();
});

test('parolalı dosya Taşı ekranında açılır ve buradakilere eklenir', async ({ page }) => {
  await page.goto('./#/tasi');
  await expect(page.getByRole('heading', { name: 'Tabak’taki kayıtlarımı getir' })).toBeVisible(SLOW);
  await fill(page, { water: [{ id: 'burada', date: '2026-12-20', time: '10:00', ml: 200, createdAt: T }] }, undefined);
  await page.getByLabel('Dosya seç').setInputFiles(asFile('sifreli.json', await encryptText(JSON.stringify(backup()), 'deneme-parolası')));
  await page.getByLabel('Bu yedeğin parolası').fill('yanlış-parola');
  await page.getByRole('button', { name: 'Yedeği aç' }).click();
  await expect(page.getByText('Parola yanlış ya da dosya bozuk')).toBeVisible(SLOW);
  await page.getByLabel('Bu yedeğin parolası').fill('deneme-parolası');
  await page.getByRole('button', { name: 'Yedeği aç' }).click();
  await add(page).click(SLOW);
  await expect(page.getByText(/^\d+ kayıt eklendi\.$/)).toBeVisible(SLOW);
  const d = await dump(page);
  expect(d.meals.length).toBeGreaterThan(80);
  expect(d.water.some((w) => w.includes('burada'))).toBe(true);
});

test('Yedek: bozuk tarihli dosya ekranı düşürmez; fotoğrafların silineceği söylenir', async ({ page }) => {
  await page.goto('./#/ayarlar/yedek');
  await expect(page.getByRole('heading', { name: 'Yedekten geri yükle' })).toBeVisible(SLOW);
  await fill(page, sampleData(true), PHOTO);
  await page.reload();
  await page.getByLabel('Yedek dosyası seç').setInputFiles(asFile('bozuk-tarih.json', JSON.stringify(backup({}, { exportedAt: 'bugün' }))));
  const restore = page.getByRole('button', { name: 'Geri yükle', exact: true });
  await expect(restore).toBeVisible();
  await expect(page.getByText('Oluşturulma')).toHaveCount(0);
  await expect(page.getByText('Bu yedekte fotoğraf yok; cihazdaki 1 fotoğraf silinir.')).toBeVisible();
  await restore.click();
  await expect(page.getByRole('dialog')).toContainText('cihazdaki 1 fotoğraf silinir.');
  await page.getByRole('button', { name: 'Evet, geri yükle' }).click();
  await expect.poll(async () => (await dump(page)).photos.length).toBe(0);
});

test('iPhone yönergesi: ana ekrandan açıkken Safari adım adım anlatılır, yeni uygulamada ana ekran önerilmez', async ({ page, context }, info) => {
  test.skip(!info.project.name.startsWith('webkit'), 'yalnız iPhone');
  await serve(context);
  await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.goto(`${OLD}#/tasi`);
  const steps = page.locator('.move-steps > li');
  await expect(steps).toHaveCount(4, SLOW);
  await expect(steps.nth(1)).toContainText('Safari’yi açıp ziftbase.com/yemilo adresine gidin.');
  await expect(steps.nth(2)).toContainText('görünmüyorsa ⋯ içinde');
  await page.goto(`${NEW}#/tasi`);
  await page.getByLabel('Dosya seç').setInputFiles(asFile('yedek.json', JSON.stringify(backup())));
  await add(page).click(SLOW);
  await expect(page.getByText('Bundan sonra Yemilo’yu buradan kullanın.')).toBeVisible(SLOW);
  await expect(page.getByText(/ana ekrana ekle/i)).toHaveCount(0);
});
