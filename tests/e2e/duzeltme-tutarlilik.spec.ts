import { expect, test, type Page } from '@playwright/test';

// Ekranların birbirini tutması: alerjen uyarısı, kilo sınırı, gram yazımı, alınan + kalan, uzman hedefi. Bütün veriler sentetiktir.

type Row = Record<string, unknown>;

const person = (over: Row = {}): Row => ({
  id: 'me', sex: 'female', age: 30, heightCm: 165, weightKg: 70, activity: 'light', goal: 'maintain', pace: 0.5,
  eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false },
  targetsMode: 'auto', water: { goalMl: 2000, source: 'self' }, allergens: [], pantry: [], vegetarian: false, createdAt: 1, updatedAt: 1, ...over,
});
const manual = (kcal: number) => ({ targetsMode: 'manual', manual: { kcal } });
const disorder = { pregnantOrBreastfeeding: false, eatingDisorderHistory: true, medicalDiet: false };
const meal = (date: string, kcal: number, over: Row = {}): Row => ({
  id: `m-${date}-${kcal}`, date, time: '00:01', type: 'ogle', createdAt: 1, updatedAt: 1,
  items: [{ uid: `u-${kcal}`, foodId: 'ozel-1', name: 'Deneme böreği', per100: { kcal, protein: 10, carb: 20, fat: 5 }, measureLabel: 'gram', measureGrams: 1, quantity: 100, grams: 100 }], ...over,
});
const own: Row = { id: 'ozel-1', name: 'Deneme böreği', category: 'ana_yemek', per100: { kcal: 250, protein: 8, carb: 30, fat: 10 }, measures: [{ label: 'dilim', grams: 80 }], vegetarian: false, source: 'ozel', createdAt: 1, updatedAt: 1 };

/** Uygulamayı açar, kayıtları yazar ve verilen ekranı baştan yükler */
async function start(page: Page, screen: string, data: Record<string, Row[]>, lang = 'tr') {
  await page.goto('./');
  await expect(page.locator('h1').first()).toBeVisible();
  await page.evaluate(
    ([d, l]) =>
      new Promise<void>((ok, no) => {
        localStorage.setItem('tabak-dil', l);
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
    [{ settings: [{ key: 'onboarded', value: true }], ...data }, lang] as const,
  );
  await page.goto(`./#${screen}`);
  await page.reload();
}

const today = (page: Page) => page.evaluate(() => new Date().toLocaleDateString('sv'));
const num = async (page: Page, css: string) => Number((await page.locator(css).innerText()).replace(/\D/g, ''));

test('H-02: beslenme biçimi uyarısı alerjen bilgisinin eksik olduğunu gizlemez', async ({ page }) => {
  await page.goto('./');
  const yesterday = await page.evaluate(() => new Date(Date.now() - 86_400_000).toLocaleDateString('sv'));
  const past = meal(yesterday, 250) as Row & { items: Row[] };
  await start(page, '/ekle', { profile: [person({ diet: 'vegan', allergens: ['yer_fistigi'] })], foods: [own], meals: [{ ...past, items: [{ ...past.items[0], uid: 'k', foodId: 'izgara-kofte', name: 'Izgara köfte' }, ...past.items] }], favorites: [{ foodId: 'ozel-1', createdAt: 1 }] });
  const both = 'Vegan olduğu işaretlenmemiş. Alerjen bilgisi yok';
  // Önceki öğün: uymayan köftenin yanında bilgisi eksik börek de yazılır
  await expect(page.locator('.past-row').getByText('Et veya et suyu içerir ya da içerebilir')).toBeVisible();
  await expect(page.locator('.past-row').getByText(both)).toBeVisible();
  await page.getByLabel('Yemek ara').fill('deneme böreği');
  await expect(page.locator('#food-results').getByText(both)).toBeVisible();
  await page.locator('#food-results').getByRole('button', { name: 'Deneme böreği' }).first().click();
  await expect(page.getByRole('dialog').getByText(both)).toBeVisible();
});

test('H-05: kilo ekranının kabul ettiği değer profilde de kaydedilir', async ({ page }) => {
  await start(page, '/kilo', { profile: [person()] });
  for (const kg of ['24', '400']) {
    await page.goto('./#/kilo');
    await page.locator('#weight-kg').fill(kg);
    await page.getByRole('button', { name: 'Kiloyu kaydet' }).click();
    await expect(page.getByText(/Kilo kaydedildi|yerine .+ yazıldı/)).toBeVisible();
    await page.goto('./#/ayarlar/profil');
    await expect(page.getByLabel('Kilo', { exact: true })).toHaveValue(kg);
    await page.getByLabel('Yaş').fill(kg === '24' ? '31' : '32');
    await page.getByRole('button', { name: 'Profili kaydet' }).click();
    await expect(page.getByText(/Profil kaydedildi/)).toBeVisible();
  }
});

test('H-06: arama satırında ve porsiyon sayfasında gram bir kez yazılır', async ({ page }) => {
  await start(page, '/ekle', { profile: [person()] });
  await page.getByLabel('Yemek ara').fill('latte');
  const row = page.locator('#food-results').getByRole('button', { name: /latte/i }).first();
  await expect(row).toContainText('1 orta boy (480 g)');
  expect((await row.innerText()).match(/480 g/g)).toHaveLength(1);
  await row.click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('1 orta boy ≈ 480 g')).toBeVisible();
  await expect(sheet.getByText('(480 g)')).toHaveCount(0);
});

test('H-07: yazan alınan ile kalanın toplamı yazan hedeftir', async ({ page }) => {
  await page.goto('./');
  const date = await today(page);
  await start(page, '/', { profile: [person(manual(1510))], meals: [meal(date, 1021.5)] });
  await expect(page.locator('.hero-number')).toBeVisible();
  expect((await num(page, '.hero-sum .eaten')) + (await num(page, '.hero-number'))).toBe(1510);
  // Yuvarlanınca hedefe eşit olan gün aşılmış sayılmaz
  await start(page, '/', { profile: [person(manual(1510))], meals: [meal(date, 1021.5), meal(date, 488.8, { type: 'aksam' })] });
  await expect(page.locator('.hero-sum .eaten')).toHaveText('1.510');
  await expect(page.locator('.hero-number')).toHaveText(/^0\s*kcal$/);
  await expect(page.getByText(/Tek gün belirleyici değildir/)).toHaveCount(0);
});

for (const [lang, words, seen, goal] of [
  ['tr', /üzerinde|geçtiniz|hafif|Kalan|telafi|hedefin yüzde/i, 'Bugün alınan', /^Uzman hedefi 1\.800 kcal$/],
  ['en', /over target|past your target|light option|\bleft\b|make up|percent of the target/i, 'Eaten: Today', /^Specialist’s target 1,800 kcal$/],
] as const) {
  test(`Ş-01: yeme bozukluğu öyküsünde hedef yalnız yazılır, aşma dili yoktur (${lang})`, async ({ page }) => {
    await page.goto('./');
    const date = await today(page);
    for (const kcal of [900, 1700, 2632]) {
      await start(page, '/', { profile: [person({ eligibility: disorder, ...manual(1800) })], meals: [{ ...meal(date, kcal), id: 'm' }] }, lang);
      await expect(page.locator('.hero-label')).toContainText(seen);
      expect(await num(page, '.hero-number')).toBe(kcal);
      await expect(page.locator('.hero-sum')).toHaveText(goal);
      await expect(page.locator('#sugg-h')).toBeVisible();
      const all = await page.evaluate(() => `${document.body.innerText} ${[...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' ')}`);
      expect(all).not.toMatch(words);
    }
    for (const screen of ['/rapor', '/gecmis', '/plan', '/tarif', `/gun/${date}`, '/ekle', '/kilo']) {
      await page.goto(`./#${screen}`);
      await expect(page.locator('h1').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(await page.locator('body').innerText(), screen).not.toMatch(words);
    }
  });
}

test('Ş-04: İngilizcede bir gün tekil yazılır', async ({ page }) => {
  await page.goto('./');
  const date = await today(page);
  await start(page, '/rapor', { profile: [person()], meals: [meal(date, 500)] }, 'en');
  await expect(page.getByRole('img', { name: /1 day has entries/ })).toBeVisible();
});
