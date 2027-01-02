import { expect, type Page } from '@playwright/test';

// Düzeltme testlerinin ortak parçaları: sentetik kayıtlar ve tarayıcıdaki veritabanı

export type Row = Record<string, unknown>;

export const person = (over: Row = {}): Row => ({
  id: 'me', sex: 'female', age: 30, heightCm: 165, weightKg: 70, activity: 'light', goal: 'maintain', pace: 0.5,
  eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false },
  targetsMode: 'auto', water: { goalMl: 2000, source: 'self' }, allergens: [], pantry: [], vegetarian: false, createdAt: 1, updatedAt: 1, ...over,
});
export const own = (id: string, name: string, over: Row = {}): Row => ({
  id, name, category: 'ana_yemek', per100: { kcal: 100, protein: 5, carb: 10, fat: 4 }, measures: [{ label: 'porsiyon', grams: 250 }], vegetarian: false, source: 'ozel', createdAt: 1, updatedAt: 1, ...over,
});
export const item = (foodId: string, name: string, grams = 200): Row => ({
  uid: `u-${foodId}`, foodId, name, measureLabel: 'porsiyon', measureGrams: grams, quantity: 1, grams, per100: { kcal: 100, protein: 5, carb: 10, fat: 4 },
});

export async function rows(page: Page, store: string): Promise<Row[]> {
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

export async function put(page: Page, data: Record<string, Row[]>) {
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
export async function start(page: Page, screen: string, data: Record<string, Row[]> = {}) {
  await page.goto('./');
  await expect(page.locator('h1').first()).toBeVisible();
  await put(page, { settings: [{ key: 'onboarded', value: true }, { key: 'aiCardClosed', value: true }], ...data });
  await page.goto(`./#${screen}`);
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
}

/** Cihazın yerel gününe göre gün anahtarı */
export const dayKey = (page: Page) =>
  page.evaluate(() => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  });
