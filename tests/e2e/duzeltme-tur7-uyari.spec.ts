import { expect, test, type Locator, type Page } from '@playwright/test';
import { dayKey, item, own, person, rows, start } from './denetim-yardim';

// N-22: alerjen yazılınca domuz eti gizlenmez. Aynı satır yemek seçilen her yerde, en dar telefonda da taşmadan görünür.
test.use({ serviceWorkers: 'block', viewport: { width: 320, height: 700 } });
const BOTH = 'İçerir ya da içerebilir: Süt, Domuz eti';
const HAM = item('us-jambon-sandvic', 'Jambonlu peynirli sandviç');
const meal = (id: string, date: string) => ({ id, date, time: '10:00', type: 'ara', items: [HAM], createdAt: 1, updatedAt: 1 });
const profile = [person({ noPork: true, allergens: ['sut'] })];

/** Uyarı görünür, kesilmemiştir ve ekran yana taşmaz */
async function told(page: Page, where: Locator, text: string | RegExp = BOTH) {
  const note = where.getByText(text).first();
  await expect(note).toBeVisible();
  await note.scrollIntoViewIfNeeded();
  expect(await note.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return [e.scrollWidth <= e.clientWidth + 1, e.scrollHeight <= e.clientHeight + 2, r.left >= 0, e.closest('.past-row, .dish-row') !== null || r.right <= innerWidth, document.documentElement.scrollWidth <= innerWidth];
  })).toEqual([true, true, true, true, true]);
  // Yalnız alerjeni yazan satır kalmadı
  await expect(where.getByText(/İçerir ya da içerebilir: Süt$/)).toHaveCount(0);
}

test('favori, son yenen, önceki öğünler, arama, porsiyon, yazarak ekleme ve USDA listesi', async ({ page }) => {
  await start(page, '/', { profile });
  await start(page, '/ekle', { profile, favorites: [{ foodId: 'us-jambon-sandvic', createdAt: 1 }], meals: [meal('m1', '2026-01-01'), { ...meal('m2', '2026-01-02'), items: [item('us-nachos', 'Nachos'), item('elma', 'Elma')] }] });
  for (const title of ['Favorileriniz', 'Son yedikleriniz', 'Önceki öğünler']) await told(page, page.locator('section').filter({ has: page.getByRole('heading', { name: title }) }));

  await page.getByLabel('Yemek ara').fill('jambonlu');
  await told(page, page.locator('#food-results'));
  await page.locator('#food-results').getByRole('button', { name: /^Jambonlu/ }).first().click();
  await told(page, page.getByRole('dialog'));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByLabel('Yemek ara').fill('ham sandwich');
  await page.getByRole('button', { name: /USDA listesinde de ara/ }).click();
  await told(page, page.getByRole('list', { name: 'USDA arama sonuçları' }), 'Domuz eti içerir ya da içerebilir. Alerjen bilgisi yok');

  await page.getByLabel('Yemek ara').fill('');
  await page.getByRole('button', { name: /^Yaz/ }).first().click();
  const d = page.getByRole('dialog');
  await d.getByRole('textbox').fill('1 jambonlu peynirli sandviç');
  await d.getByRole('button', { name: 'Yemekleri bul' }).click();
  await told(page, d);
});

test('plan, Bugün\'deki planlı öğün, "Yedim" sonrası öğün ve tarif', async ({ page }) => {
  await start(page, '/', { profile });
  const date = await dayKey(page);
  const recipe = own('ozel-tarif', 'Tost tarifi', { recipe: { servings: 1, items: [HAM] } });
  await start(page, '/', { profile, foods: [recipe], plans: [{ id: 'p1', date, type: 'ogle', items: [HAM], createdAt: 1 }] });
  await told(page, page.locator('.planned-food'));
  await page.goto('./#/plan');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Haftalık plan');
  await told(page, page.locator('main'));
  await page.goto('./#/tarif/ozel-tarif');
  await told(page, page.locator('.note.warn'));
  await page.goto('./#/');
  await page.getByRole('button', { name: /: yedim, günlüğe ekle/ }).click();
  await expect.poll(async () => (await rows(page, 'meals')).length).toBe(1);
  await page.goto(`./#/ogun/${(await rows(page, 'meals'))[0].id}`);
  await page.locator('.selected-items').getByRole('button', { name: /^Jambonlu.*: düzenle$/ }).click();
  await told(page, page.getByRole('dialog'));
});

test('fotoğraf önerisi ve "Bu hangisi olabilir?" seçenekleri', async ({ page }) => {
  const outline = 'M100 300L400 300L400 700L100 700Z';
  await page.route(/vision\.worker[-.]/, (r) => r.fulfill({ contentType: 'text/javascript', body: `onmessage = (e) => {
    if (e.data.type === 'init') caches.open('tabak-gorsel-siglip2').then((c) => Promise.all(['model.json', 'tabak-ayir-2.onnx'].map((f) => c.put('/sahte/' + f, new Response('{}'))))).then(() => postMessage({ type: 'ready', ms: 1 }));
    if (e.data.type === 'classify') postMessage({ type: 'result', id: e.data.id, ms: 9, guesses: [{ id: 'us-nachos', score: 0.09 }], parts: e.data.parts ? [{ id: 'us-pepperoni-pizza', x: 0.75, y: 0.5, outline: '${outline}' }, { id: 'us-jambon-sandvic', choices: ['us-jambon-sandvic', 'cacik'], x: 0.25, y: 0.5, outline: '${outline}' }] : [] });
  };` }));
  await start(page, '/', { profile });
  await page.goto('./#/ayarlar/gorsel');
  await page.getByRole('button', { name: /^İndir \(/ }).click();
  await expect(page.getByRole('button', { name: 'Kapat ve sil' })).toBeVisible();
  await page.goto('./#/');
  await page.getByLabel('Fotoğrafla öğün ekle').setInputFiles('public/yemek/kuru-fasulye.webp');
  const ask = page.getByRole('group', { name: '2 numaralı yiyecek hangisi?' });
  await expect(ask.getByText('Bu hangisi olabilir?')).toBeVisible();
  await told(page, ask.getByRole('button', { name: /^Jambonlu/ }));
  await expect(ask.getByRole('button', { name: /^Cacık/ })).toContainText(/Süt$/);
  await told(page, page.locator('.guess').filter({ hasText: 'Pepperonili' }));
  await told(page, page.locator('.guess').filter({ hasText: 'Nachos' }));
});
