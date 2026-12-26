// Bulut ve yerel çok kipli modelleri aynı fotoğraf, aynı istem ve aynı puanlamayla karşılaştırır. Uygulamanın parçası değildir.
//
//   node scripts/multimodal-bench.mjs tahmin   <set>...                       ağ isteği YOK; her modelin tahmini ücretini yazar
//   node scripts/multimodal-bench.mjs hazirla  <set>... --cikti is.json       yerel model için istem ve dosya listesi (scripts/ml/vlm-local.py okur)
//   node scripts/multimodal-bench.mjs calistir <set>... --model <ad> --tavan <dolar> --cikti sonuc.json
//   node scripts/multimodal-bench.mjs puanla   <set>... --sonuc a.json[,b.json]
//
// <set>: gercekler.json=foto_klasoru  (biçim: scripts/ml/plate-set.json; tartılı sette yiyeceklerde "g" alanı da olur)
//        tek=foto_klasoru             (dosya adı <yemek kimliği>_NN.jpg; her fotoğrafta tek yemek)
//
// ÜCRET: "calistir" gerçek para harcar. Anahtar yalnız ortam değişkeninden okunur (GEMINI_API_KEY, OPENAI_API_KEY; Claude için
// "ant auth login" oturumu veya ANTHROPIC_API_KEY), hiçbir yere yazılmaz. --tavan zorunludur; sıradaki istek tavanı aşabilecekse durur.
// Yalnız halka açık fotoğraflarla kullan: kişisel fotoğraf gönderme (Gemini'nin ücretsiz katmanı içeriği ürün geliştirmede kullanıyor).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import { CATALOG } from '../src/data/catalog.ts';
import usda from '../src/data/usda.json' with { type: 'json' };
import { VISION_LABELS, VISION_LABELS_US, VISION_LABELS_WORLD } from '../src/data/visionLabels.ts';
import { twinsOf } from '../src/data/visionTwins.ts';

const LABELS = { ...VISION_LABELS, ...VISION_LABELS_US, ...VISION_LABELS_WORLD };
const FOODS = new Map([...CATALOG, ...(usda.foods ?? usda)].map((f) => [f.id, f]));
const EDGE = 1024; // uygulamanın sakladığı fotoğraf boyutu

/** Fiyatlar 26 Aralık 2026'da resmî sayfalardan okundu; 1 milyon jeton başına dolar. `once` = yıl sonuna kadar geçerli indirim. */
const MODELS = {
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

const PROMPT = `You are labelling a food photo for a calorie diary.
List every distinct food or drink that is clearly visible and that a person would log separately. Do not list garnish, sauce traces, tableware or guesses.
For each one give:
- id: the best matching id from the list below. Prefer the most specific id. If nothing on the list matches, use "diger".
- grams: your best estimate of the edible weight visible in the photo, in grams.
- sure: true only if you would bet on the identification.
If there is no food, return an empty list.

Food ids:
${Object.entries(LABELS).map(([id, d]) => `${id}: ${d}`).join('\n')}`;
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['foods'],
  properties: { foods: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'grams', 'sure'],
    properties: { id: { type: 'string' }, grams: { type: 'number' }, sure: { type: 'boolean' } } } } },
};
const TEXT_TOKENS = Math.ceil(PROMPT.length / 2.6); // yemek kimlikleri Türkçe olduğu için temkinli oran
const OUT_TOKENS = 200;
const MAX_OUT = 4000; // düşünme dahil üst sınır; tavan hesabı bunu kullanır

const [cmd, ...rest] = process.argv.slice(2);
const opt = (n) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : undefined);
const sets = rest.filter((x, i) => !x.startsWith('--') && !(rest[i - 1] ?? '').startsWith('--')).map(readSet);

function readSet(spec) {
  const [truth, dir] = [spec.slice(0, spec.lastIndexOf('=')), spec.slice(spec.lastIndexOf('=') + 1)];
  if (truth === 'tek') {
    const files = readdirSync(dir).filter((f) => /_\d+\.(jpe?g|png|webp)$/i.test(f));
    return { name: `tek:${basename(dir)}`, dir, photos: files.map((f) => ({ f, foods: [{ id: f.replace(/_\d+\.\w+$/, '') }] })) };
  }
  const raw = JSON.parse(readFileSync(truth, 'utf8')).gorseller;
  return { name: basename(truth, '.json'), dir, photos: Object.entries(raw).filter(([f]) => existsSync(join(dir, f))).map(([f, v]) => ({ f, foods: v.yiyecekler })) };
}
const shrink = (file) => sharp(file, { failOn: 'none' }).rotate().flatten({ background: '#ffffff' })
  .resize({ width: EDGE, height: EDGE, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer({ resolveWithObject: true });
const all = () => sets.flatMap((s) => s.photos.map((p) => ({ ...p, set: s.name, path: join(s.dir, p.f) })));
const usd = (n, d = 4) => n.toFixed(d);

if (!sets.length) {
  console.error('En az bir set gerekli: gercekler.json=klasor veya tek=klasor');
  process.exit(2);
}

if (cmd === 'tahmin') {
  const n = all().length;
  const [w, h] = [1024, 768];
  console.log(`${n} fotoğraf; istem ~${TEXT_TOKENS} jeton, yanıt ~${OUT_TOKENS}; düşünmeli sütunda 1.000 jeton daha. Ağ isteği yapılmadı.\n`);
  console.log('| Model | Foto jetonu | Bir analiz | Düşünmeyle | Bu ölçümün tamamı | 5 kişi × günde 3 foto (ayda 450) |\n|---|---|---|---|---|---|');
  for (const [m, p] of Object.entries(MODELS)) {
    const img = p.image(w, h);
    const base = ((TEXT_TOKENS + img) * p.in + OUT_TOKENS * p.out) / 1e6;
    const hard = base + (1000 * p.out) / 1e6;
    console.log(`| ${m}${p.once ? ` (${p.once})` : ''} | ${img} | ${usd(base)} $ | ${usd(hard)} $ | ${usd(base * n, 2)}–${usd(hard * n, 2)} $ | ${usd(base * 450, 2)}–${usd(hard * 450, 2)} $ |`);
  }
} else if (cmd === 'hazirla') {
  writeFileSync(opt('--cikti'), JSON.stringify({ prompt: PROMPT, ids: Object.keys(LABELS), photos: all().map((p) => ({ set: p.set, f: p.f, path: p.path })) }));
  console.log(`${all().length} fotoğraf → ${opt('--cikti')}`);
} else if (cmd === 'calistir') {
  await run();
} else if (cmd === 'puanla') {
  for (const file of opt('--sonuc').split(',')) score(JSON.parse(readFileSync(file, 'utf8')));
} else {
  console.error('Komut: tahmin | hazirla | calistir | puanla');
  process.exit(2);
}

async function run() {
  const model = opt('--model'), cap = Number(opt('--tavan')), out = opt('--cikti');
  const p = MODELS[model];
  if (!p || !(cap > 0) || !out) throw new Error('--model, --tavan (dolar) ve --cikti zorunlu. Modeller: ' + Object.keys(MODELS).join(', '));
  const done = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : { model, spent: 0, photos: {} };
  const ask = { gemini: askGemini, openai: askOpenAI, claude: await claudeAsker() }[p.by];
  for (const ph of all()) {
    const key = `${ph.set}/${ph.f}`;
    if (done.photos[key]?.foods) continue;
    const { data, info } = await shrink(ph.path);
    const worst = ((TEXT_TOKENS * 1.5 + p.image(info.width, info.height)) * p.in + MAX_OUT * p.out) / 1e6;
    if (done.spent + worst > cap) {
      console.log(`Tavan: ${usd(done.spent)} $ harcandı, sıradaki istek ${usd(worst)} $ tutabilir; ${cap} $ aşılmasın diye duruldu.`);
      break;
    }
    const t = performance.now();
    let r;
    try {
      r = await ask(model, p, data.toString('base64'));
    } catch (e) {
      console.error(`${key}: ${e.message}`);
      if (e.fatal) break;
      done.photos[key] = { error: e.message };
      continue;
    }
    // Sağlayıcı jeton bildirmezse en kötü durum yazılır; harcama olduğundan az gösterilmez
    const cost = r.usage ? (r.usage.in * p.in + r.usage.out * p.out) / 1e6 : worst;
    done.spent += cost;
    done.photos[key] = { ...parse(r.text), ms: Math.round(performance.now() - t), usage: r.usage, cost };
    writeFileSync(out, JSON.stringify(done));
  }
  console.log(`${model}: ${Object.keys(done.photos).length} fotoğraf, ${usd(done.spent)} $`);
}

/** Model metnini kalemlere çevirir; bozuk yanıt boş sayılmaz, hata olarak yazılır. */
function parse(text) {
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

/** Resmî paket uygulamaya bağımlılık olarak eklenmez; yalnız bu ölçüm için: npm install --no-save @anthropic-ai/sdk */
async function claudeAsker() {
  if (MODELS[opt('--model')]?.by !== 'claude') return undefined;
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

function score(res) {
  for (const s of sets) {
    const c = { photos: 0, bad: 0, want: 0, hit: 0, extra: 0, other: 0, g: [], k: [], ms: [] };
    for (const p of s.photos) {
      const r = res.photos[`${s.name}/${p.f}`];
      if (!r) continue;
      c.photos++;
      const want = new Set(p.foods.map((x) => x.id));
      c.want += want.size;
      if (!r.foods) { c.bad++; continue; }
      const got = new Set(r.foods.map((x) => x.id));
      // Fotoğrafta ayırt edilemeyen ikizler (visionTwins.ts) doğru sayılır; uygulama da onları tek öneride gösterir
      const same = (x, y) => x === y || twinsOf(x).includes(y);
      c.hit += [...want].filter((id) => [...got].some((g) => same(g, id))).length;
      for (const g of got) if (![...want].some((id) => same(g, id))) FOODS.has(g) ? c.extra++ : c.other++;
      if (r.ms) c.ms.push(r.ms);
      if (p.foods.every((x) => x.g > 0)) {
        const sum = (l, f) => l.reduce((a, x) => a + f(x), 0);
        const kcal = (x) => (x.kcal ?? ((FOODS.get(x.id)?.per100.kcal ?? 0) * x.g) / 100);
        c.g.push(Math.abs(sum(r.foods, (x) => x.g) - sum(p.foods, (x) => x.g)));
        c.k.push(Math.abs(sum(r.foods, kcal) - sum(p.foods, kcal)));
      }
    }
    const avg = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
    const med = [...c.ms].sort((a, b) => a - b)[c.ms.length >> 1];
    console.log(`${res.model} | ${s.name}: ${c.photos} fotoğraf, bulunan ${c.hit}/${c.want}, yanlış ${c.extra}, liste dışı ${c.other}, okunamayan yanıt ${c.bad}`
      + (c.g.length ? `, ortalama hata ${avg(c.g).toFixed(0)} g / ${avg(c.k).toFixed(0)} kcal` : '') + (med ? `, ortanca ${(med / 1000).toFixed(1)} sn` : ''));
  }
}
