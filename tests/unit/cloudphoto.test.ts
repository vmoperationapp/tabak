import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clean, createHandler, jpegSize, LIMITS, ORIGINS, parse, PROMPT } from '../../server/analyse.mjs';
import { DIARY_NAMES, foodId, SAID, spoken } from '../../server/names.mjs';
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
  const ok = () => says('```json\n{"foods": [{"seen": "soft eggs with tomato", "en": "menemen", "name": "menemen", "grams": 200.4, "kcal": 250, "protein": 12, "carbs": 9, "fat": 18, "sure": true}]}\n```');

  it('bilinen yemekte kimlik ve gram, bilinmeyende besin değerleri döner', async () => {
    const res = await createHandler({ ask: ok() })(req());
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGINS[0]);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ foods: [{ id: 'menemen', grams: 200, sure: true }] });
    const raw = { name: ' kereviz\n<b>', en: 'celeriac', grams: 80, kcal: 28, protein: 0.6, carbs: 6, fat: 0.1, sure: 1 };
    expect(clean([raw, raw, { ...raw, fat: 90 }, { ...raw, name: '', en: '' }, { name: 'ayran', grams: 1e6 }, { name: 'ayran' }, null, 'x'])).toEqual([{ name: 'kereviz b', grams: 80, sure: false, kcal: 28, protein: 0.6, carb: 6, fat: 0.1 }]);
    expect(clean([raw], 'en')).toMatchObject([{ name: 'celeriac' }]);
    expect(clean([{ name: 'simit', grams: 120 }, { name: 'Simit', grams: 115 }])).toEqual([{ id: 'simit', grams: 235, sure: false }]);
    expect(clean(CATALOG.map((f) => ({ name: f.name, grams: 10 })))).toHaveLength(LIMITS.foods);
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

  it('model önce gördüğünü yazar, listeden seçmeye zorlanmaz; düşünme kapalıdır', async () => {
    const ask = ok();
    await createHandler({ ask })(req(jpeg, { lang: 'en' }));
    expect(ask.mock.calls[0][0]).toMatchObject({ temperature: 0, chat_template_kwargs: { enable_thinking: false } });
    expect(JSON.stringify(ask.mock.calls[0][0])).toContain('Look closely before naming');
    expect(PROMPT.indexOf('- seen:')).toBeLessThan(PROMPT.indexOf('- name:'));
    expect(PROMPT).toContain('never the nearest one');
    expect(PROMPT).not.toMatch(/tavuk-sote|Food ids/);
    // Modele söylenen her ad geri geldiğinde listede bulunur
    expect(DIARY_NAMES.filter((n) => !foodId(n))).toEqual([]);
    expect(DIARY_NAMES.length).toBeGreaterThan(CATALOG.length);
  });
});

describe('söylenen adı listeye bağlama', () => {
  const ids = (list: [name: string, en?: string, seen?: string][]) => list.map((x) => foodId(...x));

  it('aynı yemek farklı söylense de bulunur', () => {
    expect(ids([['Sebzeli tavuk sote'], ['salçalı tavuk', 'chicken stew', 'chicken pieces in tomato sauce'], ['Hünkar Beğendi'], ['zeytinyağlı ıspanak'], ['mercimek çorbası'], ['domates dilimleri'], ['tam buğday ekmeği'], ['çay']])).toEqual([
      'tavuk-sote', 'tavuk-sote', 'hunkar-begendi', 'ispanak-yemegi', 'mercimek-corbasi', 'domates', 'tam-bugday-ekmegi', 'cay',
    ]);
    // Türkçesi tutmazsa İngilizcesine bakılır
    expect(foodId('kavrulmuş sebzeli et', 'beef stew', 'beef cubes in tomato sauce')).toBe('et-sote');
    expect(clean([{ en: 'black olives', seen: 'black olives in a bowl', grams: 30 }])).toMatchObject([{ id: 'siyah-zeytin' }]);
    expect([foodId('zeytin', 'olives', 'green olives'), foodId('zeytin', 'olives', 'small dark olives')]).toEqual(['yesil-zeytin', 'siyah-zeytin']);
  });

  it('tavuk, kırmızı et ve balık birbirine bağlanmaz; belirsiz ad zorlanmaz', () => {
    expect(ids([['balık'], ['ızgara balık', 'grilled fish'], ['tavuk'], ['çikolatalı pasta', 'chocolate layer cake'], ['tereyağlı ekmek'], ['börek'], ['salçalı yemek'], ['etli patates yemeği', 'beef and potato stew'], ['tavuklu taze fasulye'], ['']])).toEqual(Array(10).fill(null));
    expect(foodId('sote', 'chicken saute', 'chicken pieces')).toBe('tavuk-sote');
    expect(foodId('levrek', 'sea bass', 'chicken pieces in tomato sauce')).toBe('levrek');
    expect(foodId('güveç', 'chicken casserole', 'chicken pieces in a clay pot')).toBeNull();
    expect(foodId('köfte', 'fish cakes', 'fried fish patties')).toBeNull();
  });

  it('domuz görüldüyse domuzsuz yemeğe bağlanmaz; türü yazılmamış sosis dana sayılmaz', () => {
    expect(ids([['dana sosis', 'sausage', 'grilled pork sausages'], ['et sote', 'pork stew', 'pork cubes in sauce'], ['pizza', 'pepperoni pizza'], ['peynirli pizza', 'cheese pizza', 'pizza with ham'], ['makarna', 'pasta', 'pasta with bacon'], ['sosis', 'sausages', 'fried sausages'], ['salam', 'salami']])).toEqual(Array(7).fill(null));
    expect(ids([['dana sosis', 'sausages', 'fried sausages'], ['domuz kaburga', 'pork ribs'], ['hamburger', 'hamburger', 'beef patty in a bun, no bacon']])).toEqual(['us-dana-sosis', 'us-domuz-kaburga', 'us-hamburger']);
    // Kendi adıyla kalan yiyeceğin domuz bilgisi "bilinmiyor"dur, tercihi olana uyarı çıkar
    const own = readFoods(clean([{ name: 'et sote', en: 'pork stew', seen: 'pork cubes', grams: 200, kcal: 300, protein: 30, carbs: 8, fat: 16 }]), foods)[0].food;
    expect([own.id, own.pork, own.diet]).toEqual(['ai-et-sote', undefined, undefined]);
  });

  it('etli olanı ayırır, sucukluyu etli saymaz', () => {
    expect(foodId('kuru fasulye', 'white bean stew', 'white beans and beef cubes in tomato sauce')).toBe('etli-kuru-fasulye');
    expect(foodId('kuru fasulye', 'white bean stew', 'white beans in tomato sauce, no meat')).toBe('kuru-fasulye');
    expect(foodId('sucuklu kuru fasulye', 'white bean stew with sausage', 'white beans, sausage pieces')).toBeNull();
  });

  it('listedeki her yemek kendi adıyla kendine bağlanır; elle yazılan adlar var olan yemeklerindir', () => {
    expect(Object.keys(SAID).filter((id) => !foods.has(id))).toEqual([]);
    const lost = [...foods.values()].flatMap((f) => spoken(f.name).map((n) => [n, f.id, foodId(n)])).filter(([, id, got]) => id !== got);
    expect(lost).toEqual([]);
    for (const [id, said] of Object.entries(SAID)) for (const s of said.split(',')) expect([s.trim(), foodId(s)]).toEqual([s.trim(), id]);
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
