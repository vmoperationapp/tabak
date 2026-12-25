import { expect, type Page } from '@playwright/test';

// Tüm test verileri sentetiktir.

export interface ProfileInput {
  age: string;
  height: string;
  weight: string;
  sex?: 'Kadın' | 'Erkek' | 'Belirtmeyeceğim';
  lose?: boolean;
}

export async function createProfile(page: Page, p: ProfileInput) {
  await page.goto('./');
  await page.getByRole('link', { name: 'Profil oluştur' }).click();
  await page.getByLabel('Yaş').fill(p.age);
  await page.getByLabel('Boy').fill(p.height);
  await page.getByLabel('Kilo', { exact: true }).fill(p.weight);
  if (p.sex) await page.getByText(p.sex, { exact: true }).click();
  await page.getByRole('button', { name: 'Devam' }).click(); // 2: uygunluk ve aktivite
  await page.getByRole('button', { name: 'Devam' }).click(); // 3: hedef
  if (p.lose) await page.getByText('Kilo vermek', { exact: true }).click();
  await page.getByRole('button', { name: 'Profili kaydet' }).click();
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
}

export async function startWithoutProfile(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Profilsiz başla' }).click();
  await expect(page.getByRole('heading', { name: 'Bugün', level: 1 })).toBeVisible();
}

export async function openAddMeal(page: Page) {
  await page.locator('.cta-dock a').click();
  await expect(page.getByRole('heading', { name: 'Öğün ekle', level: 1 })).toBeVisible();
}

/** Arama → yemek seç → (isteğe bağlı) miktar artır → öğüne ekle */
export async function addFood(page: Page, query: string, foodName: string, opts: { plus?: number; gram?: string } = {}) {
  await page.getByLabel('Yemek ara').fill(query);
  await page.locator('#food-results').getByRole('button', { name: foodName }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  if (opts.gram) {
    await dialog.getByText('Gram', { exact: true }).click();
    await dialog.getByLabel('Miktar').fill(opts.gram);
  }
  for (let i = 0; i < (opts.plus ?? 0); i++) await dialog.getByRole('button', { name: /artır/ }).click();
  await dialog.getByRole('button', { name: 'Öğüne ekle' }).click();
  await expect(dialog).toBeHidden();
}

export async function saveMeal(page: Page) {
  await page.locator('.savebar').getByRole('button', { name: /kaydet|güncelle/i }).click();
  await expect(page.locator('.savebar')).toBeHidden();
}

/** Hero'daki "Alınan" değeri */
export function consumed(page: Page) {
  return page.locator('.hero-stats div').filter({ hasText: 'Alınan' }).locator('dd');
}

export function heroNumber(page: Page) {
  return page.locator('.hero-number');
}

/** IndexedDB'den doğrudan sayım (uygulama kodu dışından doğrulama) */
export async function idbCount(page: Page, store: string): Promise<number> {
  return page.evaluate(
    (s) =>
      new Promise<number>((resolve, reject) => {
        const req = indexedDB.open('tabak');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const tx = req.result.transaction(s, 'readonly');
          const c = tx.objectStore(s).count();
          c.onsuccess = () => {
            resolve(c.result);
            req.result.close();
          };
        };
      }),
    store,
  );
}
