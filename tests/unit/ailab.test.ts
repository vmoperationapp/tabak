import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowed } from '../../dev/ai-lab/plugin';
import { childEnv, claudeStop, failure, judgeCodex, judgeGrok, parseFoods, ask, Stop } from '../../dev/ai-lab/providers';
import { traces } from '../../scripts/check-bundle.mjs';
import { pairedCI, scoreOne, type Truth } from '../../dev/ai-lab/score';

const food = (id: string, g = 100, kcal = 100, name = id) => ({ id, name, g, kcal, sure: true });
const req = (headers: Record<string, string>, remoteAddress = '127.0.0.1') => ({ headers, socket: { remoteAddress } }) as unknown as Parameters<typeof allowed>[0];

afterEach(() => vi.unstubAllGlobals());

describe('yapay zekâ test modu: ücret ve gizlilik', () => {
  it('araçlara API anahtarı ve oturum değişkeni geçmez', () => {
    const env = childEnv({ PATH: 'x', USERPROFILE: 'u', OPENAI_API_KEY: '1', CODEX_API_KEY: '1', ANTHROPIC_API_KEY: '1', ANTHROPIC_AUTH_TOKEN: '1', XAI_API_KEY: '1', GEMINI_API_KEY: '1', CLAUDE_CODE_OAUTH_TOKEN: '1', OPENAI_BASE_URL: '1' });
    expect(env).toEqual({ PATH: 'x', USERPROFILE: 'u' });
  });

  it('Codex: sınıra gelince, kota okunamayınca ya da hesapta kredi varken durur', () => {
    const q = (p: number, w: number, credits = { hasCredits: false, unlimited: false }) => judgeCodex({ rateLimits: { primary: { usedPercent: p }, secondary: { usedPercent: w }, credits } }).ok;
    expect(q(30, 16)).toBe(true);
    expect(q(70, 16)).toBe(false);
    expect(q(30, 50)).toBe(false);
    expect(q(1, 1, { hasCredits: true, unlimited: false })).toBe(false);
    expect(judgeCodex(undefined).ok).toBe(false);
    expect(judgeCodex({ rateLimits: {} }).ok).toBe(false);
    expect(judgeCodex({ rateLimits: { primary: { usedPercent: 10 }, credits: { hasCredits: false, unlimited: false } } }).ok).toBe(false);
    expect(judgeCodex({ rateLimits: { primary: { usedPercent: 10 }, secondary: { usedPercent: 10 } } }).ok).toBe(false);
    expect(q(NaN, 10)).toBe(false);
    expect(q(-1, 10)).toBe(false);
    expect(q(10, Infinity)).toBe(false);
  });

  it('Grok: ücretli ek kullanım açıksa, bakiye varsa ya da kota okunamazsa başlamaz', () => {
    const q = (cap?: number, prepaid?: number) => judgeGrok({ config: { ...(cap !== undefined && { onDemandCap: { val: cap } }), ...(prepaid !== undefined && { prepaidBalance: { val: prepaid } }) } }).ok;
    expect(q(0, 0)).toBe(true);
    expect(judgeGrok({ config: { creditUsagePercent: 50, onDemandCap: { val: 0 }, prepaidBalance: { val: 0 } } }).ok).toBe(false);
    expect(q(500, 0)).toBe(false);
    expect(q(0, 100)).toBe(false);
    expect(q(0)).toBe(false);
    expect(q(undefined, 0)).toBe(false);
    expect(judgeGrok(undefined).ok).toBe(false);
  });

  it('Claude: API anahtarına ya da kota dışı kullanıma geçerse durur', () => {
    expect(claudeStop({ type: 'system', subtype: 'init', apiKeySource: 'ANTHROPIC_API_KEY' })).toBeTruthy();
    expect(claudeStop({ type: 'system', subtype: 'init', apiKeySource: 'none' })).toBeNull();
    expect(claudeStop({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', isUsingOverage: true } })).toBeTruthy();
    expect(claudeStop({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected' } })).toBeTruthy();
    expect(claudeStop({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed' } })).toBeNull();
  });

  it('kota, ödeme ve oturum hataları işlemi durdurur; sıradan hata durdurmaz', () => {
    for (const m of ['HTTP 429: RESOURCE_EXHAUSTED', "You've hit your usage limit", 'HTTP 403: billing', 'Not logged in · Please run /login']) expect(failure(m)).toBeInstanceOf(Stop);
    expect(failure('Süre doldu')).not.toBeInstanceOf(Stop);
  });

  it('listede olmayan (ücretli) model istek yapılmadan reddedilir', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    await expect(ask('gemini', new Uint8Array([1]), 'gemini-4-carbon')).rejects.toBeInstanceOf(Stop);
    expect(f).not.toHaveBeenCalled();
  });

  it('yerel ucu yalnız bu bilgisayardaki test ekranı kullanabilir', () => {
    const h = { host: 'localhost:5173', 'x-tabak-ai-lab': '1' };
    expect(allowed(req(h))).toBe(true);
    expect(allowed(req({ ...h, origin: 'http://localhost:5173' }))).toBe(true);
    expect(allowed(req({ ...h, origin: 'https://baska.example' }))).toBe(false);
    expect(allowed(req({ host: 'baska.example', 'x-tabak-ai-lab': '1' }))).toBe(false);
    expect(allowed(req({ host: 'localhost:5173' }))).toBe(false);
    expect(allowed(req(h, '192.168.1.20'))).toBe(false);
  });

  it('fotoğraflar, anahtar dosyası ve araçlar depoya giremez; derleme, pakette iz bulursa durur', () => {
    for (const f of ['eval/ai-lab/foto/a.jpg', 'eval/ai-lab/set.json', '.env.ai-lab', 'dev/ai-lab/node_modules/x']) expect(() => execFileSync('git', ['check-ignore', '-q', f]), f).not.toThrow();
    expect(readFileSync('src/App.tsx', 'utf8')).toContain("import.meta.env.DEV ? lazy(() => import('../dev/ai-lab/AiLab')) : null");
    // Derlemenin kendisi de denetler: iz kalırsa `npm run build` durur, yayın yapılmaz
    const dir = mkdtempSync(join(tmpdir(), 'tabak-paket-'));
    writeFileSync(join(dir, 'a.js'), 'service unavailable');
    expect(traces(dir)).toEqual([]);
    writeFileSync(join(dir, 'b.js'), 'fetch("/__ai-lab/analiz")');
    expect(traces(dir)).toHaveLength(1);
    rmSync(dir, { recursive: true });
    const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
    expect(scripts.build).toMatch(/vite build && node scripts\/check-bundle\.mjs dist$/);
    expect(scripts['build:native']).toContain('check-bundle.mjs dist-native');
  });
});

describe('yapay zekâ test modu: puanlama', () => {
  const t: Truth = { set: 'x', g: 200, kcal: 300, foods: [{ ids: ['elma'], re: 'apple' }, { ids: [], re: 'broccoli' }] };

  it('listedeki adı, yanlış adı ve serbest adı ayrı sayar; hata gerçek değerle ölçülür', () => {
    const r = scoreOne(t, [food('elma', 150, 80, 'red apple'), food('diger', 100, 40, 'steamed broccoli'), food('muz', 10, 9, 'banana')]);
    expect(r).toMatchObject({ want: 1, hit: 1, wrong: 1, named: 2, nameWant: 2, dg: 60, dk: -171 });
  });

  it('bir tahmin birden fazla gerçek kalemi karşılamaz; ikiz kimlikler yeniden eşleşebilir', () => {
    const truth: Truth = { set: 'x', foods: [
      { ids: ['kuru-fasulye', 'muz'], re: 'bean|banana' },
      { ids: ['etli-kuru-fasulye'], re: 'bean' },
    ] };
    const bean = food('kuru-fasulye', 100, 100, 'bean');
    const banana = food('muz', 100, 100, 'banana');
    expect(scoreOne(truth, [bean])).toMatchObject({ want: 2, hit: 1, named: 1 });
    expect(scoreOne(truth, [bean, banana])).toMatchObject({ hit: 2, wrong: 0, named: 2 });
    expect(scoreOne(truth, [banana, bean])).toMatchObject({ hit: 2, wrong: 0, named: 2 });
    expect(scoreOne(truth, [banana, bean, banana])).toMatchObject({ hit: 2, wrong: 1, named: 2 });
  });

  it('gerçek gram ve kalori yoksa hata hesaplanmaz', () => {
    const r = scoreOne({ set: 'x', partial: true, foods: t.foods }, [food('elma'), food('muz')]);
    expect(r.dg).toBeUndefined();
    expect(r.dk).toBeUndefined();
    expect(r.wrong).toBe(0);
  });

  it('eşleştirilmiş fark aralığı farkı içerir', () => {
    const [d, lo, hi] = pairedCI([10, 20, 30, 40], [20, 30, 35, 60], 2000);
    expect(d).toBe(-11.25);
    expect(lo).toBeLessThan(d);
    expect(hi).toBeGreaterThan(d);
  });

  it('okunamayan yanıt boş liste sayılmaz; tanınmayan kimlik "diger" olur', () => {
    expect(() => parseFoods('bilmiyorum')).toThrow();
    expect(parseFoods('```json\n{"foods":[{"id":"uydurma","name":"x","grams":-5,"kcal":"12","sure":1}]}\n```')).toEqual([{ id: 'diger', name: 'x', g: 0, kcal: 12, sure: false }]);
  });
});
