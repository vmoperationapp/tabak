// Bulut görsel modelleri: ölçüm betiği (scripts/multimodal-bench.mjs) ve isteğe bağlı sunucu (server/analyse.mjs) aynı istemi, şemayı ve
// istek kodunu kullanır; ölçülen neyse çalışan da odur. Uygulamanın istemci paketine GİRMEZ (tests/unit/hybrid.test.ts denetler).
// Anahtarlar yalnız bu kodun çalıştığı makinenin ortam değişkenlerinden okunur.
import { VISION_LABELS, VISION_LABELS_US, VISION_LABELS_WORLD } from '../src/data/visionLabels.ts';

export const LABELS = { ...VISION_LABELS, ...VISION_LABELS_US, ...VISION_LABELS_WORLD };

/** Fiyatlar 26 Aralık 2026'da resmî sayfalardan okundu; 1 milyon jeton başına dolar. `once` = yıl sonuna kadar geçerli indirim. */
export const MODELS = {
  'gemini-3.5-flash-lite': { by: 'gemini', in: 0.3, out: 2.5, image: gemini, think: 'minimal' },
  'gemini-3.8-flash': { by: 'gemini', in: 1.5, out: 7.5, image: gemini, think: 'low', once: '31 Aralık 2026’ya kadar yarısı' },
  'gemini-helium': { by: 'gemini', in: 1.5, out: 7.5, image: gemini, think: 'minimal' },
  'gpt-6-luna': { by: 'openai', in: 0.1, out: 0.5, image: openai, think: 'low' },
  'gpt-6.1-terra': { by: 'openai', in: 1, out: 5, image: openai, think: 'low' },
  'gpt-6.2-sol': { by: 'openai', in: 2, out: 10, image: openai, think: 'low' },
  'claude-haiku-5-5': { by: 'claude', in: 0.1, out: 0.5, image: claude, think: 'low' },
  'claude-sonnet-5-6': { by: 'claude', in: 2, out: 10, image: claude, think: 'low' },
  'claude-opus-5-6': { by: 'claude', in: 4, out: 20, image: claude, think: 'low' },
};
/** Fotoğrafın kaç jeton sayıldığı (sağlayıcıların kendi kuralı). */
function gemini() { return 1120; }
function openai(w, h) { return Math.ceil(Math.min(2500, Math.ceil(w / 32) * Math.ceil(h / 32)) * 1.2); }
function claude(w, h) { return Math.ceil(w / 28) * Math.ceil(h / 28); }

export const PROMPT = `You are labelling a food photo for a calorie diary.
List every distinct food or drink that is clearly visible and that a person would log separately. Do not list garnish, sauce traces, tableware or guesses.
For each one give:
- id: the best matching id from the list below. Prefer the most specific id. If nothing on the list matches, use "diger".
- grams: your best estimate of the edible weight visible in the photo, in grams.
- sure: true only if you would bet on the identification.
If there is no food, return an empty list.

Food ids:
${Object.entries(LABELS).map(([id, d]) => `${id}: ${d}`).join('\n')}`;
export const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['foods'],
  properties: { foods: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'grams', 'sure'],
    properties: { id: { type: 'string' }, grams: { type: 'number' }, sure: { type: 'boolean' } } } } },
};
export const TEXT_TOKENS = Math.ceil(PROMPT.length / 2.6); // yemek kimlikleri Türkçe olduğu için temkinli oran
export const OUT_TOKENS = 200;
export const MAX_OUT = 4000; // düşünme dahil üst sınır; tavan hesabı bunu kullanır

/** Bir isteğin tutabileceği en yüksek ücret (dolar) */
export const worstCost = (model, w, h) => ((TEXT_TOKENS * 1.5 + MODELS[model].image(w, h)) * MODELS[model].in + MAX_OUT * MODELS[model].out) / 1e6;
/** Gerçek ücret; sağlayıcı jeton bildirmezse en kötü durum yazılır, harcama olduğundan az gösterilmez */
export const realCost = (model, usage, worst) => (usage ? (usage.in * MODELS[model].in + usage.out * MODELS[model].out) / 1e6 : worst);

/** (model, ayar, base64 JPEG) → { text, usage } işlevini verir */
export const asker = async (model) => ({ gemini: askGemini, openai: askOpenAI, claude: MODELS[model].by === 'claude' ? await claudeAsker() : undefined })[MODELS[model].by];

/** Model metnini kalemlere çevirir; bozuk yanıt boş sayılmaz, hata olarak yazılır. */
export function parse(text) {
  try {
    const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return { foods: j.foods.map((x) => ({ id: String(x.id), g: Number(x.grams) || 0, sure: x.sure === true })) };
  } catch {
    return { error: 'JSON okunamadı', raw: String(text).slice(0, 300) };
  }
}

async function post(url, headers, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  if (r.ok) return r.json();
  const e = new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
  e.fatal = [400, 401, 402, 403, 404, 429].includes(r.status);
  throw e;
}
const need = (name) => process.env[name] || (() => { throw Object.assign(new Error(`${name} ortam değişkeni yok`), { fatal: true }); })();

async function askGemini(model, p, b64) {
  const j = await post('https://generativelanguage.googleapis.com/v1beta/interactions', { 'x-goog-api-key': need('GEMINI_API_KEY'), 'Api-Revision': '2026-05-20' }, {
    model, store: false,
    input: [{ type: 'text', text: PROMPT }, { type: 'image', data: b64, mime_type: 'image/jpeg' }],
    generation_config: { thinking_level: p.think },
    response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA },
  });
  const text = (j.steps ?? []).filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? []).map((c) => c.text ?? '').join('');
  const u = j.usage;
  return { text, usage: u?.total_input_tokens ? { in: u.total_input_tokens, out: (u.total_output_tokens ?? 0) + (u.total_thought_tokens ?? 0) } : undefined };
}

async function askOpenAI(model, p, b64) {
  const j = await post('https://api.openai.com/v1/responses', { Authorization: `Bearer ${need('OPENAI_API_KEY')}` }, {
    model, store: false, max_output_tokens: MAX_OUT, reasoning: { effort: p.think },
    input: [{ role: 'user', content: [{ type: 'input_text', text: PROMPT }, { type: 'input_image', image_url: `data:image/jpeg;base64,${b64}`, detail: 'high' }] }],
    text: { format: { type: 'json_schema', name: 'plate', strict: true, schema: SCHEMA } },
  });
  const parts = (j.output ?? []).filter((o) => o.type === 'message').flatMap((o) => o.content);
  return { text: parts.map((c) => c.text ?? '').join(''), usage: j.usage && { in: j.usage.input_tokens, out: j.usage.output_tokens } };
}

/** Resmî paket uygulamaya bağımlılık olarak eklenmez; sunucuda ve ölçümde: npm install --no-save @anthropic-ai/sdk */
async function claudeAsker() {
  const { default: Anthropic } = await import('@anthropic-ai/sdk').catch(() => { throw new Error('Önce: npm install --no-save @anthropic-ai/sdk'); });
  const client = new Anthropic();
  return async (model, p, b64) => {
    try {
      const r = await client.messages.create({
        model, max_tokens: MAX_OUT,
        output_config: { effort: p.think, format: { type: 'json_schema', schema: SCHEMA } },
        messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } }, { type: 'text', text: PROMPT }] }],
      });
      const usage = { in: r.usage.input_tokens, out: r.usage.output_tokens };
      return { text: r.stop_reason === 'end_turn' ? r.content.filter((b) => b.type === 'text').map((b) => b.text).join('') : `durma nedeni: ${r.stop_reason}`, usage };
    } catch (e) {
      if (e instanceof Anthropic.APIError && [400, 401, 403, 404, 429].includes(e.status)) e.fatal = true;
      throw e;
    }
  };
}
