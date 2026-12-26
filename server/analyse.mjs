// Fotoğraf analizi için küçük ara sunucu. KAPALIDIR: hiçbir yere kurulmadı, uygulama adresini bilmez (src/lib/hybrid.ts, CLOUD.endpoint boş).
// Amacı: sağlayıcının API anahtarı telefonda, istemci kodunda veya depoda değil, yalnız sunucunun gizli değişkeninde dursun.
// Web standardı Request/Response kullanır; Node, Deno, Cloudflare Workers ve Vercel'de aynı kod çalışır (docs/hibrit-mimari.md).
//
// Koruma: yalnız kayıtlı uygulama adresinden POST, yalnız JPEG, en çok 700 KB, kişi başına ve toplam günlük sınır, dolar tavanı.
// Fotoğraf diske veya günlüğe yazılmaz; yanıtta yalnız uygulamanın tanıdığı yemek kimlikleri döner.
import { asker, LABELS, MODELS, parse, realCost, worstCost } from './providers.mjs';

export const LIMITS = { bytes: 700_000, perClient: 20, grams: 2000, foods: 12 };
const day = (now) => new Date(now).toISOString().slice(0, 10);

/** JPEG başlığından genişlik ve yükseklik; JPEG değilse null */
export function jpegSize(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}
function base64(b) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
/** Yalnız tanınan kimlikler, akla uygun gram; aynı yemek bir kez */
export function clean(foods) {
  const out = new Map();
  for (const f of foods) if (Object.hasOwn(LABELS, f.id) && !out.has(f.id)) out.set(f.id, { id: f.id, sure: f.sure === true, ...(f.g > 0 && f.g <= LIMITS.grams ? { grams: Math.round(f.g) } : {}) });
  return [...out.values()].slice(0, LIMITS.foods);
}

/**
 * @param {{ model: string, origin: string, dailyUsd: number, ask?: Function, now?: () => number }} o
 *   origin: uygulamanın adresi; dailyUsd: günlük harcama tavanı (0 ise hiç istek gitmez); ask: sınamada sahte model
 */
export function createHandler({ model, origin, dailyUsd, ask, now = Date.now }) {
  if (!MODELS[model]) throw new Error(`Bilinmeyen model: ${model}`);
  // Sayaçlar bellektedir: birden çok kopya çalışan bir ortamda paylaşılan bir sayaç gerekir (docs/hibrit-mimari.md)
  let today = '', spent = 0, clients = new Map();
  const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type', Vary: 'Origin' };
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

  return async (req, client = req.headers.get('cf-connecting-ip') ?? 'tek') => {
    if (req.headers.get('origin') !== origin) return reply(403, { error: 'adres' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return reply(405, { error: 'yöntem' });
    if (Number(req.headers.get('content-length') ?? 0) > LIMITS.bytes) return reply(413, { error: 'boyut' });
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length > LIMITS.bytes) return reply(413, { error: 'boyut' });
    const size = jpegSize(bytes);
    if (!size || size.w > 2048 || size.h > 2048) return reply(415, { error: 'görüntü' });

    if (day(now()) !== today) [today, spent, clients] = [day(now()), 0, new Map()];
    const used = clients.get(client) ?? 0;
    const worst = worstCost(model, size.w, size.h);
    if (used >= LIMITS.perClient || spent + worst > dailyUsd) return reply(429, { error: 'günlük sınır' });
    clients.set(client, used + 1);
    spent += worst; // aynı anda gelen istekler tavanı aşmasın: önce en kötüsü ayrılır, sonra gerçeği yazılır
    try {
      const r = await (ask ?? (await asker(model)))(model, MODELS[model], base64(bytes));
      spent += realCost(model, r.usage, worst) - worst;
      const p = parse(r.text);
      return p.foods ? reply(200, { model, foods: clean(p.foods) }) : reply(502, { error: 'yanıt okunamadı' });
    } catch {
      return reply(502, { error: 'sağlayıcı' }); // sağlayıcının hata metni istemciye geçmez
    }
  };
}
