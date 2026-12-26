import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyse, CLOUD, isWeak, type LocalResult } from '../../src/lib/hybrid';
import { clean, createHandler, jpegSize, LIMITS } from '../../server/analyse.mjs';
import { MODELS, worstCost } from '../../server/providers.mjs';

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const weak: LocalResult = { guesses: [{ id: 'elma', score: 0.08 }], parts: [] };
const strong: LocalResult = { guesses: [{ id: 'elma', score: 0.3 }], parts: [] };
const cloud = { endpoint: 'https://sunucu.example/analiz', timeoutMs: 200 };
const photo = new Blob([new Uint8Array([1])], { type: 'image/jpeg' });
const known = (id: string) => ['elma', 'muz', 'armut'].includes(id);
const answer = (foods: unknown) => vi.fn(async (..._: unknown[]) => new Response(JSON.stringify({ foods })));

afterEach(() => vi.unstubAllGlobals());

describe('hibrit analiz: istemci', () => {
  it('bulut kapalı gelir ve izin olsa bile hiç istek gitmez', async () => {
    const f = answer([]);
    vi.stubGlobal('fetch', f);
    expect(CLOUD.endpoint).toBe('');
    const r = await analyse(photo, async () => weak, { consent: true, force: true, known });
    expect(r).toEqual({ ...weak, extra: [], cloud: 'kapalı' });
    expect(f).not.toHaveBeenCalled();
  });

  it('açık olsa da izin yoksa, cihaz sonucu yeterliyse ya da internet yoksa sorulmaz', async () => {
    const f = answer([]);
    vi.stubGlobal('fetch', f);
    expect((await analyse(photo, async () => weak, { consent: false, known, cloud })).cloud).toBe('kapalı');
    expect((await analyse(photo, async () => strong, { consent: true, known, cloud })).cloud).toBe('gerekmedi');
    expect((await analyse(photo, async () => weak, { consent: true, online: false, known, cloud })).cloud).toBe('çevrimdışı');
    expect(f).not.toHaveBeenCalled();
    expect(isWeak({ guesses: [], parts: [] })).toBe(true);
  });

  it('zayıf sonuçta sorar; tanınmayan, bozuk ve cihazın zaten gördüğü yiyecekleri atar', async () => {
    const f = answer([{ id: 'muz', sure: true, grams: 120 }, { id: 'elma', sure: true }, { id: 'uydurma', sure: true }, { id: 'armut' }, null]);
    vi.stubGlobal('fetch', f);
    const r = await analyse(photo, async () => weak, { consent: true, known, cloud });
    expect(r.cloud).toBe('kullanıldı');
    expect(r.extra).toEqual([{ id: 'muz', sure: true, grams: 120 }]);
    expect(r.guesses).toBe(weak.guesses);
    const init = f.mock.calls[0][1] as RequestInit;
    expect(init.credentials).toBe('omit');
    expect(JSON.stringify(init.headers)).not.toMatch(/key|auth/i);
  });

  it('bulut hata verirse, bozuk yanıt dönerse ya da gecikirse cihazın sonucu kalır', async () => {
    const bad = [async () => new Response('x', { status: 500 }), async () => new Response('{"foods":5}'), (_: unknown, i: RequestInit) => new Promise((_, no) => i.signal!.addEventListener('abort', () => no(new Error('süre'))))];
    for (const f of bad) {
      vi.stubGlobal('fetch', f);
      expect(await analyse(photo, async () => weak, { consent: true, known, cloud })).toEqual({ ...weak, extra: [], cloud: 'başarısız' });
    }
  });
});

describe('hibrit analiz: ara sunucu (sahte modelle)', () => {
  const origin = 'https://uygulama.example';
  // SOF0: 1024×768
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 3, 0, 4, 0, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);
  const model = 'claude-haiku-5-5';
  const req = (body: Uint8Array | undefined = jpeg, o: { origin?: string; method?: string } = {}) =>
    new Request('https://sunucu.example/analiz', { method: o.method ?? 'POST', headers: { origin: o.origin ?? origin }, body: o.method ? undefined : new Blob([body as Uint8Array<ArrayBuffer>]) });
  const ok = vi.fn(async () => ({ text: '{"foods":[{"id":"mercimek-corbasi","grams":250.4,"sure":true},{"id":"yok-boyle","grams":10,"sure":true},{"id":"ayran","grams":99999,"sure":false}]}', usage: { in: 6000, out: 150 } }));

  it('yalnız tanınan yemekleri ve akla uygun gramı döndürür', async () => {
    const h = createHandler({ model, origin, dailyUsd: 1, ask: ok });
    const r = await h(req());
    expect(r.status).toBe(200);
    expect(r.headers.get('access-control-allow-origin')).toBe(origin);
    expect(await r.json()).toEqual({ model, foods: [{ id: 'mercimek-corbasi', sure: true, grams: 250 }, { id: 'ayran', sure: false }] });
    expect(clean([{ id: 'ayran', g: 1, sure: true }, { id: 'ayran', g: 2, sure: true }])).toHaveLength(1);
  });

  it('yabancı adresi, yöntemi, büyük dosyayı ve JPEG olmayanı modele sormadan reddeder', async () => {
    const ask = vi.fn();
    const h = createHandler({ model, origin, dailyUsd: 1, ask });
    expect((await h(req(jpeg, { origin: 'https://baska.example' }))).status).toBe(403);
    expect((await h(req(undefined, { method: 'GET' }))).status).toBe(405);
    expect((await h(req(new Uint8Array(LIMITS.bytes + 1)))).status).toBe(413);
    expect((await h(req(new Uint8Array([1, 2, 3])))).status).toBe(415);
    expect(jpegSize(jpeg)).toEqual({ w: 1024, h: 768 });
    expect(ask).not.toHaveBeenCalled();
  });

  it('günlük dolar tavanı ve kişi sınırı aşılmaz, ertesi gün sıfırlanır', async () => {
    let now = Date.UTC(2026, 11, 26);
    const ask = vi.fn(async () => ({ text: '{"foods":[]}' })); // jeton bildirilmezse en kötü ücret yazılır
    const worst = worstCost(model, 1024, 768);
    const h = createHandler({ model, origin, dailyUsd: worst * 2.5, ask, now: () => now });
    expect([(await h(req())).status, (await h(req())).status, (await h(req())).status]).toEqual([200, 200, 429]);
    expect(ask).toHaveBeenCalledTimes(2);
    now += 86_400_000;
    expect((await h(req())).status).toBe(200);
    const one = createHandler({ model, origin, dailyUsd: 100, ask: ok });
    for (let i = 0; i < LIMITS.perClient; i++) await one(req(), 'a');
    expect((await one(req(), 'a')).status).toBe(429);
    expect((await one(req(), 'b')).status).toBe(200);
    expect((await createHandler({ model, origin, dailyUsd: 0, ask })(req())).status).toBe(429);
  });

  it('sağlayıcı hatasının metni istemciye geçmez', async () => {
    const h = createHandler({ model, origin, dailyUsd: 1, ask: async () => { throw new Error('HTTP 401: anahtar gizli-deger'); } });
    const r = await h(req());
    expect(r.status).toBe(502);
    expect(await r.text()).not.toContain('gizli-deger');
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
  it('fiyatı bilinmeyen model çalıştırılmaz', () => {
    expect(() => createHandler({ model: 'bilinmeyen', origin: 'x', dailyUsd: 1 })).toThrow();
    for (const m of Object.values(MODELS)) expect(m.in > 0 && m.out > 0).toBe(true);
  });
});
