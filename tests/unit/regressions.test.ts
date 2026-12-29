import { beforeEach, describe, expect, it } from 'vitest';
import { ALLERGEN_LABELS, CATALOG, CATALOG_BY_ID } from '../../src/data/catalog';
import { askCount, typicalPortion } from '../../src/data/typical';
import { USDA_BY_ID, USDA_FOODS } from '../../src/data/usda';
import { VISION_LABELS, VISION_LABELS_US } from '../../src/data/visionLabels';
import { createBackup, deleteAllData, parseBackup, restoreBackup } from '../../src/lib/backup';
import { db } from '../../src/lib/db';
import { parseDecimal } from '../../src/lib/format';
import { normalizeBarcode, parseOffProduct } from '../../src/lib/openfoodfacts';
import { itemNutrients, makeItem } from '../../src/lib/portions';
import { addMeal, addWater, saveBarcodeFood, saveCustomFood } from '../../src/lib/repo';
import { EN } from '../../src/locales/en';

// Kod incelemesinde bulunan hatalar; her test bir bulgunun geri gelmesini önler.
beforeEach(() => deleteAllData());

const product = { barcode: '0036000291452', name: 'Örnek', category: 'ana_yemek' as const, vegetarian: false, per100: { kcal: 539, protein: 6, carb: 57, fat: 31 }, measures: [] };

describe('yedek her zaman geri yüklenebilir', () => {
  it('formların izin verdiği uç değerler doğrulamadan geçer', async () => {
    const yogurt = CATALOG_BY_ID.get('yogurt')!;
    await addMeal({ date: '2026-12-01', time: '08:00', type: 'kahvalti', items: [makeItem(yogurt, 'gram', 5000)], note: 'a'.repeat(2500) });
    await addWater('2026-12-01', 0); // eski sürüm "0,3" girişini 0 ml yazabiliyordu
    await saveCustomFood({ id: 'ozel-1', name: 'b'.repeat(250), category: 'ana_yemek', per100: { kcal: 900, protein: 0, carb: 0, fat: 100.4 }, measures: [], vegetarian: true });
    const r = parseBackup(JSON.stringify(await createBackup({ personal: true, photos: false })));
    expect(r.ok ? [] : r.errors).toEqual([]);
  });

  it('paylaşılan yemek dosyası kullanıcının daha yeni düzeltmesini ezmez', async () => {
    await saveBarcodeFood(product);
    const shared = await createBackup({ personal: false, photos: false });
    // Artık yalnız kişinin kendi yemekleri paylaşılır; 1.8.0 ile alınmış dosyada barkodlu ürün de bulunur
    expect(shared.data.foods).toEqual([]);
    shared.data.foods = [structuredClone((await db.foods.get('off-0036000291452'))!) as (typeof shared.data.foods)[number]];
    shared.data.foods[0].per100.kcal = 900;
    shared.data.foods[0].updatedAt = 1;
    await restoreBackup(shared);
    expect((await db.foods.get('off-0036000291452'))?.per100.kcal).toBe(539);
    shared.data.foods[0].updatedAt = Date.now() + 1000;
    await restoreBackup(shared);
    expect((await db.foods.get('off-0036000291452'))?.per100.kcal).toBe(900);
  });
});

describe('barkodlu ürün', () => {
  it('12, 13 ve 14 haneli yazım tek ürüne gider, EAN-8 değişmez', () => {
    expect(['036000291452', '0036000291452', '00036000291452'].map(normalizeBarcode)).toEqual(Array(3).fill('0036000291452'));
    expect(normalizeBarcode('96385074')).toBe('96385074');
  });

  it('düzenlenince alerjeni, barkodu ve kaynağı korunur', async () => {
    const f = await saveBarcodeFood({ ...product, allergens: ['sut', 'sert_kabuklu'] });
    const edited = await saveCustomFood({ id: f.id, name: 'Yeni ad', category: f.category, per100: f.per100, measures: [], vegetarian: false });
    expect(edited).toMatchObject({ allergens: ['sut', 'sert_kabuklu'], barcode: '0036000291452', source: 'off' });
  });

  it('kaynakta alerjen yoksa "bilinmiyor" kalır; tutarsız enerji işaretlenir', () => {
    const n = (kcal: number, c: number, p = 0, f = 0) => ({ product: { product_name: 'X', nutriments: { 'energy-kcal_100g': kcal, proteins_100g: p, carbohydrates_100g: c, fat_100g: f } } });
    expect(parseOffProduct('1', n(42, 10.6))).toMatchObject({ allergens: undefined, suspect: false });
    expect(parseOffProduct('1', n(180, 10.6))!.suspect).toBe(true); // kcal alanına kJ yazılmış kola
    expect(parseOffProduct('1', n(500, 90, 90, 90))!.suspect).toBe(true);
    expect(parseOffProduct('1', n(539, 57.5, 6.3, 30.9))!.suspect).toBe(false);
  });
});

describe('alerjenler', () => {
  it('etiketlerin hepsi çevrilidir', () => {
    expect(Object.values(ALLERGEN_LABELS).filter((l) => l !== 'Gluten' && !(l in EN))).toEqual([]);
  });
  it.each([['sarma', 'sert_kabuklu'], ['yayla', 'gluten'], ['kunefe', 'sert_kabuklu'], ['mercimek-corbasi', 'sut'], ['izgara-kofte', 'yumurta'], ['pirinc-pilavi', 'gluten']] as const)('%s: %s', (id, a) => {
    expect(CATALOG_BY_ID.get(id)!.allergens).toContain(a);
  });
  it.each([['us-nachos', 'gluten'], ['us-bagel', 'susam'], ['us-kizarmis-but', 'yumurta'], ['us-sushi', 'gluten'], ['us-ramen', 'balik']] as const)('%s: %s', (id, a) => {
    expect(USDA_BY_ID.get(id)!.allergens).toContain(a);
  });
});

it('fotoğraftan eklenen tipik porsiyon gerçekçidir (tek sarma, tek nugget değil)', () => {
  const kcal = (id: string) => {
    const f = CATALOG_BY_ID.get(id) ?? USDA_BY_ID.get(id)!;
    const p = typicalPortion(f);
    return itemNutrients(makeItem(f, p.measure, p.quantity)).kcal;
  };
  expect(kcal('sarma')).toBeCloseTo(198, 0);
  expect(kcal('izgara-kofte')).toBeCloseTo(414, 0);
  const light = new Set(['cay', 'turk-kahvesi', 'domates', 'salatalik', 'yesil-zeytin', 'siyah-zeytin', 'bal', 'recel', 'pekmez', 'tahin', 'kasar', 'beyaz-ekmek', 'tam-bugday-ekmegi', 'lor', 'pastirma', 'acili-ezme', 'kavun', 'seftali', 'erik', 'us-cilek', 'us-yaban-mersini']);
  expect(askCount(USDA_BY_ID.get('us-sushi')!)).toBe(true);
  expect(askCount(CATALOG_BY_ID.get('tavuk-doner-durum')!)).toBe(false);
  expect(Object.keys({ ...VISION_LABELS, ...VISION_LABELS_US }).filter((id) => !light.has(id) && kcal(id) < 60)).toEqual(['us-sushi']);
  expect([...CATALOG, ...USDA_FOODS].filter((f) => itemNutrients(makeItem(f, typicalPortion(f).measure, typicalPortion(f).quantity)).kcal > 1100).map((f) => f.id)).toEqual([]);
});

it('Türkçede 1.500 bin beş yüzdür, 78.4 ve 0.250 ondalıktır', () => {
  expect(['1.500', '78.4', '0.250', '12.500'].map((s) => parseDecimal(s, 'tr'))).toEqual([1500, 78.4, 0.25, 12500]);
});
