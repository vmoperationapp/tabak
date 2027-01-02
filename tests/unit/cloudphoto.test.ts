import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clean, createHandler, jpegSize, KNOWN, LIMITS, ORIGINS, parse, prompt } from '../../server/analyse.mjs';
import { CATALOG } from '../../src/data/catalog';
import { USDA_FOODS } from '../../src/data/usda';
import { CloudError, lookOnline, readFoods } from '../../src/lib/cloudPhoto';
import type { Food } from '../../src/lib/types';

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const foods = new Map<string, Food>([...CATALOG, ...USDA_FOODS].map((f) => [f.id, f]));
const photo = () => new Blob([new Uint8Array([1])], { type: 'image/jpeg' });
const carrots = { name: 'haşlanmış havuç', grams: 80, sure: true, kcal: 28, protein: 0.6, carb: 6, fat: 0.1 };

afterEach(() => vi.unstubAllGlobals());

describe('fotoğrafı internette inceleme: uygulama', () => {
  const answer = (body: unknown, status = 200) => vi.fn(async (..._: unknown[]) => new Response(JSON.stringify(body), { status }));
  const online = (on: boolean) => vi.stubGlobal('navigator', { onLine: on });
  beforeEach(() => online(true));

  it('bilinen yemek uygulamanın değerleriyle, listede olmayan modelinkiyle gelir; bozuk kalem atılır', () => {
    const list = readFoods([{ id: 'menemen', grams: 200.4, sure: true }, carrots, null, { id: 'yok-boyle', grams: 50 }, { id: 'ayran', grams: 99_999 }, { id: 'menemen', grams: 90 }, { ...carrots, name: '—' }], foods);
    expect(list.map((x) => [x.food.id, x.grams])).toEqual([['menemen', 200], ['ai-haşlanmış-havuç', 80]]);
    expect(list[0].food).toBe(foods.get('menemen'));
    const own = list[1].food;
    expect(own).toMatchObject({ name: 'Haşlanmış havuç', per100: { kcal: 35, protein: 0.8, carb: 7.5, fat: 0.1 } });
    // Alerjeni, eti ve domuzu bilinmiyor: "yok" sayılmaz
    expect([own.allergens, own.diet, own.pork]).toEqual([undefined, undefined, undefined]);
  });

  it('alkolün enerjisi makrolarda görünmese de içki gelir; kişinin düzenlediği kayıt modelinkinin önüne geçer', () => {
    const raki = { name: 'rakı', grams: 80, kcal: 180, protein: 0, carb: 0, fat: 0 };
    expect(readFoods([raki, { ...raki, name: 'incir' }, { ...raki, name: 'beyaz şarap', grams: 20, kcal: 180 }], foods).map((x) => x.food.id)).toEqual(['ai-rakı']);
    const mine = { ...readFoods([raki], foods)[0].food, name: 'Benim rakım' };
    expect(readFoods([raki], new Map([...foods, [mine.id, mine]]))[0].food).toBe(mine);
  });

  it('makroları enerjisini tutmayan yiyecek eklenmez', () => {
    expect(readFoods([{ ...carrots, kcal: 400 }, { ...carrots, kcal: undefined }], foods)).toEqual([]);
  });

  it('yalnız fotoğraf gider; aynı fotoğraf iki kez gönderilmez', async () => {
    const f = answer({ foods: [{ id: 'menemen', grams: 200, sure: true }] });
    vi.stubGlobal('fetch', f);
    const p = photo();
    const [a, b] = await Promise.all([lookOnline(p, foods), lookOnline(p, foods)]);
    expect(a).toEqual(b);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/api\/foto\?dil=tr$/);
    expect(init).toMatchObject({ method: 'POST', body: p, credentials: 'omit' });
    expect(Object.keys(init.headers!)).toEqual(['Content-Type']);
  });

  it('nedeni ayırır ve hata saklanmaz, yeniden denenebilir', async () => {
    const why = (p: Blob) => lookOnline(p, foods).then(() => 'oldu', (e: unknown) => (e as CloudError).reason);
    const f = answer({ error: 'hak' }, 429);
    vi.stubGlobal('fetch', f);
    expect(await why(photo())).toBe('quota');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { status: 200 })));
    expect(await why(photo())).toBe('failed');
    online(false);
    const p = photo();
    expect(await why(p)).toBe('offline');
    expect(f).toHaveBeenCalledTimes(1);
    online(true);
    vi.stubGlobal('fetch', answer({ foods: [] }));
    expect(await why(p)).toBe('oldu');
  });
});

describe('fotoğraf ucu (sahte modelle)', () => {
  // SOF0: 1024×768
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 3, 0, 4, 0, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);
  const req = (body: Uint8Array | undefined = jpeg, o: { origin?: string; method?: string; ip?: string; lang?: string } = {}) =>
    new Request(`https://ziftbase.com/yemilo/api/foto?dil=${o.lang ?? 'tr'}`, { method: o.method ?? 'POST', headers: { origin: o.origin ?? ORIGINS[0], 'cf-connecting-ip': o.ip ?? '1.1.1.1' }, body: o.method ? undefined : new Blob([body as Uint8Array<ArrayBuffer>]) });
  const says = (content: string) => vi.fn(async (_: object) => ({ choices: [{ message: { content } }] }));
  const ok = () => says('```json\n{"foods": [{"id": "menemen", "name": "menemen", "grams": 200.4, "kcal": 250, "protein": 12, "carbs": 9, "fat": 18, "sure": true}]}\n```');

  it('bilinen yemekte kimlik ve gram, bilinmeyende besin değerleri döner', async () => {
    const res = await createHandler({ ask: ok() })(req());
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGINS[0]);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ foods: [{ id: 'menemen', grams: 200, sure: true }] });
    const raw = { id: 'diger', name: ' havuç\n<b>', grams: 80, kcal: 28, protein: 0.6, carbs: 6, fat: 0.1, sure: 1 };
    expect(clean([raw, raw, { ...raw, fat: 90 }, { ...raw, name: '' }, { id: 'ayran', grams: 1e6 }, { id: 'ayran' }, null, 'x'])).toEqual([{ name: 'havuç b', grams: 80, sure: false, kcal: 28, protein: 0.6, carb: 6, fat: 0.1 }]);
    expect(clean([{ id: 'simit', grams: 120 }, { id: 'simit', grams: 115 }])).toEqual([{ id: 'simit', grams: 235, sure: false }]);
    expect(clean(Object.keys(KNOWN).map((id) => ({ id, grams: 10 })))).toHaveLength(LIMITS.foods);
  });

  it('yabancı adresi, yöntemi, büyük dosyayı ve JPEG olmayanı modele sormadan reddeder', async () => {
    const ask = ok();
    const h = createHandler({ ask });
    for (const origin of ORIGINS) expect((await h(req(undefined, { origin, method: 'OPTIONS' }))).headers.get('access-control-allow-origin')).toBe(origin);
    const alien = await h(req(jpeg, { origin: 'https://baska.example' }));
    expect([alien.status, alien.headers.get('access-control-allow-origin')]).toEqual([403, null]);
    expect((await h(req(undefined, { method: 'GET' }))).status).toBe(405);
    expect((await h(req(new Uint8Array(LIMITS.bytes + 1)))).status).toBe(413);
    expect((await h(req(new Uint8Array([1, 2, 3])))).status).toBe(415);
    expect(jpegSize(jpeg)).toEqual({ w: 1024, h: 768 });
    expect(ask).not.toHaveBeenCalled();
  });

  it('kişi başına sınır aşılmaz, ertesi gün sıfırlanır', async () => {
    let now = Date.UTC(2027, 0, 2);
    const h = createHandler({ ask: ok(), now: () => now });
    for (let i = 0; i < LIMITS.perClient; i++) expect((await h(req())).status).toBe(200);
    expect((await h(req())).status).toBe(429);
    expect((await h(req(jpeg, { ip: '2.2.2.2' }))).status).toBe(200);
    now += 86_400_000;
    expect((await h(req())).status).toBe(200);
  });

  it('günlük ücretsiz hak bitince o gün bir daha sorulmaz', async () => {
    let now = Date.UTC(2027, 0, 2);
    const ask = vi.fn(async (_: object): Promise<unknown> => { throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); });
    const h = createHandler({ ask, now: () => now });
    expect([(await h(req())).status, (await h(req(jpeg, { ip: '2.2.2.2' }))).status]).toEqual([429, 429]);
    expect(ask).toHaveBeenCalledTimes(1);
    now += 86_400_000;
    await h(req());
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('gece yarısını geçen ret, yeni günün hakkını kapatmaz', async () => {
    let now = Date.UTC(2027, 0, 2, 23, 59, 59);
    const late: (() => void)[] = [];
    const ask = vi.fn((_: object): Promise<unknown> => (late.length ? Promise.resolve({ response: '{"foods": []}' }) : new Promise((_ok, no) => late.push(() => no(new Error('4006: neurons'))))));
    const h = createHandler({ ask, now: () => now });
    const first = h(req());
    await vi.waitFor(() => expect(late).toHaveLength(1));
    now += 5000;
    expect((await h(req())).status).toBe(200);
    late[0]();
    expect((await first).status).toBe(429);
    expect((await h(req())).status).toBe(200);
  });

  it('boyu söylenmeyen büyük gövde sınırda kesilir', async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({ pull(c) { sent += 100_000; c.enqueue(new Uint8Array(100_000)); } });
    const r = new Request('https://ziftbase.com/yemilo/api/foto', { method: 'POST', headers: { origin: ORIGINS[0] }, body, duplex: 'half' } as RequestInit);
    expect((await createHandler({ ask: ok() })(r)).status).toBe(413);
    expect(sent).toBeLessThan(LIMITS.bytes * 2);
  });

  it('modelin hata metni istemciye geçmez; okunamayan yanıt boş tabak sayılmaz', async () => {
    const res = await createHandler({ ask: async () => { throw new Error('3040: gizli-deger'); } })(req());
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('gizli-deger');
    expect((await createHandler({ ask: says('Bir tabak görüyorum') })(req())).status).toBe(502);
    expect((await createHandler({ ask: says('{"foods": [{"id": "ayr') })(req())).status).toBe(502);
    expect(parse('{"foods": []}')).toEqual([]);
  });

  it('modele söylenen her yemek uygulamada vardır; ad kişinin dilinde istenir, düşünme kapalıdır', async () => {
    expect(Object.keys(KNOWN).filter((id) => !foods.has(id))).toEqual([]);
    expect(Object.values(KNOWN).every(Boolean)).toBe(true);
    const ask = ok();
    await createHandler({ ask })(req(jpeg, { lang: 'en' }));
    expect(JSON.stringify(ask.mock.calls[0][0])).toContain('in English');
    expect(ask.mock.calls[0][0]).toMatchObject({ temperature: 0, chat_template_kwargs: { enable_thinking: false } });
    expect(prompt('tr')).toContain('in Turkish');
  });
});

describe('anahtar güvenliği', () => {
  it('istemci kodu sunucu dosyasını, sağlayıcı adresini veya anahtar adını içermez', () => {
    for (const f of files('src')) expect(readFileSync(f, 'utf8'), f).not.toMatch(/from '[^']*server\/|API_KEY|x-goog-api-key|api\.openai\.com|api\.anthropic\.com|generativelanguage/);
  });
  it('depodaki hiçbir dosyada anahtara benzeyen değer yok', () => {
    const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((f) => /\.(m?[jt]sx?|json|md|ya?ml|html|py|env.*|txt|xml|plist|gradle)$/.test(f) && f !== 'package-lock.json');
    const bad = tracked.filter((f) => /\bsk-[A-Za-z0-9_-]{20,}|\bAIza[A-Za-z0-9_-]{30,}|\bgh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
});
