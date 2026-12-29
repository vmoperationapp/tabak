import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { addFood, consumed, createProfile, idbCount, openAddMeal, saveMeal, startWithoutProfile } from './helpers';

// Tüm veriler sentetiktir.
const person = { age: '38', height: '168', weight: '74', sex: 'Kadın' as const, lose: true };

async function setPreferences(page: Page, ...chips: (string | RegExp)[]) {
  await page.goto('./#/ayarlar/tercihler');
  for (const c of chips) await page.getByLabel(c, { exact: true }).check();
  await page.getByRole('button', { name: /kaydet/i }).click();
  await expect(page.getByRole('heading', { name: 'Ayarlar', level: 1 })).toBeVisible();
}

test('haftalık plan: doldur → yenene kadar sayılmaz → Yedim → geri al → alışveriş listesi', async ({ page }) => {
  await createProfile(page, person);
  await page.goto('./#/plan');
  await page.getByRole('button', { name: 'Planı doldur' }).click();
  await expect(page.locator('.plan-day .list-row')).toHaveCount(21);
  expect(await idbCount(page, 'plans')).toBe(21);

  await page.goto('./#/');
  await expect(consumed(page)).toHaveText('0');
  await page.getByRole('button', { name: 'Öğle: yedim, günlüğe ekle' }).click();
  await expect(consumed(page)).not.toHaveText('0');
  expect(await idbCount(page, 'plans')).toBe(20);
  await page.getByRole('button', { name: 'Geri al' }).click();
  await expect(consumed(page)).toHaveText('0');
  expect(await idbCount(page, 'plans')).toBe(21);

  await page.goto('./#/plan');
  await page.locator('.plan-day .list-row').first().click();
  const before = await page.getByRole('dialog').getByRole('heading').innerText();
  await page.getByRole('dialog').getByRole('button', { name: 'Başka bir öneri getir' }).click();
  await expect(page.getByRole('dialog').getByRole('heading')).not.toHaveText(before);
  await page.getByRole('dialog').getByRole('button', { name: 'Kapat' }).click();

  await page.getByRole('button', { name: 'Listeyi hazırla' }).click();
  await page.goto('./#/alisveris');
  const boxes = page.locator('.check-row input[type=checkbox]');
  await expect(boxes.first()).toBeVisible();
  const n = await boxes.count();
  expect(n).toBeGreaterThan(10);
  await boxes.first().click(); // işaretlenen kalem listenin sonuna iner
  await expect(page.getByText(`${n - 1} kalem kaldı.`)).toBeVisible();
  await page.getByLabel('Listeye ekle').fill('Peçete');
  await page.getByRole('button', { name: 'Ekle', exact: true }).click();
  await expect(page.getByText(`${n} kalem kaldı.`)).toBeVisible();
  await page.reload();
  await expect(page.getByText(`${n} kalem kaldı.`)).toBeVisible();
});

test('planda alerjen ve vejetaryen tercihi uygulanır; aramada uyarı çıkar ve gizlenebilir', async ({ page }) => {
  await createProfile(page, person);
  await setPreferences(page, 'Süt');
  await page.goto('./#/tarif');
  await expect(page.getByRole('heading', { name: 'Tarifler', level: 1 })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Cacık');

  await openAddMealAt(page);
  await page.getByLabel('Yemek ara').fill('beyaz peynir');
  const row = page.locator('#food-results li').filter({ hasText: 'Beyaz peynir' }).first();
  await expect(row).toContainText('İçerir ya da içerebilir: Süt');
  await page.getByText('Tercihlerime uymayanları gizle').click();
  await expect(page.locator('#food-results li').filter({ hasText: 'Beyaz peynir' })).toHaveCount(0);
  await expect(page.getByText(/sonuç gizlendi/)).toBeVisible();
});

test('vegan ve domuz eti tercihleri aramada, tariflerde ve planda uygulanır', async ({ page }) => {
  await createProfile(page, person);
  await setPreferences(page, /^Vegan/, /^Domuz eti yemem/);
  await page.goto('./#/ayarlar/tercihler');
  await expect(page.getByLabel(/^Vegan/)).toBeChecked();
  await expect(page.getByLabel(/^Domuz eti yemem/)).toBeChecked();

  await openAddMealAt(page);
  const find = async (q: string, name: string) => {
    await page.getByLabel('Yemek ara').fill(q);
    return page.locator('#food-results li').filter({ hasText: name }).first();
  };
  await expect(await find('köfte', 'köfte')).toContainText('Et veya et suyu içerir');
  await expect(await find('beyaz peynir', 'Beyaz peynir')).toContainText('Süt, yumurta veya bal içerir');

  await page.goto('./#/plan');
  await page.getByRole('button', { name: 'Planı doldur' }).click();
  await expect(page.locator('.plan-day .list-row')).toHaveCount(21);
  const plan = page.locator('main');
  for (const bad of ['Yumurta', 'Peynir', 'Tavuk', 'Köfte', 'Balık', 'Ayran', 'Bal,']) await expect(plan).not.toContainText(bad);
});

test('tercih ekranı açıkken kayıt değişirse form eski değerle kalmaz', async ({ page, context }) => {
  await createProfile(page, person);
  const other = await context.newPage();
  await other.goto('./#/ayarlar/tercihler');
  await expect(other.getByLabel(/^Vegan/)).not.toBeChecked();
  await setPreferences(page, /^Vegan/);
  // Eski form kalsaydı buradan kaydetmek yeni tercihi silerdi
  await expect(other.getByLabel(/^Vegan/)).toBeChecked();
  await other.close();
});

async function openAddMealAt(page: Page) {
  await page.goto('./#/');
  await openAddMeal(page);
}

test('kendi tarifi: oluştur → öğüne ekle → düzenleyince tarif kaybolmaz', async ({ page }) => {
  await startWithoutProfile(page);
  await page.goto('./#/tarif/yeni');
  await page.getByRole('button', { name: 'Tarifi kaydet' }).click();
  await expect(page.getByText('Tarifin adını yazın.')).toBeVisible();
  await page.getByLabel('Tarifin adı').fill('Deneme pilavı');
  for (const [q, g] of [['pirinç', '200'], ['tereyağı', '30']] as const) {
    await page.getByLabel('Malzeme ekle').fill(q);
    await page.getByRole('list', { name: 'Arama sonuçları' }).getByRole('button').first().click();
    const d = page.getByRole('dialog');
    if (await d.getByText('Gram', { exact: true }).isVisible()) await d.getByText('Gram', { exact: true }).click();
    await d.getByLabel('Miktar').fill(g);
    await d.getByRole('button', { name: 'Tarife ekle' }).click();
    await expect(d).toBeHidden();
  }
  await page.getByLabel(/Pişmiş toplam ağırlık/).fill('600');
  await expect(page.getByText(/1 porsiyon ≈ 150 g/)).toBeVisible();
  await page.getByRole('button', { name: 'Tarifi kaydet' }).click();
  await expect(page.getByRole('heading', { name: 'Deneme pilavı', level: 1 })).toBeVisible();

  await page.goto('./#/ayarlar/yemekler');
  await page.getByRole('button', { name: 'Deneme pilavı yemeğini düzenle' }).click();
  await expect(page.getByRole('heading', { name: 'Tarifi düzenle', level: 1 })).toBeVisible();
  await page.getByLabel('Tarifin adı').fill('Tereyağlı pilavım');
  await page.getByRole('button', { name: 'Tarifi kaydet' }).click();
  await expect(page.getByRole('heading', { name: 'Tereyağlı pilavım', level: 1 })).toBeVisible();
  await expect(page.locator('main')).toContainText('200 g');

  await openAddMealAt(page);
  await addFood(page, 'pilavım', 'Tereyağlı pilavım');
  await saveMeal(page);
  await expect(page.locator('main')).toContainText('Tereyağlı pilavım');
});

test('tarif malzemeleri liste olarak yapıştırılır', async ({ page }) => {
  await startWithoutProfile(page);
  await page.goto('./#/tarif/yeni');
  await page.getByLabel('Tarifin adı').fill('Kek');
  await page.getByRole('button', { name: 'Listeyi yazın ya da yapıştırın' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Malzeme listesi').fill('3 yumurta\n1 su bardağı şeker\n2 su bardağı un\n1 çay bardağı sıvı yağ\n1 paket vanilya');
  await d.getByRole('button', { name: 'Malzemeleri bul' }).click();
  await expect(d.getByText(/Anlaşılamayan: .*vanilya/)).toBeVisible();
  await d.getByRole('button', { name: '4 malzemeyi ekle' }).click();
  await expect(d).toBeHidden();
  await page.getByLabel(/Pişmiş toplam ağırlık/).fill('600');
  await page.getByRole('button', { name: 'Tarifi kaydet' }).click();
  await expect(page.getByRole('heading', { name: 'Kek', level: 1 })).toBeVisible();
  await expect(page.locator('main')).toContainText('150 g');
});

test('yazarak ekleme: bulunanlar onaydan sonra eklenir, anlaşılamayan söylenir', async ({ page }) => {
  await createProfile(page, person);
  await openAddMeal(page);
  await page.getByRole('button', { name: 'Yaz, söyle' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Ne yediniz?').fill('2 yumurta, bir bardak çay ve zerde');
  await d.getByRole('button', { name: 'Yemekleri bul' }).click();
  await expect(d.getByRole('list', { name: 'Bulunan yemekler' }).locator('.title')).toHaveText(['Haşlanmış yumurta', 'Çay (şekersiz)']);
  await expect(d.getByText(/Anlaşılamayan: .*zerde/)).toBeVisible();
  await expect(page.locator('.item')).toHaveCount(0);
  expect(await idbCount(page, 'meals')).toBe(0);
  await d.getByRole('button', { name: '2 yemeği ekle' }).click();
  await saveMeal(page);
  await expect(consumed(page)).toHaveText('156');
});

test('metinle etiket girişi, eksik tabloda önceki değerler korunur', async ({ page }) => {
  await startWithoutProfile(page);
  await page.goto('./#/ekle');
  await page.getByLabel('Yemek ara').fill('zzz bisküvi');
  await page.getByRole('button', { name: 'Özel yemek ekle' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Besin tablosunu yapıştır').click();
  const text = dialog.getByLabel('100 g için enerji, yağ, karbonhidrat ve protein');
  const apply = dialog.getByRole('button', { name: 'Değerleri forma aktar' });
  await text.fill('Enerji ve Besin Öğeleri      100 g\nEnerji (kJ/kcal)   2098/501\nYağ (g)   24,0\nKarbonhidrat (g)   62,5\nLif (g)   3,1\nProtein (g)   7,4');
  await apply.click();
  await expect(dialog.locator('[name=kcal]')).toHaveValue('501');
  await expect(dialog.locator('[name=protein]')).toHaveValue(/7[,.]4/);
  await text.fill('100 g\nEnerji 90 kcal');
  await apply.click();
  await expect(dialog.getByText(/Form değişmedi/)).toBeVisible();
  await expect(dialog.locator('[name=kcal]')).toHaveValue('501');
});

test('geçmişte yemek arama ve gün kaydını açma', async ({ page }) => {
  await createProfile(page, person);
  await openAddMeal(page);
  await addFood(page, 'lahmacun', 'Lahmacun');
  await saveMeal(page);
  await page.goto('./#/gecmis');
  const search = page.getByLabel('Geçmişte yemek ara');
  await search.fill('mercimek');
  await expect(page.locator('.day-row')).toHaveCount(0);
  await expect(page.getByText('Bu yemek geçmişte bulunamadı.')).toBeVisible();
  await search.fill('LAHMACUN');
  await expect(page.locator('.day-row')).toContainText('Lahmacun');
  await search.fill('');
  await expect(page.locator('.day-row')).toHaveCount(1);
  await page.locator('.day-row').click();
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
});

test('rapor: hafta ve ay, CSV indirme', async ({ page }, testInfo) => {
  await createProfile(page, person);
  await openAddMeal(page);
  await addFood(page, 'lahmacun', 'Lahmacun');
  await saveMeal(page);
  await page.goto('./#/gecmis');
  await page.getByRole('link', { name: 'Haftalık ve aylık rapor' }).click();
  await expect(page.locator('main')).toContainText('368 kcal');
  await page.getByRole('link', { name: 'Ay', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Ay', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('main')).toContainText('Lahmacun');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Öğünleri tabloya aktar (CSV)' }).click();
  const file = testInfo.outputPath('ogunler.csv');
  await (await dl).saveAs(file);
  const lines = (await readFile(file, 'utf8')).trim().split('\r\n');
  expect(lines).toHaveLength(2);
  expect(lines[1]).toContain(';Lahmacun;160,0;368;');
});

test('şifreli yedek: yanlış parola kayıtlara dokunmaz, doğru parola geri yükler', async ({ page }, testInfo) => {
  await createProfile(page, person);
  await page.goto('./#/plan');
  await page.getByRole('button', { name: 'Planı doldur' }).click();
  await expect(page.locator('.plan-day .list-row')).toHaveCount(21);
  await page.goto('./#/ayarlar/yedek');
  await page.getByText('Parola ile şifrele').click();
  await page.getByLabel('Parola', { exact: true }).fill('kisa');
  await page.getByRole('button', { name: 'Yedeği indir' }).click();
  await expect(page.getByText('Parola en az 8 karakter olmalı.')).toBeVisible();
  await page.getByLabel('Parola', { exact: true }).fill('deneme-parolası');
  await page.getByLabel('Parola (yeniden)').fill('deneme-parolası');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Yedeği indir' }).click();
  const download = await dl;
  expect(download.suggestedFilename()).toMatch(/-sifreli\.json$/);
  const file = testInfo.outputPath('sifreli.json');
  await download.saveAs(file);
  const text = await readFile(file, 'utf8');
  expect(text).toContain('tabak-sifreli');
  expect(text).not.toContain('heightCm');

  await page.goto('./#/plan');
  await page.getByRole('button', { name: 'Bu 7 günün planını temizle' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Planı temizle' }).click();
  await expect(page.locator('.plan-day .list-row')).toHaveCount(0);

  await page.goto('./#/ayarlar/yedek');
  await page.getByLabel('Yedek dosyası seç').setInputFiles(file);
  await page.getByLabel('Bu yedeğin parolası').fill('yanlış-parola');
  await page.getByRole('button', { name: 'Yedeği aç' }).click();
  await expect(page.getByText('Parola yanlış ya da dosya bozuk. Kayıtlarınız değişmedi.')).toBeVisible();
  expect(await idbCount(page, 'plans')).toBe(0);
  await page.getByLabel('Bu yedeğin parolası').fill('deneme-parolası');
  await page.getByRole('button', { name: 'Yedeği aç' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'haftalık plan (21 öğün)' })).toBeVisible();
  await page.getByRole('button', { name: 'Geri yükle' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Evet, geri yükle' }).click();
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
  expect(await idbCount(page, 'plans')).toBe(21);
});

test('hatırlatıcı takvim dosyası, kilo aktarma ve hata kaydı', async ({ page }, testInfo) => {
  await startWithoutProfile(page);
  await page.goto('./#/ayarlar/hatirlatici');
  await page.getByText('Su molası hatırlatıcısı').click();
  await page.getByLabel('Kahvaltı saati').fill('09:15');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Takvime ekle (8 hatırlatıcı)' }).click();
  const file = testInfo.outputPath('hatirlatici.ics');
  await (await dl).saveAs(file);
  const ics = await readFile(file, 'utf8');
  expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(8);
  expect(ics).toMatch(/DTSTART:\d{8}T091500\r\n/);

  await page.goto('./#/kilo');
  await page.getByRole('button', { name: 'Kilo kayıtlarını içe aktar' }).click();
  await page.getByLabel('Kilo dosyası seç').setInputFiles({ name: 'kilo.csv', mimeType: 'text/csv', buffer: Buffer.from('Tarih;Kilo\n01.03.2026;80,4\n2026-03-02;80,1\n') });
  await expect(page.getByText('2 yeni ölçüm bulundu.')).toBeVisible();
  await page.getByRole('button', { name: 'Kayıtları ekle' }).click();
  await expect(page.getByText('2 kayıt', { exact: true })).toBeVisible();
  await expect(page.locator('main')).toContainText('80,4 kg');

  await page.evaluate(() => { setTimeout(() => { throw new Error('sentetik hata'); }); });
  await expect.poll(() => idbCount(page, 'errors')).toBe(1);
  await page.goto('./#/ayarlar/bilgi');
  await page.getByRole('link', { name: /Hata kayıtları/ }).click();
  await expect(page.locator('main')).toContainText('Error: sentetik hata');
  await page.getByRole('button', { name: 'Hata kayıtlarını sil' }).click();
  await expect(page.getByText('Hata kaydı yok.')).toBeVisible();
});

test('mikrofon düğmesi kendiliğinden sorgu yapmaz: sayfa açılınca sekme çökmez', async ({ page }) => {
  let crashed = false;
  page.on('crash', () => { crashed = true; });
  await startWithoutProfile(page);
  await openAddMeal(page);
  await page.getByRole('button', { name: 'Yaz, söyle' }).click();
  await expect(page.getByLabel('Ne yediniz?')).toBeVisible();
  await page.waitForTimeout(500);
  expect(crashed).toBe(false);
});

test('elle plan: gelecek güne öğün, düzenleme ve tariften plana ekleme', async ({ page }) => {
  await createProfile(page, person);
  await page.goto('./#/plan');
  await page.getByRole('link', { name: /için kendim ekleyeyim$/ }).nth(2).click();
  await expect(page.getByRole('heading', { name: 'Plana öğün ekle', level: 1 })).toBeVisible();
  // Boş plan kaydedilemez: yemek seçilmeden kayıt düğmesi yoktur
  await expect(page.getByRole('button', { name: 'Plana kaydet' })).toHaveCount(0);
  await addFood(page, 'lahmacun', 'Lahmacun');
  await page.locator('.savebar').getByRole('button', { name: 'Plana kaydet' }).click();
  await expect(page.getByRole('heading', { name: 'Haftalık plan', level: 1 })).toBeVisible();
  await expect(page.locator('.plan-day').nth(2)).toContainText('Lahmacun');
  expect(await idbCount(page, 'meals')).toBe(0);

  await page.locator('.plan-day .list-row').first().click();
  // Gelecek gün için "Yedim" sunulmaz
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Yedim, günlüğe ekle' })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('link', { name: 'Düzenle' }).or(page.getByRole('dialog').getByRole('button', { name: 'Düzenle' })).click();
  await expect(page.getByRole('heading', { name: 'Planı düzenle', level: 1 })).toBeVisible();
  // Düzenlerken bütün yemekler çıkarılırsa kaydedilmez, nedeni yazılır
  await page.getByRole('button', { name: 'Lahmacun kalemini çıkar' }).click();
  await page.locator('.savebar').getByRole('button', { name: 'Plana kaydet' }).click();
  await expect(page.getByText('Plana yazmak için en az bir yemek seçin.')).toBeVisible();
  expect(await idbCount(page, 'plans')).toBe(1);
  await addFood(page, 'lahmacun', 'Lahmacun');
  await addFood(page, 'ayran', 'Ayran');
  await page.locator('.savebar').getByRole('button', { name: 'Plana kaydet' }).click();
  await expect(page.locator('.plan-day').nth(2)).toContainText('Ayran');
  expect(await idbCount(page, 'plans')).toBe(1);

  await page.goto('./#/tarif/karniyarik');
  await page.getByRole('link', { name: 'Plana ekle' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Öğüne ekle' }).click();
  await page.locator('.savebar').getByRole('button', { name: 'Plana kaydet' }).click();
  await expect(page.locator('main')).toContainText('Karnıyarık');
  expect(await idbCount(page, 'plans')).toBe(2);
});

test('alışverişte çok satırlı ekleme, geri alma ve alınanları gizleme', async ({ page }) => {
  await startWithoutProfile(page);
  await page.goto('./#/alisveris');
  const field = page.getByLabel('Listeye ekle');
  const add = page.getByRole('button', { name: 'Ekle', exact: true });
  await field.fill('Süt');
  await add.click();
  const milk = page.getByRole('checkbox', { name: 'Süt' });
  await milk.click();
  await expect(milk).toBeChecked();
  await field.fill('• 1,5 kg elma\n- Ekmek\n3. Su, Yoğurt');
  await add.click();
  await expect(page.getByText('4 kalem kaldı.')).toBeVisible();
  await expect(page.getByText('1,5 kg elma', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Geri al', exact: true }).click();
  await expect(page.locator('.check-row')).toHaveCount(1);
  await page.getByLabel('Alınanları gizle').check();
  await expect(page.locator('.aisle')).toHaveCount(0);
  await page.getByLabel('Alınanları gizle').uncheck();
  await expect(milk).toBeChecked();
});
