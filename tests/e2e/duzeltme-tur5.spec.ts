import { expect, test, type Page } from '@playwright/test';
import { item, person, rows, start } from './denetim-yardim';

// Domuz kuralı, yeni yiyecekler ve öğün listesine açılan malzemeler. Bütün veriler sentetiktir.

async function write(page: Page, words: string) {
  await page.getByRole('button', { name: 'Yaz, söyle' }).click();
  const text = page.getByRole('dialog', { name: 'Yazarak veya söyleyerek ekle' });
  await text.getByLabel('Ne yediniz?').fill(words);
  await text.getByRole('button', { name: 'Yemekleri bul' }).click();
  await expect(text.getByRole('list', { name: 'Bulunan yemekler' })).toBeVisible();
  return text;
}

test('genel sözcük domuzlu yemek getirmez; yeni yiyecek ve açılan malzeme aranır ve eklenir', async ({ page }) => {
  await start(page, '/ekle?ogun=ara', { profile: [person()] });
  const search = page.getByRole('searchbox').or(page.getByRole('combobox')).first();
  await search.fill('pizza');
  await expect(page.locator('.list-row', { hasText: 'pizza' }).first()).toContainText('Peynirli pizza');
  await search.fill('kivi');
  const kiwi = page.locator('.list-row', { hasText: 'Kivi' }).first();
  await expect(kiwi).toBeVisible();
  // Fotoğrafı yoktur: baş harfli tabak
  await expect(kiwi.locator('.dish.blank')).toHaveAttribute('data-letter', 'K');
  await expect(kiwi.locator('img')).toHaveCount(0);
  await search.fill('limon');
  await expect(page.locator('.list-row', { hasText: 'Limon' }).first()).toBeVisible();
  await search.fill('');

  const text = await write(page, 'pizza, 2 kivi, 1 limon, limonlu çay');
  await expect(text.getByText('limonlu', { exact: false }).last()).toBeVisible();
  await text.getByRole('button', { name: '4 yemeği ekle' }).click();
  await expect(text).toBeHidden();
  await page.getByRole('button', { name: /^(Öğünü kaydet|Kaydet)/ }).first().click();
  await expect.poll(async () => (await rows(page, 'meals')).flatMap((m) => (m.items as { foodId: string }[]).map((i) => i.foodId))).toEqual(['us-peynirli-pizza', 'us-kivi', 'malz-limon', 'cay']);
});

test('tarif düzenleyicide açılan malzeme iki kez görünmez', async ({ page }) => {
  await start(page, '/tarif/yeni', { profile: [person()] });
  await page.getByRole('searchbox').or(page.getByLabel(/malzeme ara/i)).first().fill('limon');
  await expect(page.getByRole('list', { name: 'Arama sonuçları' }).getByText('Limon', { exact: true })).toHaveCount(1);
});

test('domuz yemediğini söyleyen kişi için yazılan "pizza" uyarısızdır', async ({ page }) => {
  await start(page, '/ekle?ogun=ara', { profile: [person({ noPork: true })], meals: [{ id: 'eski', date: '2026-01-01', time: '10:00', type: 'ara', items: [item('menemen', 'Menemen')], createdAt: 1, updatedAt: 1 }] });
  const text = await write(page, 'pizza');
  const found = text.getByRole('list', { name: 'Bulunan yemekler' });
  await expect(found).toContainText('Peynirli pizza');
  await expect(found).not.toContainText(/domuz/i);
});
