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
