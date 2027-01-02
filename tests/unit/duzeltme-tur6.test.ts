import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { USDA_BY_FDC, USDA_FOODS } from '../../src/data/usda';
import { db, setSetting } from '../../src/lib/db';
import { createBackup, deleteAllData, parseBackup } from '../../src/lib/backup';
import type { FnddsRow } from '../../src/lib/fndds';
import { changedSince, mergeBackup } from '../../src/lib/move';
import { deleteCustomFood, refreshRecipes, refreshUsdaFoods, saveCustomFood } from '../../src/lib/repo';
import { makeItem } from '../../src/lib/portions';
import type { Food } from '../../src/lib/types';

const ROWS = (JSON.parse(readFileSync('src/data/fndds.json', 'utf8')) as { foods: FnddsRow[] }).foods;
const DIET = [undefined, 'et', 'deniz'] as const;
const LIST = ROWS.map((r) => ({ name: r[1], diet: DIET[r[8] & 3], pork: !!(r[8] & 4) }));
const EMBEDDED = USDA_FOODS.map((f) => ({ name: f.nameEn ?? f.name, diet: f.diet, pork: !!f.pork }));

describe('USDA yemeklerinde domuz, et ve balık işareti adla tutar', () => {
  const PORK = /\b(pork|pigs?|hogs?|boar|ham|bacon|lard|prosciutto|pancetta|capicola|chorizo|pepperoni|salami|sausages?|bologna|mortadella|frankfurters?|hot ?dogs?|wieners?|luncheon|kielbasa|kn[ao]ckwurst|bratwurst|liverwurst|braunschweiger|thuringer|headcheese|scrapple|spam|chitterlings|cracklings?|carnitas|any (kind|type) of meat)\b/i;
  // Domuzsuz olduğu adında ya da kaynağın malzemesinde yazanlar (türü yazılmamış sosisli sandviçlerin sosisi kaynakta "Frankfurter, beef")
  const NO_PORK = new Set([
    'Beef, bacon, cooked', 'Turkey bacon, cooked', 'Turkey bacon, reduced sodium, cooked', 'Bacon strip, meatless', 'Beef sausage', 'Beef sausage with cheese', 'Bologna, reduced fat',
    'Turkey or chicken sausage', 'Turkey or chicken sausage, reduced sodium', 'Turkey ham, prepackaged or deli, luncheon meat', 'Luncheon slice, meatless-beef, chicken, salami or turkey',
    'Chicken, prepackaged or deli, luncheon meat', 'Beef, prepackaged or deli, luncheon meat', ...['Chicken', 'Turkey', 'Beef'].map((x) => `${x}, prepackaged or deli, luncheon meat, reduced sodium`),
    'Hot dog, NFS', 'Hot dog, turkey', 'Hot dog, vegetarian', 'Chili hot dog, no bun', 'Hot dog sandwich, vegetarian, on bun', 'Hot dog sandwich, vegetarian, on bread',
    ...['white bun', 'wheat bun', 'white bread', 'wheat bread'].flatMap((x) => [`Hot dog sandwich, NFS, on ${x}`, `Hot dog sandwich, beef, on ${x}`, `Hot dog sandwich, turkey, on ${x}`, `Chili hot dog sandwich, on ${x}`]),
    'Frankfurters or hot dogs with tomato-based sauce', 'Frankfurters or hot dogs and sauerkraut', 'Macaroni or noodles with cheese and frankfurters or hot dogs', 'Puerto Rican seasoning without ham and tomato sauce',
    ...['white', 'wheat or cracked wheat', 'whole wheat', 'whole grain white', 'multigrain'].map((x) => `Roll, ${x}, hot dog bun`),
    // Gömülü yemekler
    'Beef salami, cooked', 'Turkey salami, cooked', 'Beef hot dog', 'Chicken hot dog',
  ]);
  const named = [...LIST, ...EMBEDDED].filter((f) => PORK.test(f.name));

  it('adında domuz, jambon, sosis, salam… geçen her kayıt işaretlidir', () => {
    expect(named.length).toBeGreaterThan(250);
    expect(named.filter((f) => !f.pork && !NO_PORK.has(f.name)).map((f) => f.name)).toEqual([]);
  });

  it('istisna listesinde işaretli ya da listede olmayan ad kalmaz', () => {
    const open = new Set(named.filter((f) => !f.pork).map((f) => f.name));
    expect([...NO_PORK].filter((n) => !open.has(n))).toEqual([]);
  });

  it('domuz işaretli yemek etlidir', () => expect([...LIST, ...EMBEDDED].filter((f) => f.pork && f.diet !== 'et').map((f) => f.name)).toEqual([]));

  it('adında et geçen kayıt etli, balık geçen kayıt en az balıklı sayılır', () => {
    const MEAT = /\b(beef|veal|chicken|turkey|lamb|mutton|goat|duck|goose|quail|pheasant|dove|ostrich|venison|deer|bison|rabbit|frog|turtle|hamburger|cheeseburger|meatballs?|liver|tongue|tripe|gizzards?|gravy|gelatin)\b/i;
    const FISH = /\b(fish|salmon|tuna|anchov\w*|cod|trout|sardines?|shrimp|crab|clams?|mussels|squid|octopus|crayfish|oysters?|lobster|worcestershire|caesar dressing)\b/i;
    const NONE = /meatless|vegetarian|without meat|hamburger bun|in hamburgers|(goat|duck|goose|quail) (milk|egg)|cheese, goat|duck sauce|crackers, oyster|gravy, vegetarian/i;
    const open = (re: RegExp, ok: (d?: string) => boolean) => LIST.filter((f) => re.test(f.name) && !NONE.test(f.name) && !ok(f.diet)).map((f) => f.name);
    expect(open(MEAT, (d) => d === 'et')).toEqual([]);
    expect(open(FISH, (d) => !!d)).toEqual([]);
  });
});

describe('telefona önceden kaydedilmiş USDA yemeği', () => {
  const row = (name: string) => ROWS.find((r) => r[1] === name)!;
  const PIZZA = row('Pizza with pepperoni, from restaurant or fast food, thin crust');
  const kept = (r: FnddsRow, over: Partial<Food> = {}): Food => ({
    id: `fdc-${r[0]}`, name: r[1], category: 'ana_yemek', per100: { kcal: r[2], protein: r[3], carb: r[4], fat: r[5] }, measures: [{ label: 'dilim', grams: 100 }],
    vegetarian: false, allergensPartial: true, source: 'usda', createdAt: 5, updatedAt: 5, ...over,
  });
  const fetched = vi.fn(async () => new Response(JSON.stringify({ foods: ROWS })));
  beforeEach(async () => {
    await deleteAllData();
    fetched.mockClear();
    vi.stubGlobal('fetch', fetched);
  });

  it('listede sonradan eklenen işareti alır, başka hiçbir alanı değişmez', async () => {
    const old = kept(PIZZA, { diet: 'et' });
    const sauce = kept(row('Worcestershire sauce'));
    await db.foods.bulkAdd([old, sauce]);
    await refreshUsdaFoods();
    expect(await db.foods.get(old.id)).toEqual({ ...old, pork: true });
    expect(await db.foods.get(sauce.id)).toEqual({ ...sauce, diet: 'deniz' });
  });

  it('işaret hiç kaldırılmaz, kişinin düzenlediği ve listede olmayan yemeğe dokunulmaz', async () => {
    const beef = kept(row('Beef, bacon, cooked'), { diet: 'et', pork: true });
    const edited = kept(PIZZA, { source: 'ozel', diet: 'vejetaryen', updatedAt: 9 });
    const gone = kept([1, 'Eski kayıt', 1, 1, 1, 1, [], [], 0]);
    const all = [beef, edited, gone].sort((a, b) => a.id.localeCompare(b.id));
    await db.foods.bulkAdd(all);
    await refreshUsdaFoods();
    expect((await db.foods.toArray()).sort((a, b) => a.id.localeCompare(b.id))).toEqual(all);
  });

  it('artık Türkçe adıyla gömülü olan yemek alerjenini oradan alır', async () => {
    const [fdcId, own] = [...USDA_BY_FDC].find(([, f]) => f.id === 'us-tuzlu-kraker')!;
    await db.foods.add(kept([fdcId, 'Crackers, saltine', 1, 1, 1, 1, [], [], 0]));
    await refreshUsdaFoods();
    const f = (await db.foods.get(`fdc-${fdcId}`))!;
    expect(f.allergens).toEqual(own.allergens);
    expect([f.allergensPartial, f.diet, f.pork]).toEqual([true, undefined, undefined]);
  });

  it('içinde olduğu tarif de yenilenir', async () => {
    const old = kept(PIZZA, { diet: 'et' });
    await db.foods.bulkAdd([old, { ...kept(PIZZA), id: 'tarif', name: 'Pizzalı tarif', source: 'ozel', recipe: { items: [makeItem(old, 0, 1)], servings: 1 } }]);
    await refreshRecipes();
    await refreshUsdaFoods();
    expect((await db.foods.get('tarif'))!.pork).toBe(true);
  });

  it('kayıtlı USDA yemeği yoksa ya da bu liste için bakıldıysa liste açılmaz; yedekten eski kayıt gelince yeniden bakılır', async () => {
    await refreshUsdaFoods();
    expect(fetched).not.toHaveBeenCalled();
    await db.foods.add(kept(PIZZA));
    await refreshUsdaFoods();
    const seen = await db.settings.toArray();
    await refreshUsdaFoods();
    expect(await db.settings.toArray()).toEqual(seen);
    await db.foods.put(kept(PIZZA));
    await refreshUsdaFoods();
    expect((await db.foods.toArray())[0].pork).toBe(true);
  });

  it('liste açılamazsa kayıt olduğu gibi kalır, sonraki açılışta yeniden denenir', async () => {
    vi.resetModules();
    const fresh = await import('../../src/lib/repo');
    await db.foods.add(kept(PIZZA));
    fetched.mockRejectedValueOnce(new Error('çevrimdışı'));
    await expect(fresh.refreshUsdaFoods()).rejects.toThrow('çevrimdışı');
    expect((await db.foods.toArray())[0].pork).toBeUndefined();
    await fresh.refreshUsdaFoods();
    expect((await db.foods.toArray())[0].pork).toBe(true);
  });

  it('eklenen işaret taşımada değişiklik sayılmaz: şerit çıkmaz, burada silinen geri gelmez; düzenlenen gelir', async () => {
    const pack = async () => {
      const r = parseBackup(JSON.stringify(await createBackup({ personal: true, photos: false })));
      if (!r.ok) throw new Error(r.errors.join());
      return r.backup;
    };
    const old = kept(PIZZA, { diet: 'et' });
    await db.foods.add(old);
    const first = await pack();
    await deleteAllData();
    await mergeBackup(first);
    const prints = (await db.settings.get('movedIn'))!.value;
    // Eski adres: liste yenilendi
    await setSetting('movedOut', prints);
    await refreshUsdaFoods();
    expect((await db.foods.get(old.id))!.pork).toBe(true);
    expect(await changedSince(100)).toBe(0);
    const second = await pack();
    await saveCustomFood({ ...(await db.foods.get(old.id))!, name: 'Pizzam' });
    expect(await changedSince(100)).toBe(1);
    const third = await pack();
    // Yeni adres: kişi burada silmiş
    await deleteAllData();
    await mergeBackup(first);
    await deleteCustomFood(old.id);
    expect(await mergeBackup(second)).toMatchObject({ removed: 1, written: { foods: 0 } });
    expect(await mergeBackup(third)).toMatchObject({ removed: 0, written: { foods: 1 } });
  });
});

