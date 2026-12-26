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
import { asker, LABELS, MODELS, OUT_TOKENS, parse, PROMPT, realCost, TEXT_TOKENS, worstCost } from '../server/providers.mjs';
import { twinsOf } from '../src/data/visionTwins.ts';

const FOODS = new Map([...CATALOG, ...(usda.foods ?? usda)].map((f) => [f.id, f]));
const EDGE = 1024; // uygulamanın sakladığı fotoğraf boyutu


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
  const ask = await asker(model);
  for (const ph of all()) {
    const key = `${ph.set}/${ph.f}`;
    if (done.photos[key]?.foods) continue;
    const { data, info } = await shrink(ph.path);
    const worst = worstCost(model, info.width, info.height);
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
    const cost = realCost(model, r.usage, worst);
    done.spent += cost;
    done.photos[key] = { ...parse(r.text), ms: Math.round(performance.now() - t), usage: r.usage, cost };
    writeFileSync(out, JSON.stringify(done));
  }
  console.log(`${model}: ${Object.keys(done.photos).length} fotoğraf, ${usd(done.spent)} $`);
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
