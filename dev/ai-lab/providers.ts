// YALNIZ GELİŞTİRME. Fotoğrafı, kullanıcının kendi üyeliğiyle sağlayıcının RESMÎ aracına sorar (docs/ai-test-modu.md).
// Uygulamanın yayınlanan paketine girmez (tests/unit/ailab.test.ts denetler). Kurallar:
//   1. Araçlara yalnız izinli ortam değişkenleri geçer (CHILD_ENV). API anahtarı geçmediği için hiçbiri ücretli API'ye düşemez.
//   2. Oturum bilgisi okunmaz, kopyalanmaz, yazdırılmaz; girişi aracın kendisi yönetir.
//   3. Kota dolunca ya da ücretli kredi ihtimali görününce Stop atılır; çağıran işlemi bitirir, başka yola geçmez.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LABELS } from '../../server/providers.mjs';
import { PROVIDERS, type Answer, type LabFood, type ProviderId, type Quota } from './shared.ts';

/** Kota doldu, oturum yok ya da ücret riski var: ölçüm durur, yeniden denenmez */
export class Stop extends Error {}

export const PROMPT = `You are labelling a food photo for a calorie diary.
List every distinct food or drink that is clearly visible and that a person would log separately. Do not list garnish, sauce traces, tableware or guesses.
For each one give:
- id: the best matching id from the list below. Prefer the most specific id. If nothing on the list matches, use "diger".
- name: a short English name of what you see.
- grams: your best estimate of the edible weight visible in the photo, in grams.
- kcal: your best estimate of the energy in that amount, in kcal.
- sure: true only if you would bet on the identification.
If there is no food, return an empty list. Judge only from the photo. Do not run commands, search the web or read other files.

Food ids:
${Object.entries(LABELS).map(([id, d]) => `${id}: ${d}`).join('\n')}`;

export const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['foods'],
  properties: { foods: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'name', 'grams', 'kcal', 'sure'],
    properties: { id: { type: 'string' }, name: { type: 'string' }, grams: { type: 'number' }, kcal: { type: 'number' }, sure: { type: 'boolean' } } } } },
};

/** Model metnini kalemlere çevirir; okunamayan yanıt boş liste sayılmaz, hata olur. */
export function parseFoods(text: string): LabFood[] {
  const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as { foods: Record<string, unknown>[] };
  if (!Array.isArray(j.foods)) throw new Error('Yanıtta yiyecek listesi yok');
  return j.foods.map((x) => ({ id: Object.hasOwn(LABELS, String(x.id)) ? String(x.id) : 'diger', name: String(x.name ?? '').slice(0, 80), g: Math.max(0, Number(x.grams) || 0), kcal: Math.max(0, Number(x.kcal) || 0), sure: x.sure === true }));
}

const ALLOWED = new Set(['PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'USERPROFILE', 'HOME', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'PROGRAMFILES', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'USER', 'USERNAME', 'SHELL', 'TERM']);
/** Araçlara geçen ortam: izin listesi. OPENAI_API_KEY, ANTHROPIC_*, XAI_API_KEY gibi her şey dışarıda kalır. */
export const childEnv = (env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(env).filter(([k]) => ALLOWED.has(k.toUpperCase())));

const HERE = dirname(fileURLToPath(import.meta.url));
const LIMIT_WORDS = /usage.?limit|rate.?limit|quota|too many requests|\b429\b|\b402\b|\b403\b|insufficient|credit|billing|subscription|not logged in|log ?in|unauthori[sz]ed|\b401\b|authenticat/i;
/** Hata metninde kota, ödeme ya da oturum geçiyorsa Stop, yoksa sıradan hata */
export const failure = (message: string) => (LIMIT_WORDS.test(message) ? new Stop(message.slice(0, 300)) : new Error(message.slice(0, 300)));

function tool(pkg: string): string {
  const root = join(HERE, 'node_modules', pkg);
  if (!existsSync(root)) throw new Stop('Araç kurulu değil: npm install --prefix dev/ai-lab');
  const { bin } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { bin: string | Record<string, string> };
  return join(root, typeof bin === 'string' ? bin : Object.values(bin)[0]);
}

/** Aracı boş bir klasörde çalıştırır: proje dosyalarını, CLAUDE.md'yi ve doğru cevapları göremez */
function start(pkg: string, args: string[], cwd: string, extra: NodeJS.ProcessEnv = {}) {
  const file = tool(pkg);
  const native = file.endsWith('.exe');
  return spawn(native ? file : process.execPath, native ? args : [file, ...args], { cwd, env: { ...childEnv(), ...extra }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
}

interface Rpc { id?: number; method?: string; params?: Record<string, never>; result?: Record<string, never>; error?: { message?: string } }
/** Satır başına bir JSON konuşan araçlar için: satırları okur, süre dolunca kapatır */
function talk(pkg: string, args: string[], cwd: string, input: string | null, onLine: (m: never, write: (m: unknown) => void) => void, timeoutMs = 120_000, extra: NodeJS.ProcessEnv = {}): Promise<{ stderr: string }> {
  return new Promise((resolve, reject) => {
    let p: ReturnType<typeof start>;
    try { p = start(pkg, args, cwd, extra); } catch (e) { return reject(e); }
    let out = '', err = '', failed: unknown;
    // Araç kendi alt sürecini açıyor (Windows'ta yalnız üsttekini kapatmak yetmez); sonuç, süreç bitince verilir
    const stop = (e: unknown) => {
      if (failed) return;
      failed = e;
      // A restricted Windows session can deny taskkill. Close the protocol first.
      p.stdin?.end();
      const fallback = setTimeout(() => {
        p.kill();
        p.stdout?.destroy();
        p.stderr?.destroy();
      }, 1500);
      fallback.unref();
      p.once('close', () => clearTimeout(fallback));
      if (process.platform === 'win32' && p.pid) spawn('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      else p.kill();
    };
    const timer = setTimeout(() => stop(new Error('Süre doldu')), timeoutMs);
    const write = (m: unknown) => p.stdin!.write(JSON.stringify(m) + '\n');
    p.stdout!.setEncoding('utf8').on('data', (d: string) => {
      out += d;
      for (let i; (i = out.indexOf('\n')) >= 0 && !failed; out = out.slice(i + 1)) {
        let m: unknown;
        try { m = JSON.parse(out.slice(0, i)); } catch { continue; }
        try { onLine(m as never, write); } catch (e) { stop(e); }
      }
    });
    p.stderr!.setEncoding('utf8').on('data', (d: string) => { err = (err + d).slice(-2000); });
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.on('close', () => { clearTimeout(timer); if (failed) reject(failed); else resolve({ stderr: err }); });
    p.stdin!.on('error', () => {});
    if (input !== null) p.stdin!.end(input);
    else onLine({ basla: true } as never, write);
  });
}

async function inEmptyDir<T>(jpeg: Uint8Array, run: (dir: string, photo: string) => Promise<T>): Promise<T> {
  const base = join(tmpdir(), 'tabak-ai-lab');
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(join(base, 'is-'));
  const photo = join(dir, 'photo.jpg');
  writeFileSync(photo, jpeg);
  try { return await run(dir, photo); } finally { try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* geçici klasör; silinemezse işletim sistemi temizler */ } }
}

// ---------- ChatGPT: Codex aracı, "Sign in with ChatGPT" ----------
const CODEX = '@openai/codex';
const CHATGPT_ONLY = ['-c', 'forced_login_method="chatgpt"'];

interface CodexLimits { rateLimits?: { primary?: { usedPercent: number } | null; secondary?: { usedPercent: number } | null; credits?: { hasCredits: boolean; unlimited: boolean } | null } }
/** Codex kotası: beş saatlikte %70, haftalıkta %50 geçilmez (kota ChatGPT'nin öteki kullanımlarıyla ortaktır). Satın alınmış kredi varsa hiç başlanmaz. */
export function judgeCodex(r: CodexLimits | undefined): Quota {
  const l = r?.rateLimits;
  if (!l) return { ok: false, text: 'Kota okunamadı' };
  if (l.credits?.hasCredits === true || l.credits?.unlimited === true) return { ok: false, text: 'Hesapta satın alınmış kredi var; kota bitince harcanabileceği için başlanmadı' };
  const used = l.primary?.usedPercent, weekly = l.secondary?.usedPercent;
  // Eksik ya da geçersiz veri sıfır kullanım demek değildir. Ücret durumunu da açıkça doğrula.
  if (l.credits?.hasCredits !== false || l.credits?.unlimited !== false ||
      typeof used !== 'number' || !Number.isFinite(used) || used < 0 || used > 100 ||
      typeof weekly !== 'number' || !Number.isFinite(weekly) || weekly < 0 || weekly > 100) {
    return { ok: false, text: 'Kota veya kredi durumu tam okunamadı; başlanmadı' };
  }
  const ok = used < 70 && weekly < 50;
  return { ok, used, weekly, text: `5 saatlik %${used}, haftalık %${weekly}${ok ? '' : ': sınıra gelindi, durduruldu'}` };
}
export async function codexQuota(): Promise<Quota> {
  let limits: CodexLimits | undefined;
  await talk(CODEX, ['app-server', ...CHATGPT_ONLY, '-c', 'mcp_servers={}'], tmpdir(), null, (m: Rpc & { basla?: boolean }, write) => {
    if (m.basla) write({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'tabak-ai-lab', version: '1' } } });
    else if (m.id === 1) { write({ jsonrpc: '2.0', method: 'initialized' }); write({ jsonrpc: '2.0', id: 2, method: 'account/rateLimits/read', params: {} }); }
    else if (m.id === 2) { limits = m.result as CodexLimits | undefined; throw new Done(); }
  }, 20_000).catch((e) => { if (!(e instanceof Done)) throw e; });
  return judgeCodex(limits);
}
class Done extends Error {}

const askChatgpt = (jpeg: Uint8Array, model: string) => inEmptyDir(jpeg, async (dir, photo) => {
  writeFileSync(join(dir, 'schema.json'), JSON.stringify(SCHEMA));
  let text = '', error = '', usage: Answer['usage'];
  await talk(CODEX, ['exec', ...CHATGPT_ONLY, '-c', 'mcp_servers={}', '--ephemeral', '--skip-git-repo-check', '--ignore-user-config', '--ignore-rules', '--no-subagents', '--no-read-memories', '--web-search', 'disabled',
    '-s', 'read-only', '--json', '-m', model, '--effort', 'low', '--output-schema', join(dir, 'schema.json'), '-i', photo, '-'], dir, PROMPT, (m: { type: string; message?: string; error?: { message: string }; item?: { type: string; text: string }; usage?: { input_tokens: number; output_tokens: number } }) => {
    if (m.type === 'item.completed' && m.item?.type === 'agent_message') text = m.item.text;
    if (m.type === 'turn.completed' && m.usage) usage = { in: m.usage.input_tokens, out: m.usage.output_tokens };
    if (m.type === 'turn.failed' || m.type === 'error') error = m.error?.message ?? m.message ?? 'hata';
  }).then(({ stderr }) => { if (!text && !error) error = stderr || 'yanıt yok'; });
  if (!text) throw failure(error);
  return { text, usage };
});

// ---------- Claude: Claude Code, claude.ai oturumu ----------
interface ClaudeEvent { type: string; subtype?: string; apiKeySource?: string; is_error?: boolean; result?: string; structured_output?: unknown; usage?: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number }; rate_limit_info?: { status?: string; isUsingOverage?: boolean } }
/** Claude Code'un bildirdiği durum ölçümü durdurmayı gerektiriyor mu? */
export function claudeStop(m: ClaudeEvent): string | null {
  if (m.type === 'system' && m.subtype === 'init' && m.apiKeySource && m.apiKeySource !== 'none') return 'Claude Code API anahtarı kullanıyor; üyelik dışı ücret olmasın diye durduruldu';
  if (m.type === 'rate_limit_event' && (m.rate_limit_info?.isUsingOverage || m.rate_limit_info?.status === 'rejected')) return 'Claude üyelik kotası doldu';
  return null;
}
const askClaude = (jpeg: Uint8Array, model: string) => inEmptyDir(jpeg, async (dir) => {
  let text = '', error = '', usage: Answer['usage'];
  const input = JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: Buffer.from(jpeg).toString('base64') } }, { type: 'text', text: PROMPT }] } }) + '\n';
  const { stderr } = await talk('@anthropic-ai/claude-code', ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence',
    '--system-prompt', 'You label food photos. Answer only with the requested JSON.', '--model', model, '--effort', 'low', '--json-schema', JSON.stringify(SCHEMA)], dir, input, (m: ClaudeEvent) => {
    const stop = claudeStop(m);
    if (stop) throw new Stop(stop);
    if (m.type !== 'result') return;
    if (m.is_error) error = m.result ?? m.subtype ?? 'hata';
    else text = m.structured_output ? JSON.stringify(m.structured_output) : (m.result ?? '');
    if (m.usage) usage = { in: m.usage.input_tokens + (m.usage.cache_read_input_tokens ?? 0) + (m.usage.cache_creation_input_tokens ?? 0), out: m.usage.output_tokens };
  });
  if (!text) throw failure(error || stderr || 'yanıt yok');
  return { text, usage };
});

// ---------- Grok: Grok Build aracı, grok.com oturumu (ACP arayüzü) ----------
interface GrokBilling { config?: { creditUsagePercent?: number; onDemandCap?: { val: number }; prepaidBalance?: { val: number } } }
/** Grok kotası biterse ücretli kullanım ancak isteğe bağlı sınır ya da ön ödemeli bakiye varsa mümkündür; ikisi de sıfır değilse başlanmaz. Haftalık kotada %50 geçilmez. */
export function judgeGrok(r: GrokBilling | undefined): Quota {
  const cap = r?.config?.onDemandCap?.val, prepaid = r?.config?.prepaidBalance?.val;
  if (cap === undefined || prepaid === undefined) return { ok: false, text: 'Kota okunamadı' };
  if (cap !== 0 || prepaid !== 0) return { ok: false, text: 'Hesapta ücretli ek kullanım açık ya da bakiye var; kota bitince harcanabileceği için başlanmadı' };
  // Yüzde, hiç kullanım yokken gönderilmiyor
  const weekly = r?.config?.creditUsagePercent ?? 0, ok = weekly < 50;
  return { ok, weekly, text: `haftalık %${weekly}, ücretli ek kullanım kapalı${ok ? '' : ': sınıra gelindi, durduruldu'}` };
}

const askGrok = (jpeg: Uint8Array, model: string) => inEmptyDir(jpeg, async (dir) => {
  let text = '', error = '', session = '', usage: { in: number; out: number } | undefined;
  type Acp = Rpc & { basla?: boolean; params?: { update?: { sessionUpdate: string; content?: { text?: string } } }; result?: { sessionId?: string; _meta?: { modelId?: string; inputTokens?: number; outputTokens?: number } } };
  // Araç, ev klasöründeki Claude ve Cursor ayarlarını, kancalarını ve MCP sunucularını kendiliğinden yükler. Ev klasörü boş gösterilir; yalnız kendi oturumunu bulur.
  const isolated = { USERPROFILE: dir, HOME: dir, GROK_HOME: join(homedir(), '.grok'), GROK_MANAGED_MCPS_ENABLED: 'false' };
  const { stderr } = await talk('@xai-official/grok', ['--no-auto-update', '--disable-web-search', '--no-subagents', '--no-memory', 'agent', 'stdio'], dir, null, (m: Acp, write) => {
    const send = (id: number, method: string, params: object) => write({ jsonrpc: '2.0', id, method, params });
    if (m.basla) return send(1, 'initialize', { protocolVersion: 1, clientCapabilities: {} });
    // Araç kullanma izni istenirse verilmez
    if (m.method === 'session/request_permission') return write({ jsonrpc: '2.0', id: m.id, result: { outcome: { outcome: 'cancelled' } } });
    if (m.method === 'session/update' && m.params?.update?.sessionUpdate === 'agent_message_chunk') text += m.params.update.content?.text ?? '';
    if (m.method) return;
    if (m.error) { error = m.error.message ?? 'hata'; throw failure(error); }
    if (m.id === 1) return send(2, 'session/new', { cwd: dir, mcpServers: [], _meta: { systemPromptOverride: 'You label food photos. Answer only with the requested JSON.' } });
    if (m.id === 2) { session = m.result?.sessionId ?? ''; return send(3, '_x.ai/billing', {}); }
    if (m.id === 3) { const q = judgeGrok(m.result as GrokBilling | undefined); if (!q.ok) throw new Stop(q.text); return send(4, 'session/set_config_option', { sessionId: session, configId: 'model', value: model }); }
    if (m.id === 4) return send(5, 'session/set_config_option', { sessionId: session, configId: 'reasoning_effort', value: 'low' });
    if (m.id === 5) return send(6, 'session/prompt', { sessionId: session, prompt: [{ type: 'image', data: Buffer.from(jpeg).toString('base64'), mimeType: 'image/jpeg' }, { type: 'text', text: `${PROMPT}\n\nAnswer with JSON only, matching this schema: ${JSON.stringify(SCHEMA)}` }] });
    if (m.id === 6) {
      const x = m.result?._meta;
      if (x?.modelId !== model) throw new Stop(`İstenen ${model}, yanıtlayan ${x?.modelId ?? 'bilinmiyor'}`);
      if (x.inputTokens) usage = { in: x.inputTokens, out: x.outputTokens ?? 0 };
      throw new Done();
    }
  }, 120_000, isolated).catch((e) => { if (e instanceof Done) return { stderr: '' }; throw e; });
  if (!text) throw failure(error || stderr || 'yanıt yok');
  return { text, usage };
});

// ---------- Gemini: resmî API, faturasız projenin anahtarı ----------
/** Anahtar yalnız ortam değişkeninden ya da depoya girmeyen .env.ai-lab dosyasından okunur */
function geminiKey(): string {
  const file = join(HERE, '../../.env.ai-lab');
  const key = process.env.GEMINI_API_KEY || (existsSync(file) ? /^GEMINI_API_KEY=(.+)$/m.exec(readFileSync(file, 'utf8'))?.[1].trim() : '');
  if (!key) throw new Stop('Gemini anahtarı yok (docs/ai-test-modu.md)');
  return key;
}
async function askGemini(jpeg: Uint8Array, model: string) {
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey(), 'Api-Revision': '2026-05-20' }, signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({ model, store: false, input: [{ type: 'text', text: PROMPT }, { type: 'image', data: Buffer.from(jpeg).toString('base64'), mime_type: 'image/jpeg' }], generation_config: { thinking_level: 'low' }, response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA } }),
  });
  if (!r.ok) throw failure(`HTTP ${r.status}: ${(await r.text()).slice(0, 250)}`);
  const j = (await r.json()) as { steps?: { type: string; content?: { text?: string }[] }[]; usage?: { total_input_tokens?: number; total_output_tokens?: number; total_thought_tokens?: number } };
  const text = (j.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).map((c) => c.text ?? '').join('');
  return { text, usage: j.usage?.total_input_tokens ? { in: j.usage.total_input_tokens, out: (j.usage.total_output_tokens ?? 0) + (j.usage.total_thought_tokens ?? 0) } : undefined };
}

const ASK = { chatgpt: askChatgpt, claude: askClaude, grok: askGrok, gemini: askGemini };

export async function ask(id: ProviderId, jpeg: Uint8Array, model = PROVIDERS[id].models[0]): Promise<Answer> {
  if (!PROVIDERS[id].models.includes(model)) throw new Stop(`${model} izinli modeller arasında değil`);
  const t = performance.now();
  const { text, usage } = await ASK[id](jpeg, model);
  return { foods: parseFoods(text), ms: Math.round(performance.now() - t), model, usage };
}
