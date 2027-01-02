import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { fill } from '../../scripts/ornek-veri.mjs';
import { dayKey, item, own, person, put, rows, start, type Row } from './denetim-yardim';
import { NEW, OLD, oldSite, serve, SLOW } from './move-helpers';

// Plan, alışveriş, tarif, yedek ve karşılama akışlarının düzeltmeleri. Bütün veriler sentetiktir.

test('H-09: plandan sonra bildirilen alerjen planda ve Bugün\'de yazar', async ({ page }) => {
  await page.goto('./');
  const date = await dayKey(page);
  await start(page, '/plan', {
    profile: [person({ allergens: ['yumurta', 'yer_fistigi'] })],
    foods: [own('ozel-x', 'Deneme ezmesi')],
    plans: [{ id: 'p1', date, type: 'ogle', items: [item('menemen', 'Menemen'), item('ozel-x', 'Deneme ezmesi')], createdAt: 1 }],
  });
  const warnings = [/İçerir ya da içerebilir: .*Yumurta/, 'Alerjen bilgisi yok'];
  const row = page.locator('.plan-day .list-row');
  for (const w of warnings) await expect(row).toContainText(w);
  await row.click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.locator('li', { hasText: 'Menemen' })).toContainText(warnings[0]);
  await expect(sheet.locator('li', { hasText: 'Deneme ezmesi' })).toContainText(warnings[1]);
  await page.goto('./#/');
  for (const w of warnings) await expect(page.locator('.meal-card.planned')).toContainText(w);
  // Soru sorulmaz, plan kendiliğinden silinmez
  await page.getByRole('button', { name: /yedim, günlüğe ekle/ }).click();
  await expect(page.locator('.meal-card.planned')).toHaveCount(0);
  expect(await rows(page, 'meals')).toHaveLength(1);
});

test('H-12: ölçü ve 100 g arasında geçince değerler çevrilir, dokunulmayan yemek değişmez', async ({ page }) => {
  const stew = own('ozel-1', 'Ev güveci', { allergens: [], micros: { fiber: 2.5 } });
  // Barkodlu ürün: ölçüsü ve domuz eti bilgisi yok
  const product = own('off-8690000000012', 'Deneme sosisi', { source: 'off', barcode: '8690000000012', measures: [], diet: 'et', allergensPartial: true, per100: { kcal: 251.25, protein: 12.34, carb: 3, fat: 20.05 } });
  await start(page, '/ayarlar/yemekler', { foods: [stew, product] });
  const sheet = page.getByRole('dialog', { name: 'Özel yemeği düzenle' });
  const fields = () => Promise.all(['kcal', 'protein', 'carb', 'fat'].map((n) => sheet.locator(`input[name=${n}]`).inputValue()));
  const open = (name: string) => page.getByRole('button', { name: new RegExp(name) }).first().click();
  const saveSheet = async () => {
    await sheet.getByRole('button', { name: 'Yemeği kaydet' }).click();
    await expect(sheet).toBeHidden();
  };
  const stored = async (id: string) => {
    const { updatedAt: _, ...f } = (await rows(page, 'foods')).find((x) => x.id === id)!;
    return JSON.parse(JSON.stringify(f));
  };
  const before = { stew: await stored('ozel-1'), product: await stored('off-8690000000012') };

  await open('Ev güveci');
  await sheet.getByText('1 ölçü için').click();
  expect(await fields()).toEqual(['250', '12,5', '25', '10']);
  await sheet.getByText('100 g için', { exact: true }).click();
  expect(await fields()).toEqual(['100', '5', '10', '4']);
  await sheet.getByText('1 ölçü için').click();
  await saveSheet();
  expect(await stored('ozel-1')).toMatchObject({ per100: before.stew.per100, measures: before.stew.measures, micros: { fiber: 2.5 } });

  await open('Ev güveci');
  await sheet.getByText('1 ölçü için').click();
  await sheet.locator('input[name=kcal]').fill('300');
  await saveSheet();
  expect((await stored('ozel-1')).per100).toEqual({ kcal: 120, protein: 5, carb: 10, fat: 4 });

  await open('Deneme sosisi');
  await saveSheet();
  expect(await stored('off-8690000000012')).toEqual(before.product);
});

test('H-14: yapay zekâ silinince düğme yeniden indirme boyutunu söyler', async ({ page }) => {
  // Büyük dosyaların silinmesi telefonda sürer
  await page.addInitScript(() => {
    const real = CacheStorage.prototype.delete;
    CacheStorage.prototype.delete = async function (name) {
      await new Promise((r) => setTimeout(r, 700));
      return real.call(this, name);
    };
  });
  await start(page, '/gecmis', { settings: [{ key: 'onboarded', value: true }, { key: 'visionEnabled', value: true }] });
  await page.evaluate(async () => {
    const c = await caches.open('tabak-gorsel-siglip2');
    for (const f of ['model.json', 'tabak-ayir-2.onnx']) await c.put(`/sahte/${f}`, new Response('{}'));
  });
  await page.goto('./#/ayarlar/gorsel');
  await expect(page.getByRole('button', { name: /^(İndir|Aç)/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Kapat ve sil' }).click();
  await expect(page.getByText('Yapay zekâ kapatıldı.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^İndir \(yaklaşık 121 MB\)/ })).toBeVisible();
});

test('N-12: dosyalar yavaş sayılırken inmiş model için "İndir" denmez, silinmiş model için "Aç" denmez', async ({ page }) => {
  // WebKit büyük önbelleği 2 saniyede sayıyor
  await page.addInitScript(() => {
    const real = Cache.prototype.keys;
    Cache.prototype.keys = async function (...a) {
      await new Promise((r) => setTimeout(r, 2500));
      return real.apply(this, a);
    };
  });
  const worker = `onmessage = async (e) => {
    if (e.data.type !== 'init') return;
    const c = await caches.open('tabak-gorsel-siglip2');
    for (const f of ['model.json', 'tabak-ayir-2.onnx', 'ort/ort-wasm-simd-threaded.wasm']) await c.put('/sahte/' + f, new Response('{}'));
    postMessage({ type: 'ready', ms: 1 });
  };`;
  await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body: worker }));
  /** Bu süre içinde ekranda bir an bile görünen indirme ve açma düğmeleri */
  const seen = (ms: number) => page.evaluate(async (wait) => {
    const all = new Set<string>();
    for (const end = performance.now() + wait; performance.now() < end; await new Promise(requestAnimationFrame))
      for (const b of document.querySelectorAll('#main button')) if (/^(İndir|Aç)/.test(b.textContent!)) all.add(b.textContent!.replace(/\s/g, ' '));
    return [...all];
  }, ms);
  await start(page, '/ayarlar/gorsel', { settings: [{ key: 'onboarded', value: true }] });
  const get = page.getByRole('button', { name: /^İndir \(yaklaşık 121 MB\)/ });
  await get.click();
  await expect(page.getByText('Yapay zekâ hazır.')).toBeVisible();
  expect(await seen(4500)).toEqual([]);
  await page.goto('./#/ayarlar');
  await page.goto('./#/ayarlar/gorsel');
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  expect(await seen(3500)).toEqual([]);

  // Dosyaları duran ama kapatılmış model karttan silinir
  await start(page, '/', { settings: [{ key: 'onboarded', value: true }, { key: 'visionEnabled', value: false }, { key: 'aiCardClosed', value: false }] });
  await page.getByRole('button', { name: 'Dosyaları sil' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Dosyaları sil' }).click();
  await expect(page.getByText('Yapay zekâ dosyaları silindi.')).toBeVisible();
  expect(await seen(3500)).toEqual(['İndir (yaklaşık 121 MB)']);
});

test('H-15, H-16, Ş-07: karşılama ekranından yedek geri yüklenir; hatırlatıcı ve süzgeç gelir', async ({ page }) => {
  const meals = Array.from({ length: 25 }, (_, i) => ({ id: `m${i}`, date: '2026-10-10', time: '12:00', type: 'ogle', items: [item('menemen', 'Menemen')], createdAt: 1, updatedAt: 1 }));
  const file = {
    format: 'tabak-yedek', version: 4, exportedAt: '2026-10-10T10:00:00.000Z', contents: { personal: true, photos: false },
    data: { profile: null, meals, settings: { hideUnfit: true, reminders: { meals: { ogle: '12:45' }, water: [] } } },
  };
  await page.goto('./');
  await page.getByRole('link', { name: 'Yedekten geri yükle' }).click();
  const pick = page.getByLabel('Yedek dosyası seç');
  await expect(page.getByRole('heading', { name: 'Yedekten geri yükle' })).toBeInViewport();
  await pick.setInputFiles({ name: 'yedek.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.locator('.panel', { hasText: 'yedek.json' })).toContainText(/İçerir: hatırlatıcı saatleri/);
  await page.getByRole('button', { name: 'Geri yükle', exact: true }).click();
  await page.getByRole('button', { name: 'Evet, geri yükle' }).click();
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1, exact: true })).toBeVisible();
  const tabs = page.getByRole('navigation', { name: 'Ana bölümler' });
  await tabs.getByRole('link', { name: 'Ayarlar' }).click();
  const row = page.getByRole('link', { name: /Yedekleme ve silme/ });
  await expect(row).toContainText('Son yedek: 10 Eki 2026');
  await page.goto('./#/ayarlar/hatirlatici');
  await expect(page.getByLabel('Öğle saati')).toHaveValue('12:45');
  await expect(page.getByLabel('Akşam saati')).toBeDisabled();
  const settings = Object.fromEntries((await rows(page, 'settings')).map((s) => [s.key, s.value]));
  expect(settings).toMatchObject({ hideUnfit: true, onboarded: true });
});

test('H-17: yazılamayan seçimler söylenir', async ({ page }) => {
  const fail = (on: boolean) => page.evaluate((x) => void ((window as unknown as { full: boolean }).full = x), on);
  await page.addInitScript(() => {
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) {
      if ((window as unknown as { full?: boolean }).full) throw new DOMException('dolu', 'QuotaExceededError');
      return real.apply(this, a);
    };
  });
  const told = page.getByText('Kaydedilemedi: telefonda yer kalmadı.');
  await page.goto('./');
  const go = page.getByRole('button', { name: 'Profilsiz başla' });
  await expect(go).toBeVisible();
  await fail(true);
  await go.click();
  await expect(told).toBeVisible();
  await expect(go).toBeVisible();
  await fail(false);
  await go.click();
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1, exact: true })).toBeVisible();
  // Bildirim kapansın ki sıradaki yeni sayılsın
  await page.reload();
  const later = page.getByRole('button', { name: 'Şimdi değil' });
  await expect(later).toBeVisible();
  await fail(true);
  await later.click();
  await expect(told).toBeVisible();
  await expect(later).toBeVisible();
  await fail(false);
  await put(page, { profile: [person({ allergens: ['sut'] })] });
  await page.goto('./#/ekle');
  await page.reload();
  await page.getByLabel('Yemek ara').fill('cacık');
  const hide = page.getByRole('checkbox', { name: /Tercihlerime uymayanları gizle/ });
  await expect(hide).toBeVisible();
  await fail(true);
  await hide.click();
  await expect(told).toBeVisible();
  await expect(hide).not.toBeChecked();
  await fail(false);
  await hide.click();
  await expect(hide).toBeChecked();
});

test('Ş-06: başka sekmede silinen öğün kaydedilince kaybolmaz', async ({ page, context }) => {
  await page.goto('./');
  const date = await dayKey(page);
  await fill(page, {}, readFileSync('public/yemek/menemen.webp').toString('base64'));
  await start(page, '/ogun/m1', { meals: [{ id: 'm1', date, time: '12:00', type: 'ogle', items: [item('menemen', 'Menemen')], photoId: 'f1', createdAt: 1, updatedAt: 1 }] });
  await expect(page.getByAltText('Öğün fotoğrafı önizlemesi')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Öğünü düzenle', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: /artır|bir adım/i }).first().click();
  const other = await context.newPage();
  await other.goto('./#/ogun/m1');
  await other.getByRole('button', { name: 'Öğünü sil' }).click();
  await other.getByRole('dialog').getByRole('button', { name: /sil/i }).click();
  await expect(other.getByText('Öğün silindi.')).toBeVisible();
  await page.locator('.savebar').getByRole('button', { name: /kaydet|güncelle/i }).click();
  await expect(page.getByText('Öğün kaydedildi.')).toBeVisible();
  const list = await rows(page, 'meals');
  expect(list).toHaveLength(1);
  expect(list[0].id).not.toBe('m1');
  expect((list[0].items as Row[])[0].quantity).toBeGreaterThan(1);
  const photos = await rows(page, 'photos');
  expect(photos.map((p) => p.id)).toEqual([list[0].photoId]);
});

test('H-18: tarifte malzeme hazır yemekten önce gelir, aynı ad iki kez yazmaz', async ({ page }) => {
  await start(page, '/tarif/yeni');
  const list = page.getByRole('list', { name: 'Arama sonuçları' });
  const search = page.getByRole('searchbox').or(page.getByLabel(/malzeme ara/i)).first();
  await search.fill('soğan');
  await expect(list.getByRole('button').first()).toContainText('Kuru soğan');
  await search.fill('domates');
  await expect(list.getByText('Domates', { exact: true })).toHaveCount(1);
});

test.describe('taşıma ve fotoğraf', () => {
  test.use({ serviceWorkers: 'block' });

  test('Ş-08: taşıma birim seçimini ve kapatılmış hatırlatıcıyı getirir', async ({ page, context }) => {
    await serve(context);
    await oldSite(page, (d) => {
      const r = (d.settings as { key: string; value: unknown }[]).find((x) => x.key === 'reminders')!;
      r.value = { meals: { ogle: '12:45' }, water: [] };
    });
    // Ekranda kapatılan öğünün alanı `undefined` kalır
    await page.evaluate(
      () =>
        new Promise<void>((ok) => {
          const r = indexedDB.open('tabak');
          r.onsuccess = () => {
            const tx = r.result.transaction('settings', 'readwrite');
            tx.objectStore('settings').put({ key: 'reminders', value: { meals: { kahvalti: undefined, ogle: '12:45' }, water: [] } });
            tx.oncomplete = () => (r.result.close(), ok());
          };
        }),
    );
    await page.evaluate(() => (localStorage.setItem('tabak-birim', 'us'), localStorage.setItem('tabak-dil', 'en')));
    await page.goto(`${OLD}#/tasi`);
    await page.reload();
    const opened = context.waitForEvent('page');
    await page.getByRole('button', { name: 'Move my entries to Yemilo' }).click();
    const next = await opened;
    await next.getByRole('button', { name: /Yemilo’ya ekle|Add the entries to Yemilo/ }).click(SLOW);
    await next.getByRole('link', { name: /Bugün ekranına git|Go to Today/ }).click(SLOW);
    // Dil değişince sayfa yenilenir
    await expect(next.getByRole('heading', { name: 'Today', level: 1, exact: true })).toBeVisible(SLOW);
    await next.goto(`${NEW}#/kilo`);
    await expect(next.getByText(/\d lb\b/).first()).toBeVisible(SLOW);
    await next.goto(`${NEW}#/ayarlar/hatirlatici`);
    await expect(next.locator('input[type="time"]').nth(1)).toHaveValue('12:45');
    await expect(next.locator('input[type="time"]').first()).toBeDisabled();
  });

  test('Ş-10: "Fotoğrafa dokunarak seç" deyince fotoğraf ekrana gelir', async ({ page }) => {
    const worker = `onmessage = (e) => {
      if (e.data.type === 'init') postMessage({ type: 'ready', ms: 1 });
      if (e.data.type === 'classify') postMessage({ type: 'result', id: e.data.id, ms: 9, guesses: ['kuru-fasulye', 'pirinc-pilavi', 'nohut', 'cacik'].map((id) => ({ id, score: 0.09 })) });
    };`;
    await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body: worker }));
    await start(page, '/', { settings: [{ key: 'onboarded', value: true }, { key: 'visionEnabled', value: true }, { key: 'cloudCardClosed', value: true }] });
    await page.evaluate(async () => {
      const c = await caches.open('tabak-gorsel-siglip2');
      for (const f of ['model.json', 'tabak-ayir-2.onnx']) await c.put(`/sahte/${f}`, new Response('{}'));
    });
    await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles('public/yemek/kuru-fasulye.webp');
    const pick = page.getByRole('button', { name: 'Fotoğrafa dokunarak seç' });
    await expect(page.getByRole('group', { name: 'Olası yemekler' }).getByRole('button')).toHaveCount(4);
    await pick.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await expect(page.locator('.stage')).not.toBeInViewport({ ratio: 0.5 });
    await pick.click();
    await expect(page.locator('.stage')).toBeInViewport({ ratio: 0.9 });
  });
});
