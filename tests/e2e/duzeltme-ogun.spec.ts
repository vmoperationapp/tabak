import { expect, test, type Page } from '@playwright/test';
import { addFood, idbCount, openAddMeal, saveMeal, startWithoutProfile } from './helpers';

// Öğün ekleme ve çıkış: yarım kalan iş kaybolmaz, düğme görünür kalır, uymayan yemek her seçim yerinde yazar. Veriler sentetiktir.
test.use({ serviceWorkers: 'block' });
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const leaveDialog = (page: Page) => page.getByRole('dialog', { name: 'Kaydetmeden çıkılsın mı?' });
const items = (page: Page) => page.locator('.selected-items');

/** Süt alerjisi olan sentetik profil ve kayıtlar */
async function put(page: Page, rows: { store: string; row: unknown }[]) {
  await page.evaluate(
    (list) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('tabak');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction([...new Set(list.map((l) => l.store))], 'readwrite');
          for (const l of list) tx.objectStore(l.store).put(l.row);
          tx.oncomplete = () => (req.result.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    rows,
  );
}
const milkProfile = {
  store: 'profile',
  row: {
    id: 'me', age: 40, sex: 'female', heightCm: 165, weightKg: 65, activity: 'light', goal: 'maintain', pace: 0.25,
    eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false },
    targetsMode: 'auto', water: { goalMl: 2000, source: 'self' }, vegetarian: false, allergens: ['sut'], pantry: [], createdAt: 1, updatedAt: 1,
  },
};

test.describe('kaydedilmemiş iş', () => {
  test('öğün: geri hareketi sorar, vazgeçince kalemler durur, onaylanınca gider', async ({ page }) => {
    await startWithoutProfile(page);
    await openAddMeal(page);
    await addFood(page, 'ayran', 'Ayran');
    const url = page.url();

    await page.goBack();
    await expect(leaveDialog(page)).toBeVisible();
    await page.getByRole('button', { name: 'Vazgeç' }).click();
    await expect(leaveDialog(page)).toBeHidden();
    await expect(items(page)).toContainText('Ayran');
    expect(page.url()).toBe(url);

    // Art arda iki geri hareketi: soru açıkken yeniden geri gelinse de ekran kapanmaz
    await page.goBack();
    await page.goBack();
    await expect(leaveDialog(page)).toBeVisible();
    await expect(items(page)).toContainText('Ayran');
    await page.getByRole('button', { name: 'Kaydetmeden çık' }).click();
    await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
    expect(await idbCount(page, 'meals')).toBe(0);
  });

  test('öğün: beklemeden yapılan iki geri hareketi de kalemleri silmez', async ({ page }) => {
    await startWithoutProfile(page);
    await page.goto('./#/kilo');
    await page.goto('./#/');
    await openAddMeal(page);
    await addFood(page, 'ayran', 'Ayran');
    await page.evaluate(() => {
      history.back();
      history.back();
    });
    await expect(leaveDialog(page)).toBeVisible();
    await expect(items(page)).toContainText('Ayran');
    await page.getByRole('button', { name: 'Vazgeç' }).click();
    await saveMeal(page);
    expect(await idbCount(page, 'meals')).toBe(1);
  });

  test('öğün: kaydettikten sonra soru yok', async ({ page }) => {
    await startWithoutProfile(page);
    await openAddMeal(page);
    await addFood(page, 'ayran', 'Ayran');
    await saveMeal(page);
    await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
    await page.getByRole('link', { name: 'Kilo', exact: true }).click();
    await expect(page).toHaveURL(/#\/kilo$/);
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
    await expect(leaveDialog(page)).toBeHidden();
  });

  test('tarif: geri bağlantısı ve geri hareketi sorar; vazgeçince geri yine önceki ekrana gider', async ({ page }) => {
    await startWithoutProfile(page);
    await page.goto('./#/tarif');
    await page.goto('./#/tarif/yeni');
    await page.getByLabel('Tarifin adı').fill('Deneme çorbası');

    await page.getByRole('link', { name: /Geri:/ }).click();
    await expect(leaveDialog(page)).toBeVisible();
    await page.getByRole('button', { name: 'Vazgeç' }).click();
    await expect(page.getByLabel('Tarifin adı')).toHaveValue('Deneme çorbası');
    await expect(page).toHaveURL(/#\/tarif\/yeni$/);

    await page.goBack();
    await expect(leaveDialog(page)).toBeVisible();
    await page.getByRole('button', { name: 'Kaydetmeden çık' }).click();
    await expect(page).toHaveURL(/#\/tarif$/);
    await expect(page.getByLabel('Tarifin adı')).toBeHidden();
  });
});

test.describe('porsiyon', () => {
  test('360×640: "Öğüne ekle" kaydırmadan görünür ve çalışır', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await startWithoutProfile(page);
    await openAddMeal(page);
    await page.getByLabel('Yemek ara').fill('pilav');
    await page.locator('#food-results').getByRole('button', { name: 'Pirinç pilavı' }).first().click();
    const add = page.getByRole('dialog').getByRole('button', { name: 'Öğüne ekle' });
    await expect(add).toBeInViewport({ ratio: 1 });
    await add.click();
    await expect(items(page)).toContainText('Pirinç pilavı');
    // Eklenen satır kalktı: odak kaybolmaz ama telefonda klavyeyi de açmaz
    await expect(page.getByRole('heading', { name: 'Bu öğünde' })).toBeFocused();
  });

  test('geçersiz ya da sınır dışı miktar söylenir, kendiliğinden düzeltilmez', async ({ page }) => {
    await startWithoutProfile(page);
    await openAddMeal(page);
    await addFood(page, 'yumurta', 'Haşlanmış yumurta');
    await items(page).getByRole('button', { name: /Porsiyonu düzenle/ }).click();
    const d = page.getByRole('dialog');
    const field = d.getByRole('textbox');
    const save = d.getByRole('button', { name: 'Porsiyonu güncelle' });
    for (const bad of ['abc', '0', '', '1/2']) {
      await field.fill(bad);
      await save.click();
      await expect(d.getByText('Sıfırdan büyük bir sayı yazın.')).toBeVisible();
      await expect(field).toHaveValue(bad);
      await expect(field).toBeFocused();
    }
    await field.fill('1000');
    await save.click();
    await expect(d.getByText('En çok 10.000 g eklenebilir.')).toBeVisible();
    await expect(field).toHaveValue('1000');
    await field.fill('1,5');
    await save.click();
    await expect(d).toBeHidden();
    await expect(items(page)).toContainText('1,5 adet');
  });

  test('kalem simgesi porsiyonu açar, "Yemeği değiştir" oradadır', async ({ page }) => {
    await startWithoutProfile(page);
    await openAddMeal(page);
    await addFood(page, 'ayran', 'Ayran');
    await items(page).getByRole('button', { name: /: düzenle$/ }).click();
    await expect(page.getByRole('button', { name: 'Porsiyonu güncelle' })).toBeVisible();
    await page.getByRole('button', { name: 'Yemeği değiştir' }).click();
    const swap = page.getByRole('dialog', { name: 'Bu hangi yemek?' });
    await swap.getByLabel('Doğru yemeği arayın').fill('cacık');
    await swap.getByRole('button', { name: /^Cacık/ }).first().click();
    await expect(items(page)).toContainText('Cacık');
    await expect(items(page)).not.toContainText('Ayran (');
  });

  test('"Bol" artıdan sonra da büyümez; fotoğrafsız öğünde fotoğraftan söz edilmez', async ({ page }) => {
    await startWithoutProfile(page);
    await put(page, [{ store: 'favorites', row: { foodId: 'kuru-fasulye', createdAt: 1 } }]);
    await openAddMeal(page);
    await page.locator('.dish-row').getByRole('button', { name: /Kuru fasulye/ }).click();
    await expect(page.locator('.estimate')).toBeVisible();
    await expect(page.locator('.estimate')).not.toContainText(/fotoğraf/i);
    const big = items(page).getByRole('button', { name: 'Bol' });
    for (let i = 0; i < 3; i++) {
      await big.click();
      await expect(items(page)).toContainText('(330 g)');
      await items(page).getByRole('button', { name: /: artır$/ }).click();
      await expect(items(page)).toContainText('350 g');
    }
  });

  test('bir öğüne en çok 100 yemek girer, fazlası söylenir', async ({ page }) => {
    await startWithoutProfile(page);
    const one = { foodId: 'ayran', name: 'Ayran', per100: { kcal: 37, protein: 2, carb: 2, fat: 2 }, measureLabel: 'gram', measureGrams: 1, quantity: 100, grams: 100 };
    await put(page, [{ store: 'meals', row: { id: 'dolu', date: '2026-01-05', time: '12:00', type: 'ogle', items: Array.from({ length: 100 }, (_, i) => ({ ...one, uid: `u${i}` })), createdAt: 1, updatedAt: 1 } }]);
    await page.goto('./#/ogun/dolu');
    await expect(items(page)).toContainText('100 kalem');
    await page.locator('.addons').getByRole('button').first().click();
    await expect(page.getByText('Bir öğüne en çok 100 yemek eklenebilir.')).toBeVisible();
    await expect(items(page)).toContainText('100 kalem');
  });
});

test('alerjen uyarısı favoride, porsiyonda, yemek değiştirmede ve hızlı eklerde yazar', async ({ page }) => {
  await page.goto('./');
  // Veritabanını uygulama kurar; ondan önce açılırsa boş sürüm oluşur
  await expect(page.getByRole('button', { name: 'Profilsiz başla' })).toBeVisible();
  await put(page, [milkProfile, { store: 'favorites', row: { foodId: 'ayran', createdAt: 1 } }]);
  await page.reload();
  await openAddMeal(page);
  await expect(page.locator('.dish-row').getByRole('button', { name: /Ayran/ })).toContainText('İçerir ya da içerebilir: Süt');

  await page.getByLabel('Yemek ara').fill('cacık');
  await page.locator('#food-results').getByRole('button', { name: 'Cacık' }).first().click();
  await expect(page.getByRole('dialog')).toContainText('İçerir ya da içerebilir: Süt');
  await page.getByRole('dialog').getByRole('button', { name: 'Öğüne ekle' }).click();

  await expect(page.locator('.addons').getByRole('button', { name: /Ayran/ })).toContainText('İçerir ya da içerebilir: Süt');
  await expect(page.locator('.addons').getByRole('button', { name: /Zeytinyağı/ })).not.toContainText('İçerir');

  await items(page).getByRole('button', { name: /: düzenle$/ }).click();
  await page.getByRole('button', { name: 'Yemeği değiştir' }).click();
  const swap = page.getByRole('dialog', { name: 'Bu hangi yemek?' });
  await swap.getByLabel('Doğru yemeği arayın').fill('yoğurt');
  await expect(swap.getByRole('button', { name: /^Yoğurt/ }).first()).toContainText('İçerir ya da içerebilir: Süt');

  // Adı değişen yemek "süt içermez" sayılmaz, bilgisi olmadığı yazar
  await swap.getByLabel('Ya da adını yazın').fill('Anne kompostosu');
  await swap.getByRole('button', { name: 'Adı kaydet' }).click();
  await expect(items(page)).toContainText('Anne kompostosu');
  await items(page).getByRole('button', { name: /: düzenle$/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Alerjen bilgisi yok');
});

test('fotoğraf, yapay zekâ kapalıyken: kart, hemen altında arama, yalnız fotoğrafı kaydetme', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await startWithoutProfile(page);
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  await expect(page.getByRole('heading', { name: 'Tabakta ne var?' })).toBeVisible();
  await expect(page.locator('.ai-card')).toBeVisible();
  const card = (await page.locator('.ai-card').boundingBox())!;
  const search = (await page.getByLabel('Yemek ara').boundingBox())!;
  expect(search.y).toBeGreaterThan(card.y + card.height);
  expect(search.y - card.y - card.height).toBeLessThan(100);

  const only = page.locator('.savebar').getByRole('button', { name: 'Yalnız fotoğrafı kaydet' });
  await expect(only).toBeInViewport({ ratio: 1 });
  await addFood(page, 'ayran', 'Ayran');
  await expect(page.locator('.savebar').getByRole('button', { name: 'Öğünü kaydet' })).toBeVisible();
  await expect(page.locator('.ai-card')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Başka ne vardı?' })).toBeVisible();
});

test('fotoğraf ekranında yapay zekâ inince aynı fotoğraf hemen incelenir', async ({ page }) => {
  // Sahte worker: indirme biter, tek öneri gelir (tests/e2e/photo-flow.spec.ts ile aynı düzen; ikinci ad geliştirme sunucusu içindir)
  const body = `onmessage = (e) => {
    if (e.data.type === 'init') caches.open('tabak-gorsel-siglip2').then((c) => Promise.all(['model.json', 'tabak-ayir-2.onnx'].map((f) => c.put('/sahte/' + f, new Response('{}'))))).then(() => postMessage({ type: 'ready', ms: 1 }));
    if (e.data.type === 'classify') postMessage({ type: 'result', id: e.data.id, ms: 900, guesses: [{ id: 'kuru-fasulye', score: 0.09 }] });
  };`;
  await page.route(/vision\.worker[-.][^/]*$/, (r) => r.fulfill({ contentType: 'text/javascript', body }));
  await startWithoutProfile(page);
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  await page.locator('.ai-card').getByRole('button', { name: /^İndir/ }).click();
  await expect(page.getByRole('button', { name: /^Kuru fasulye/ })).toBeVisible();
  await expect(page.locator('.ai-card')).toBeHidden();
  await expect(items(page)).toBeHidden(); // dokunmadan eklenmez
});

test.describe('gece yarısı', () => {
  const morning = async (page: Page) => {
    await page.clock.setFixedTime(new Date('2026-12-28T08:10:00+03:00'));
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
    });
  };

  test('boş ekran sabaha kalırsa öğün yeni güne yazılır', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-27T22:00:00+03:00') });
    await startWithoutProfile(page);
    await openAddMeal(page);
    await morning(page);
    await expect(page.locator('details.when summary')).toContainText('Kahvaltı, bugün 08:10');
    await expect(page.locator('#meal-date')).toHaveValue('2026-12-28');
  });

  test('başlanmış öğün ve elle seçilen tarih değişmez', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-27T22:00:00+03:00') });
    await startWithoutProfile(page);
    await openAddMeal(page);
    await addFood(page, 'ayran', 'Ayran');
    await morning(page);
    await expect(page.locator('details.when summary')).toContainText('27 Aralık');
    await expect(page.locator('#meal-date')).toHaveValue('2026-12-27');
  });
});

test('barkodu bulunamayan ürün elle yazılınca aynı barkod sonra internetsiz bulunur', async ({ page }) => {
  let calls = 0;
  await page.route(/openfoodfacts\.org/, (r) => {
    calls++;
    return r.fulfill({ status: 404, contentType: 'application/json', body: '{"status":"failure"}' });
  });
  await startWithoutProfile(page);
  await openAddMeal(page);
  const find = async () => {
    await page.getByRole('button', { name: 'Barkod', exact: true }).click();
    await page.getByLabel('Barkod numarası').fill('8690000000005');
    await page.getByRole('button', { name: 'Ürünü bul' }).click();
  };
  await find();
  await page.getByRole('dialog').getByRole('button', { name: 'Özel yemek ekle' }).click();
  const d = page.getByRole('dialog', { name: 'Özel yemek ekle' });
  await d.getByLabel('Yemeğin adı').fill('Deneme bisküvisi');
  await d.getByLabel(/Enerji/).fill('450');
  await d.getByRole('button', { name: 'Yemeği kaydet' }).click();
  await page.getByRole('dialog', { name: 'Deneme bisküvisi' }).getByRole('button', { name: 'Kapat' }).click();
  await find();
  await expect(page.getByRole('dialog', { name: 'Deneme bisküvisi' })).toBeVisible();
  expect(calls).toBe(1);
});

test('aramada bulunmayan yemek: önce USDA listesi, altında özel yemek', async ({ page }) => {
  await startWithoutProfile(page);
  await openAddMeal(page);
  await page.getByLabel('Yemek ara').fill('zzzqx');
  await expect(page.getByText('“zzzqx” listede yok.')).toBeVisible();
  const usda = (await page.getByRole('button', { name: /USDA/ }).boundingBox())!;
  const own = (await page.getByRole('button', { name: 'Özel yemek ekle' }).boundingBox())!;
  expect(own.y).toBeGreaterThan(usda.y);
});
