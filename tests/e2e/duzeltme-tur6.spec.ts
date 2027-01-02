import { expect, test } from '@playwright/test';
import { item, own, person, rows, start } from './denetim-yardim';

test('USDA listesinden eskiden kaydedilmiş yemek açılışta eksik domuz işaretini alır, öğünde uyarı çıkar', async ({ page }) => {
  const id = 'fdc-2708639';
  const name = 'Pizza with pepperoni, from restaurant or fast food, thin crust';
  await start(page, '/', {
    profile: [person({ noPork: true })],
    foods: [own(id, name, { source: 'usda', diet: 'et', allergensPartial: true }), own('fdc-1', 'Pizza with pepperoni', { diet: 'et' })],
    meals: [{ id: 'm1', date: '2026-01-01', time: '10:00', type: 'ara', items: [item(id, name)], createdAt: 1, updatedAt: 1 }],
  });
  await page.reload();
  await expect.poll(async () => (await rows(page, 'foods')).map((f) => [f.id, f.pork, f.updatedAt])).toEqual([['fdc-1', undefined, 1], [id, true, 1]]);
  await page.goto('./#/ogun/m1');
  await expect(page.getByText('Domuz eti içerir ya da içerebilir').first()).toBeVisible();
});
