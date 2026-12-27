import { expect, test } from '@playwright/test';
import { addFood, consumed, createProfile, goal, heroNumber, openAddMeal, openWhen, saveMeal, startWithoutProfile } from './helpers';

test.describe('ana akış', () => {
  test('profil → öğün kaydı → günlük toplam → öğün önerisi', async ({ page }) => {
    await createProfile(page, { age: '35', height: '168', weight: '72,5', sex: 'Kadın', lose: true });

    // Mifflin–St Jeor: 1439 × 1,375 = 1978,6; açık %25 sınırında 494,7 → 1480 kcal
    await expect(goal(page)).toHaveText('1.480 kcal');
    await expect(page.getByText('Kalan', { exact: true })).toBeVisible();
    await expect(heroNumber(page)).toContainText('1.480');
    await expect(page.locator('.macro-protein')).toContainText('0 / 87 g');

    // Türkçe karakter olmadan arama + ev ölçüsü (2 kase = 500 g → 350 kcal)
    await openAddMeal(page);
    await addFood(page, 'corba', 'Mercimek çorbası', { plus: 2 });
    await expect(page.locator('.selected-items')).toContainText('2 kase (500 g)');
    await expect(page.locator('.savebar .totals strong')).toHaveText('350 kcal');
    await saveMeal(page);

    await expect(consumed(page)).toHaveText('350');
    await expect(heroNumber(page)).toContainText('1.130');
    await expect(page.getByRole('heading', { name: 'Öğünler' })).toBeVisible();

    // Öneriler: 2–3 örnek, porsiyon ve tahmini değerleriyle
    const suggestions = page.locator('a.suggestion');
    const count = await suggestions.count();
    expect(count).toBeGreaterThanOrEqual(2);
    expect(count).toBeLessThanOrEqual(3);
    await expect(suggestions.first()).toContainText('kcal');
    await expect(suggestions.first()).toContainText(/\(\d+(,\d+)? g\)/);

    // Öneriyi düzenleyip ekle → toplam artar
    await suggestions.first().click();
    await expect(page.locator('.selected-items li').first()).toBeVisible();
    const added = await page.locator('.savebar .totals strong').innerText();
    await saveMeal(page);
    const addedKcal = Number(added.replace(/\D/g, ''));
    await expect(consumed(page)).toHaveText((350 + addedKcal).toLocaleString('tr-TR'));
  });

  test('gram girişi ve yağ/sos eki', async ({ page }) => {
    await startWithoutProfile(page);
    await openAddMeal(page);
    await addFood(page, 'pilav', 'Pirinç pilavı', { gram: '120' }); // 120 g × 1,70 = 204 kcal
    await page.getByRole('button', { name: /Zeytinyağı/ }).click(); // 1 tatlı kaşığı = 5 g = 44,2 kcal
    await expect(page.locator('.selected-items')).toContainText('120 g');
    await expect(page.locator('.selected-items')).toContainText('1 tatlı kaşığı (5 g)');
    await expect(page.locator('.savebar .totals strong')).toHaveText('248 kcal');
    await saveMeal(page);
    await expect(heroNumber(page)).toContainText('248');
    await expect(page.getByText('Günlük hedef görmek için')).toBeVisible();
  });

  test('öğün düzenleme, başka güne taşıma, silme ve sayfa yenileme', async ({ page }) => {
    await startWithoutProfile(page);
    const yesterday = await page.evaluate(() => {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });

    await openAddMeal(page);
    await addFood(page, 'mercimek corbasi', 'Mercimek çorbası', { plus: 2 });
    await saveMeal(page);
    await expect(heroNumber(page)).toContainText('350');

    // Yenileme sonrası kayıt korunur
    await page.reload();
    await expect(heroNumber(page)).toContainText('350');

    // Porsiyonu düzenle: 2 kase → 1 kase
    await page.locator('a.list-row:not(.suggestion)', { hasText: 'Mercimek çorbası' }).click();
    await page.locator('.selected-items').getByRole('button', { name: /Porsiyonu düzenle/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /azalt/ }).click();
    await dialog.getByRole('button', { name: /azalt/ }).click();
    await dialog.getByRole('button', { name: 'Porsiyonu güncelle' }).click();
    await expect(page.locator('.savebar .totals strong')).toHaveText('175 kcal');
    await saveMeal(page);
    await expect(heroNumber(page)).toContainText('175');

    // Dünkü güne taşı → bugün 0, dün 175
    await page.locator('a.list-row:not(.suggestion)', { hasText: 'Mercimek çorbası' }).click();
    await openWhen(page);
    await page.getByLabel('Tarih').fill(yesterday);
    await saveMeal(page);
    await expect(page).toHaveURL(new RegExp(`#/gun/${yesterday}$`));
    await expect(heroNumber(page)).toContainText('175');
    await page.goto('./#/');
    await expect(heroNumber(page)).toHaveText(/^0\s*kcal$/);

    // Sil → dün 0
    await page.goto(`./#/gun/${yesterday}`);
    await page.locator('a.list-row:not(.suggestion)', { hasText: 'Mercimek çorbası' }).click();
    await page.getByRole('button', { name: 'Öğünü sil' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Öğünü sil' }).click();
    await expect(heroNumber(page)).toHaveText(/^0\s*kcal$/);
    await expect(page.getByText('Henüz öğün yok.')).toBeVisible();

    // Geri al düğmesi silineni geri getirir
    await page.getByRole('button', { name: 'Geri al' }).click();
    await expect(heroNumber(page)).toContainText('175');
  });

  test('özel yemek ekleme ve aramada bulma', async ({ page }) => {
    await startWithoutProfile(page);
    await openAddMeal(page);
    await page.getByLabel('Yemek ara').fill('Teyzemin keşkeği');
    await page.getByRole('button', { name: 'Özel yemek ekle' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Yemeğin adı')).toHaveValue('Teyzemin keşkeği');
    await dialog.getByLabel('Ölçü adı').fill('kase');
    await dialog.getByLabel('Ölçü gramajı').fill('300');
    await dialog.getByLabel(/Enerji/).fill('420');
    await dialog.getByLabel('Protein').fill('24');
    await dialog.getByRole('button', { name: 'Yemeği kaydet' }).click();
    // Kaydedince doğrudan porsiyon seçimi açılır
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Öğüne ekle' })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Öğüne ekle' }).click();
    await expect(page.locator('.savebar .totals strong')).toHaveText('420 kcal');
    await saveMeal(page);

    await openAddMeal(page);
    // Türkçe karakter olmadan ve kelime başından arama
    await page.getByLabel('Yemek ara').fill('teyzemin kesk');
    await expect(page.locator('#food-results')).toContainText('Teyzemin keşkeği');
  });

  test('kaydetmeden çıkışta uyarı verir', async ({ page }) => {
    await startWithoutProfile(page);
    await openAddMeal(page);
    await addFood(page, 'ayran', 'Ayran');
    await page.getByRole('button', { name: 'Geri' }).click();
    await expect(page.getByRole('dialog', { name: 'Kaydetmeden çıkılsın mı?' })).toBeVisible();
    await page.getByRole('button', { name: 'Vazgeç' }).click();
    await expect(page.getByRole('heading', { name: 'Öğün ekle' })).toBeVisible();
  });
});

test('onboarding: adım doğrulanır, geri dönünce girilenler durur', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Profil oluştur' }).click();
  await expect(page.getByText('Adım 1 / 3')).toBeVisible();
  await page.getByRole('button', { name: 'Devam' }).click();
  await expect(page.getByText('Yaşınızı tam sayı olarak girin (ör. 34).')).toBeVisible();
  await expect(page.getByLabel('Yaş')).toBeFocused();
  await page.getByLabel('Yaş').fill('40');
  await page.getByLabel('Boy').fill('170');
  await page.getByLabel('Kilo', { exact: true }).fill('70');
  await page.getByRole('button', { name: 'Devam' }).click();
  await expect(page.getByText('Adım 2 / 3')).toBeFocused();
  await page.getByRole('button', { name: 'Önceki adım' }).click();
  await expect(page.getByLabel('Yaş')).toHaveValue('40');
});

test.describe('uygunluk', () => {
  test('18 yaş altında otomatik zayıflama hedefi ve açık üretilmez; uzman hedefi girilebilir', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('link', { name: 'Profil oluştur' }).click();
    await page.getByLabel('Yaş').fill('16');
    await page.getByLabel('Boy').fill('165');
    await page.getByLabel('Kilo', { exact: true }).fill('70');
    await page.getByRole('button', { name: 'Devam' }).click();
    await expect(page.getByText('18 yaşından küçükler için otomatik hedef ve kalori açığı hesaplanmaz.')).toBeVisible();
    await page.getByRole('button', { name: 'Devam' }).click();
    await expect(page.getByRole('radio', { name: 'Kilo vermek' })).toBeDisabled();
    await expect(page.getByText('18 yaşından küçükler için otomatik hedef ve kalori açığı hesaplanmaz.')).toBeVisible();
    await page.getByRole('button', { name: 'Profili kaydet' }).click();

    await expect(page.getByText('Bugün alınan')).toBeVisible();
    await expect(page.getByText('Kalan', { exact: true })).toHaveCount(0);

    // Uzmanın verdiği hedef
    await page.goto('./#/ayarlar/profil');
    await page.getByText('Uzmanımın verdiği hedefleri gireceğim').click();
    await page.getByLabel('Günlük enerji').fill('2100');
    await page.getByRole('button', { name: 'Profili kaydet' }).click();
    await expect(page.getByRole('heading', { name: 'Ayarlar', level: 1 })).toBeVisible();
    await page.goto('./#/');
    await expect(goal(page)).toHaveText('2.100 kcal');
  });

  test('hamilelik bildirildiğinde kilo verme kapanır', async ({ page }) => {
    await page.goto('./#/ayarlar/profil');
    await page.getByLabel('Yaş').fill('30');
    await page.getByLabel('Boy').fill('165');
    await page.getByLabel('Kilo', { exact: true }).fill('70');
    await page.getByText('Kilo vermek', { exact: true }).click();
    await page.getByText('Hamileyim ya da emziriyorum').click();
    await expect(page.getByRole('radio', { name: 'Kilo vermek' })).toBeDisabled();
    await expect(page.getByRole('radio', { name: 'Kilomu korumak' })).toBeChecked();
    await expect(page.getByText('Hamilelik veya emzirme döneminde otomatik hedef ve kalori açığı hesaplanmaz.')).toBeVisible();
  });
});

test('profilsiz başlayınca Bugün ekranı en üstten açılır', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 440 }); // yan tutulan ya da çok kısa ekran: kişi kaydırarak ulaşır
  await page.goto('./');
  const start = page.getByRole('button', { name: 'Profilsiz başla' });
  await start.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await start.click();
  // exact: karşılama ekranındaki "Bugün ne yediniz?" de eşleşirse ölçüm geçişten önce yapılır
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1, exact: true })).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('geliştirici yapay zekâ ekranı yayınlanan sürümde yoktur', async ({ page, request }) => {
  await page.goto('./#/gelistirici');
  await expect(page.getByRole('heading', { name: 'Sayfa bulunamadı' })).toBeVisible();
  // Yerel uç da yoktur: istek uygulamanın sayfasına ya da 404'e düşer, sağlayıcıya gitmez
  const r = await request.post('/__ai-lab/analiz?saglayici=chatgpt', { headers: { 'x-tabak-ai-lab': '1' }, data: 'x' });
  expect(r.headers()['content-type'] ?? '').not.toContain('json');
});
