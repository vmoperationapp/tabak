import { beforeEach, describe, expect, it } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { CATALOG_BY_ID } from '../../src/data/catalog';
import { createBackup, deleteAllData, parseBackup, restoreBackup } from '../../src/lib/backup';
import { decryptText, encryptText, readEncrypted } from '../../src/lib/crypt';
import { db } from '../../src/lib/db';
import { logError, MAX_ERRORS } from '../../src/lib/errorLog';
import { buildIcs, reminderEvents } from '../../src/lib/ics';
import { makeItem } from '../../src/lib/portions';
import { addPlans, addShopping, eatPlan, importWeights, mealsForDate, replacePlanShopping, saveCustomFood, saveWeight, undoEatPlan } from '../../src/lib/repo';
import { readWeightFile, weightsFromCsv } from '../../src/lib/weightImport';

const item = (id: string) => makeItem(CATALOG_BY_ID.get(id)!, 0, 1);

beforeEach(async () => {
  await deleteAllData();
  await db.errors.clear();
});

describe('hatırlatıcı dosyası', () => {
  it('her gün yinelenen, alarmlı ve yerel saatli etkinlik üretir', () => {
    const events = reminderEvents({ meals: { kahvalti: '08:30', aksam: 'bozuk' }, water: ['10:00'] });
    expect(events.map((e) => e.uid)).toEqual(['ogun-kahvalti', 'su-1']);
    const ics = buildIcs(events, '2026-12-28', new Date(0));
    expect(ics).toContain('DTSTART:20261228T083000\r\n');
    expect(ics.match(/RRULE:FREQ=DAILY/g)).toHaveLength(2);
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    for (const l of ics.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});

describe('şifreli yedek', () => {
  it('doğru parolayla aynen açılır; yanlış parola ve bozuk dosya null verir', async () => {
    const text = JSON.stringify({ a: 'ğüşiöç', b: 'x'.repeat(100_000) });
    const file = await encryptText(text, 'Çok gizli 1');
    expect(file).not.toContain('ğüş');
    const e = readEncrypted(file)!;
    expect(await decryptText(e, 'Çok gizli 1')).toBe(text);
    expect(await decryptText(e, 'yanlis parola')).toBeNull();
    expect(await decryptText({ ...e, data: `${e.data[0] === 'A' ? 'B' : 'A'}${e.data.slice(1)}` }, 'Çok gizli 1')).toBeNull();
  });
  it('aynı parola farklı Unicode biçiminde yazılsa da açılır', async () => {
    const e = readEncrypted(await encryptText('merhaba', 'çiğdem123'.normalize('NFD')))!;
    expect(await decryptText(e, 'çiğdem123'.normalize('NFC'))).toBe('merhaba');
  });
  it('şifresiz yedeği şifreli sanmaz', async () => {
    expect(readEncrypted(JSON.stringify(await createBackup({ personal: true, photos: false, appVersion: 't' })))).toBeNull();
    expect(readEncrypted('{"format":"tabak-sifreli","version":1}')).toBeNull();
  });
});

describe('yedek sürüm 3', () => {
  it('plan, alışveriş, tarif ve mikro besinler geri gelir', async () => {
    await addPlans([{ date: '2026-12-29', type: 'aksam', items: [item('menemen')] }]);
    await addShopping([{ id: 'plan:domates', name: 'Domates', grams: 400, aisle: 'sebze_meyve' }]);
    await saveCustomFood({ id: 'ozel-t', name: 'Tarifim', category: 'ana_yemek', per100: { kcal: 100, protein: 5, carb: 10, fat: 4 }, measures: [{ label: 'porsiyon', grams: 200 }], vegetarian: true, allergens: ['sut'], allergensPartial: true, micros: { fiber: 2 }, recipe: { items: [item('domates')], servings: 2, steps: 'Karıştır' } });
    const tables = [db.plans, db.shopping, db.foods] as const;
    const before = await Promise.all(tables.map((t) => t.toArray()));
    const r = parseBackup(JSON.stringify(await createBackup({ personal: true, photos: true, appVersion: 't' })));
    if (!r.ok) throw new Error(r.errors.join());
    await deleteAllData();
    expect(await db.plans.count()).toBe(0);
    await restoreBackup(r.backup);
    expect(await Promise.all(tables.map((t) => t.toArray()))).toEqual(before);
  });
  it('eski sürüm 1 ve 2 yedekleri açılır', async () => {
    await saveWeight('2026-12-01', 80);
    const b = JSON.parse(JSON.stringify(await createBackup({ personal: true, photos: false, appVersion: 't' })));
    for (const version of [1, 2]) {
      const old = structuredClone(b);
      old.version = version;
      delete old.data.plans;
      delete old.data.shopping;
      if (version === 1) delete old.data.favorites;
      const r = parseBackup(JSON.stringify(old));
      expect(r.ok, r.ok ? '' : r.errors.join()).toBe(true);
    }
    const r = parseBackup(JSON.stringify({ ...b, version: 99 }));
    expect(r.ok).toBe(false);
  });
});

describe('plan ve alışveriş kaydı', () => {
  it('yenmeyen plan günlüğe girmez; "yedim" bir kez öğün yazar ve geri alınabilir', async () => {
    const [id] = await addPlans([{ date: '2026-12-29', type: 'ogle', items: [item('menemen')] }]);
    expect(await mealsForDate('2026-12-29')).toHaveLength(0);
    const r = (await eatPlan(id, '13:05'))!;
    expect(await mealsForDate('2026-12-29')).toHaveLength(1);
    expect(await db.plans.count()).toBe(0);
    expect(await eatPlan(id, '13:05')).toBeUndefined();
    await undoEatPlan(r);
    expect(await mealsForDate('2026-12-29')).toHaveLength(0);
    expect(await db.plans.count()).toBe(1);
  });
  it('plan listesi yenilenince elle eklenen ve işaretlenen kalemler korunur', async () => {
    await db.shopping.put({ id: 'elle-1', name: 'Peçete', aisle: 'diger', done: false, source: 'manual', createdAt: 1 });
    await replacePlanShopping([{ id: 'plan:sogan', name: 'Soğan', grams: 200, aisle: 'sebze_meyve' }]);
    await db.shopping.update('plan:sogan', { done: true });
    await replacePlanShopping([{ id: 'plan:sogan', name: 'Soğan', grams: 200, aisle: 'sebze_meyve' }, { id: 'plan:domates', name: 'Domates', grams: 400, aisle: 'sebze_meyve' }]);
    const rows = await db.shopping.toArray();
    expect(rows.map((x) => [x.id, x.done]).sort()).toEqual([['elle-1', false], ['plan:domates', false], ['plan:sogan', true]]);
  });
});

describe('hata kaydı', () => {
  it('sayı sınırlıdır, aynı hata arka arkaya yazılmaz', async () => {
    for (let i = 0; i < MAX_ERRORS + 5; i++) await logError(new Error(`sentetik ${i}`), 1_000_000 + i);
    await logError(new Error('sentetik 54'), 1_000_100);
    expect(await db.errors.count()).toBe(MAX_ERRORS);
    expect((await db.errors.orderBy('id').first())!.message).toBe('Error: sentetik 5');
  });
});

/** Tek dosyalı en küçük zip (deflate) */
function zip(name: string, text: string): Uint8Array<ArrayBuffer> {
  const n = Buffer.from(name);
  const body = deflateRawSync(Buffer.from(text));
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt16LE(n.length, 26);
  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(8, 10);
  cd.writeUInt32LE(body.length, 20);
  cd.writeUInt16LE(n.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt32LE(46 + n.length, 12);
  end.writeUInt32LE(30 + n.length + body.length, 16);
  return new Uint8Array(Buffer.concat([local, n, body, cd, n, end]));
}

describe('kilo aktarma', () => {
  const rec = (type: string, date: string, value: string, unit: string) => `<Record type="${type}" sourceName="Deneme" unit="${unit}" startDate="${date}" endDate="${date}" value="${value}"/>\n`;
  const BM = 'HKQuantityTypeIdentifierBodyMass';
  const xml = `<?xml version="1.0"?><HealthData>${rec('HKQuantityTypeIdentifierStepCount', '2026-12-01 08:00:00 +0300', '70', 'count').repeat(3000)}${rec(BM, '2026-12-01 08:00:00 +0300', '80.4', 'kg')}${rec(BM, '2026-12-01 21:00:00 +0300', '81', 'kg')}${rec(BM, '2026-12-03 08:00:00 +0300', '176.4', 'lb')}${rec(BM, '2026-12-04 08:00:00 +0300', '5', 'kg')}</HealthData>`;
  const expected = [{ date: '2026-12-01', kg: 81 }, { date: '2026-12-03', kg: 80 }];

  it('Apple Health xml ve zip dosyasından yalnız kiloyu alır, birimi çevirir, saçma değeri atar', async () => {
    expect((await readWeightFile(new File([xml], 'export.xml'))).rows).toEqual(expected);
    expect((await readWeightFile(new File([zip('apple_health_export/export.xml', xml)], 'export.zip'))).rows).toEqual(expected);
    expect((await readWeightFile(new File([zip('apple_health_export/dışa aktarılan.xml', xml)], 'export.zip'))).rows).toEqual(expected);
    expect((await readWeightFile(new File([zip('baska/dosya.txt', xml)], 'x.zip'))).rows).toEqual([]);
  });
  it('CSV: Türkçe ve ISO tarih, virgül ondalık, okunamayan satır sayısı', () => {
    expect(weightsFromCsv('Tarih;Kilo\n01.12.2026;80,4\n2026-12-02;81\nbozuk;x\n')).toEqual({ rows: [{ date: '2026-12-01', kg: 80.4 }, { date: '2026-12-02', kg: 81 }], skipped: 1 });
    expect(weightsFromCsv('date,weight\n2026-12-02 08:00,"79.5"\n').rows).toEqual([{ date: '2026-12-02', kg: 79.5 }]);
  });
  it('var olan günün kaydını değiştirmez', async () => {
    await saveWeight('2026-12-01', 78);
    await importWeights(expected);
    expect((await db.weights.orderBy('date').toArray()).map((w) => [w.date, w.kg])).toEqual([['2026-12-01', 78], ['2026-12-03', 80]]);
  });
});
