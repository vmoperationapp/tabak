import Dexie from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../../src/data/catalog';
import micros from '../../src/data/micros.json' with { type: 'json' };
import { USDA_FOODS } from '../../src/data/usda';
import { createBackup, deleteAllData, parseBackup, restoreBackup } from '../../src/lib/backup';
import { db, TabakDB } from '../../src/lib/db';
import { fetchProduct, isValidBarcode, parseOffProduct } from '../../src/lib/openfoodfacts';
import { saveBarcodeFood, toggleFavorite } from '../../src/lib/repo';
import { searchFoods } from '../../src/lib/search';

describe('barkod doğrulama', () => {
  it.each([
    ['3017620422003', true], // EAN-13
    ['96385074', true], // EAN-8
    ['036000291452', true], // UPC-A
    ['3017620422004', false], // yanlış kontrol basamağı
    ['12345', false],
    ['30176204220a3', false],
    ['', false],
  ])('%s → %s', (code, ok) => expect(isValidBarcode(code)).toBe(ok));
});

describe('Open Food Facts yanıtı', () => {
  const product = {
    product_name: 'Sample Spread',
    product_name_tr: 'Örnek Krema',
    brands: 'Örnek Marka, Diğer',
    serving_quantity: '15',
    nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: '57.5', fat_100g: 30.9 },
    allergens_tags: ['en:milk', 'en:nuts', 'en:bilinmeyen'],
    ingredients_analysis_tags: ['en:vegetarian'],
  };

  it('Türkçe adı tercih eder, değerleri ve alerjenleri çevirir', () => {
    const p = parseOffProduct('3017620422003', { product })!;
    expect(p.name).toBe('Örnek Krema');
    expect(p.brand).toBe('Örnek Marka');
    expect(p.per100).toEqual({ kcal: 539, protein: 6.3, carb: 57.5, fat: 30.9 });
    expect(p.servingGrams).toBe(15);
    expect(p.allergens).toEqual(['sut', 'sert_kabuklu']);
    expect(p.vegetarian).toBe(true);
    expect(p.missing).toEqual([]);
  });

  it('eksik veya saçma değeri 0 saymaz, eksik olarak bildirir', () => {
    const p = parseOffProduct('3017620422003', { product: { product_name: 'X', nutriments: { 'energy-kcal_100g': 99999, fat_100g: 'yok' } } })!;
    expect(p.per100.kcal).toBeUndefined();
    expect(p.missing).toEqual(['kcal', 'protein', 'carb', 'fat']);
    expect(p.vegetarian).toBe(false);
  });

  it('yalnız kJ varsa kcal değerine çevirir', () => {
    const p = parseOffProduct('3017620422003', { product: { product_name: 'X', nutriments: { 'energy-kj_100g': 418.4 } } })!;
    expect(p.per100.kcal).toBe(100);
  });

  it('istekte barkod dışında kullanıcı bilgisi göndermez', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ product }), { status: 200 }));
    const r = await fetchProduct('3017620422003', fetcher as unknown as typeof fetch);
    expect(r.status).toBe('found');
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/3017620422003\.json\?fields=[a-z_,]+$/);
    expect(init.credentials).toBe('omit');
    expect(init.referrerPolicy).toBe('no-referrer');
    expect(init.body).toBeUndefined();
  });

  it('bulunamadı ve hata durumlarını ayırır', async () => {
    const res = (status: number) => (async () => new Response('{}', { status })) as unknown as typeof fetch;
    expect((await fetchProduct('96385074', res(404))).status).toBe('not-found');
    expect((await fetchProduct('96385074', res(500))).status).toBe('error');
    const broken = (async () => {
      throw new TypeError('ağ');
    }) as unknown as typeof fetch;
    expect((await fetchProduct('96385074', broken)).status).toBe('error');
  });
});

describe('USDA yemekleri', () => {
  it('kimlikler katalogla çakışmaz, her yemeğin ölçüsü ve iki dilde adı vardır', () => {
    const ids = [...CATALOG, ...USDA_FOODS].map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of USDA_FOODS) {
      expect(f.nameEn, f.id).toBeTruthy();
      expect(f.measures.length, f.id).toBeGreaterThan(0);
      for (const m of f.measures) expect(m.grams, f.id).toBeGreaterThan(0);
    }
  });

  it('enerji, lif çıkarılmış makrolarla tutarlıdır', () => {
    for (const f of USDA_FOODS) {
      const { kcal, protein, carb, fat } = f.per100;
      const fiber = (micros.foods as Record<string, (number | null)[]>)[f.id]?.[0] ?? 0;
      // Lif enerjisi yaklaşık 2 kcal/g; besine özgü çarpanlar için pay bırakılır
      const calc = protein * 4 + carb * 4 + fat * 9 + fiber * 2;
      expect(Math.abs(calc - kcal), `${f.name}: ${calc.toFixed(0)} / ${kcal}`).toBeLessThanOrEqual(Math.max(15, kcal * 0.15));
    }
  });

  it('Türkçe ve İngilizce adla bulunur; Türk mutfağı aramada geride kalmaz', () => {
    const all = [...CATALOG, ...USDA_FOODS];
    expect(searchFoods('cheeseburger', all)[0].id).toBe('us-cheeseburger');
    expect(searchFoods('patates puresi', all)[0].id).toBe('us-patates-puresi');
    expect(searchFoods('mercimek', all)[0].source).toBe('katalog');
    expect(searchFoods('simit', all)[0].id).toBe('simit');
  });
});

describe('veritabanı ve yedek sürüm 2', () => {
  beforeEach(async () => {
    await deleteAllData();
  });

  it('sürüm 1 veritabanındaki kayıtlar yükseltmede korunur', async () => {
    const name = 'tabak-yukseltme-testi';
    await Dexie.delete(name);
    const old = new Dexie(name);
    old.version(1).stores({
      profile: 'id', meals: 'id, date, [date+time]', foods: 'id, name', photos: 'id',
      water: 'id, date', dayNotes: 'date', weights: 'date', settings: 'key',
    });
    await old.table('weights').add({ date: '2026-12-01', kg: 70, createdAt: 1, updatedAt: 1 });
    await old.table('foods').add({ id: 'ozel-1', name: 'Eski yemek', source: 'ozel' });
    old.close();

    const upgraded = new TabakDB(name);
    expect((await upgraded.weights.get('2026-12-01'))?.kg).toBe(70);
    expect((await upgraded.foods.get('ozel-1'))?.name).toBe('Eski yemek');
    expect(await upgraded.favorites.count()).toBe(0);
    upgraded.close();
    await Dexie.delete(name);
  });

  it('barkodlu ürün ve favori yedekten geri gelir', async () => {
    const f = await saveBarcodeFood({
      barcode: '96385074', name: 'Örnek ürün', category: 'ana_yemek', vegetarian: false,
      per100: { kcal: 100, protein: 5, carb: 10, fat: 4 }, measures: [{ label: 'porsiyon', grams: 30 }],
    });
    expect(await toggleFavorite(f.id)).toBe(true);
    expect(await toggleFavorite('simit')).toBe(true);
    expect(await toggleFavorite('simit')).toBe(false);

    const text = JSON.stringify(await createBackup({ personal: true, photos: false }));
    await deleteAllData();
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) await restoreBackup(parsed.backup);
    expect((await db.foods.get('off-96385074'))?.source).toBe('off');
    expect((await db.favorites.toArray()).map((x) => x.foodId)).toEqual(['off-96385074']);
  });

  it('sürüm 1 yedeği açılır; yalnız yemek yedeği favori içermez', async () => {
    const v1 = { format: 'tabak-yedek', version: 1, exportedAt: '2026-11-30T10:00:00.000Z', contents: { personal: true, photos: false }, data: { meals: [] } };
    expect(parseBackup(JSON.stringify(v1)).ok).toBe(true);
    await toggleFavorite('simit');
    expect((await createBackup({ personal: false, photos: false })).data.favorites).toEqual([]);
  });
});
