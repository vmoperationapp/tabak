import { expect, test, type Page } from '@playwright/test';

// Profil, hedef, plan, kilo ve su ekranlarının düzeltmeleri. Bütün veriler sentetiktir.

type Row = Record<string, unknown>;

const person = (over: Row = {}): Row => ({
  id: 'me', sex: 'female', age: 30, heightCm: 165, weightKg: 70, activity: 'light', goal: 'maintain', pace: 0.5,
  eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false },
  targetsMode: 'auto', water: { goalMl: 2000, source: 'self' }, allergens: [], pantry: [], vegetarian: false, createdAt: 1, updatedAt: 1, ...over,
});

async function rows(page: Page, store: string): Promise<Row[]> {
  return page.evaluate(
    (s) =>
      new Promise<Row[]>((ok) => {
        const r = indexedDB.open('tabak');
        r.onsuccess = () => {
          const q = r.result.transaction(s).objectStore(s).getAll();
          q.onsuccess = () => {
            r.result.close();
            ok(q.result);
          };
        };
      }),
    store,
  );
}

async function put(page: Page, data: Record<string, Row[]>) {
  await page.evaluate(
    (d) =>
      new Promise<void>((ok, no) => {
        const r = indexedDB.open('tabak');
        r.onsuccess = () => {
          const tx = r.result.transaction(Object.keys(d), 'readwrite');
          for (const [s, list] of Object.entries(d)) for (const x of list) tx.objectStore(s).put(x);
          tx.oncomplete = () => {
            r.result.close();
            ok();
          };
          tx.onerror = () => no(tx.error);
        };
      }),
    data,
  );
}

/** Uygulamayı açar, kayıtları yazar ve verilen ekranı baştan yükler */
async function start(page: Page, screen: string, data: Record<string, Row[]> = { profile: [person()] }) {
  await page.goto('./');
  await expect(page.locator('h1').first()).toBeVisible();
  await put(page, { settings: [{ key: 'onboarded', value: true }], ...data });
  await page.goto(`./#${screen}`);
  await page.reload();
}

test('profil kaydedilince beslenme tercihi, alerjen ve su sınırı kalır', async ({ page }) => {
  await start(page, '/ayarlar/profil', {
    profile: [person({ diet: 'balik', noPork: true, allergens: ['sut'], pantry: ['mercimek'], water: { goalMl: 1500, source: 'doctor', doctorKind: 'max' } })],
  });
  await page.getByLabel('Kilo', { exact: true }).fill('69');
  await page.getByRole('button', { name: 'Profili kaydet' }).click();
  await expect(page.getByRole('heading', { name: 'Ayarlar', level: 1 })).toBeVisible();
  expect((await rows(page, 'profile'))[0]).toMatchObject({
    weightKg: 69, diet: 'balik', noPork: true, allergens: ['sut'], pantry: ['mercimek'], water: { goalMl: 1500, source: 'doctor', doctorKind: 'max' },
  });
});

/** Cihazın yerel gününe göre gün anahtarı */
const day = (page: Page, add = 0) =>
  page.evaluate((n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, add);

test('risk sonradan bildirilince önerilen plan için sorulur, kendi eklenen plan kalır', async ({ page }) => {
  await page.goto('./');
  const date = await day(page, 1);
  await start(page, '/ayarlar/profil', {
    profile: [person()],
    plans: [
      { id: 'oneri', date, type: 'ogle', items: [], templateId: 'x', createdAt: 1 },
      { id: 'kendi', date, type: 'aksam', items: [], createdAt: 1 },
    ],
  });
  await page.getByText('Hamileyim ya da emziriyorum').click();
  await page.getByRole('button', { name: 'Profili kaydet' }).click();
  const dialog = page.getByRole('dialog', { name: 'Önerilen plan silinsin mi?' });
  await dialog.getByRole('button', { name: 'Planı sil' }).click();
  await expect(page.getByRole('heading', { name: 'Ayarlar', level: 1 })).toBeVisible();
  expect((await rows(page, 'plans')).map((p) => p.id)).toEqual(['kendi']);
});

test('riskli profilde otomatik plan yapılmaz', async ({ page }) => {
  await start(page, '/plan', { profile: [person({ eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: true, medicalDiet: false } })] });
  await expect(page.getByText('Bu profilde otomatik öğün planı yapılmaz.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Planı doldur' })).toHaveCount(0);
});

test('hedefi olmayanda plan yalnız fikir verir', async ({ page }) => {
  await start(page, '/plan', { profile: [] });
  await expect(page.getByText('Hedefiniz yok; bu plan yalnız fikir verir.')).toBeVisible();
});

test('kişi sayısı sınır dışındaysa düzeltilmez, hata gösterilir', async ({ page }) => {
  await start(page, '/plan');
  await page.getByRole('button', { name: 'Planı doldur' }).click();
  const people = page.getByLabel('Kaç kişi için?', { exact: true });
  const error = page.getByText('1 ile 20 arasında bir tam sayı yazın.');
  const prepare = page.getByRole('button', { name: 'Listeyi hazırla' });
  for (const wrong of ['99', '0', '2,5', '']) {
    await people.fill(wrong);
    await people.blur();
    await expect(people).toHaveValue(wrong);
    await expect(people).toHaveAttribute('aria-invalid', 'true');
    await expect(error).toBeVisible();
    await expect(prepare).toBeDisabled();
  }
  await people.fill('4');
  await expect(error).toHaveCount(0);
  await expect(prepare).toBeEnabled();
  await people.fill('99');
  await page.getByRole('button', { name: 'Kaç kişi için?: artır' }).click();
  await expect(people).toHaveValue('5');
  await expect(error).toHaveCount(0);
});

test('Kilo ekranı gece yarısı yeni güne geçer', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-05-10T23:58:00+03:00') });
  await start(page, '/kilo');
  await expect(page.getByLabel('Tarih')).toHaveValue('2026-05-10');
  await page.clock.runFor(4 * 60_000);
  await expect(page.getByLabel('Tarih')).toHaveValue('2026-05-11');
});

test('aynı güne ikinci tartı söylenir ve geri alınır', async ({ page }) => {
  await page.goto('./');
  const date = await day(page);
  await start(page, '/kilo', { profile: [person()], weights: [{ date, kg: 70, createdAt: 1, updatedAt: 1 }] });
  await expect(page.getByText(/Bu gün için 70(,0)? kg kayıtlı/)).toBeVisible();
  await page.getByLabel('Kilo', { exact: true }).fill('71');
  await page.getByRole('button', { name: 'Kiloyu kaydet' }).click();
  await expect(page.getByText(/70(,0)? kg yerine 71(,0)? kg yazıldı\./)).toBeVisible();
  expect((await rows(page, 'weights'))[0]).toMatchObject({ date, kg: 71 });
  await page.getByRole('button', { name: 'Geri al' }).click();
  await expect.poll(async () => (await rows(page, 'weights'))[0]?.kg).toBe(70);
});

test('lb dosyası kilograma çevrilir; geri alınca profil kilosu da döner', async ({ page }) => {
  await start(page, '/kilo');
  await page.getByRole('button', { name: 'Kilo kayıtlarını içe aktar' }).click();
  await page.locator('input[name="weight-file"]').setInputFiles({
    name: 'kilo.csv', mimeType: 'text/csv', buffer: Buffer.from('Date,Weight (lb),Fat (%)\n01/13/2026,"160.0",25\n01/20/2026,"158.0",24\n'),
  });
  await expect(page.getByText(/İlk: .*72,6 kg/)).toBeVisible();
  await expect(page.getByText(/Son: .*71,7 kg/)).toBeVisible();
  await page.getByRole('button', { name: 'Kayıtları ekle' }).click();
  await expect.poll(async () => (await rows(page, 'weights')).length).toBe(2);
  await expect.poll(async () => Math.round(Number((await rows(page, 'profile'))[0].weightKg) * 10) / 10).toBe(71.7);
  await page.getByRole('button', { name: 'Geri al' }).click();
  await expect.poll(async () => (await rows(page, 'weights')).length).toBe(0);
  expect((await rows(page, 'profile'))[0].weightKg).toBe(70);
});

test('su miktarına litre yazılırsa kaydedilmez, söylenir', async ({ page }) => {
  await start(page, '/');
  await page.getByRole('button', { name: 'Başka', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Miktar', { exact: true }).fill('2');
  await dialog.getByRole('button', { name: 'Suyu ekle' }).click();
  await expect(dialog.getByText('Miktarı mililitre yazın; 1 litre 1.000 ml’dir.')).toBeVisible();
  expect(await rows(page, 'water')).toEqual([]);
});

test('profilde kaydedilmemiş değişiklik varken çıkış sorulur', async ({ page }) => {
  await start(page, '/ayarlar/profil');
  await page.getByLabel('Kilo', { exact: true }).fill('69');
  await page.getByRole('link', { name: 'Bugün' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Kaydetmeden çıkılsın mı?' });
  await expect(dialog).toContainText('Profildeki değişiklikler kaydedilmez.');
  await expect(page.getByLabel('Kilo', { exact: true })).toHaveValue('69');
});

test('İngilizcede kilo lb, boy ft ve inç girilir; kayıt kg ve cm kalır', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tabak-dil', 'en');
    localStorage.setItem('tabak-birim', 'us');
  });
  await start(page, '/ayarlar/profil');
  await expect(page.getByRole('radio', { name: 'lb and ft' })).toBeChecked();
  await expect(page.getByLabel('Inches')).toHaveValue('5');
  await page.getByLabel('Weight', { exact: true }).fill('150');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect.poll(async () => Math.round(Number((await rows(page, 'profile'))[0].weightKg) * 10) / 10).toBe(68);
  expect((await rows(page, 'profile'))[0].heightCm).toBe(165);
});
