// Etiket okumayı gerçek tarayıcıda ölçer: src/lib/ocr.ts Vite ile derlenir, alt yoldan (/alt/) sunulur,
// fotoğraflar tek tek okunur. Önce: node scripts/copy-ort.mjs
//   node scripts/ml/ocr-eval.mjs <veri-klasörü> [--split dev|test] [--browser chromium|webkit] [--ids a,b]
//   node scripts/ml/ocr-eval.mjs <veri-klasörü> --score <okuma.json>     (okumadan yeniden puanla)
// Veri klasörü depo dışında: data/set.json (id, group, split, truth, basis) ve photos/<id>.jpg
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parseLabel } from '../../src/lib/labelParser.ts';

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: { split: { type: 'string', default: 'dev' }, browser: { type: 'string', default: 'chromium' }, ids: { type: 'string' }, score: { type: 'string' }, out: { type: 'string' } },
});
const dir = resolve(positionals[0] ?? '.');
const only = opt.ids?.split(',');
const set = JSON.parse(readFileSync(join(dir, 'data/set.json'), 'utf8')).filter((x) => (only ? only.includes(x.id) : x.split === opt.split));

async function readAll() {
  const { build } = await import('vite');
  const pw = await import('@playwright/test');
  const base = '/alt/';
  const built = await build({
    configFile: false, logLevel: 'error', base, publicDir: false, worker: { format: 'es' }, define: { __ORT_VERSION__: JSON.stringify(readdirSync('public/ort')[0]) },
    build: { write: false, target: 'es2022', minify: false, rollupOptions: { input: { 'ocr-eval': resolve('src/lib/ocr.ts') }, preserveEntrySignatures: 'strict', output: { entryFileNames: '[name].js' } } },
  });
  const files = new Map([built].flat().flatMap((b) => b.output).map((o) => [base + o.fileName, o.code ?? o.source]));
  const entry = [...files.keys()].find((k) => k.includes('ocr-eval'));
  const mime = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.json': 'application/json' };
  const outside = [];
  const server = createServer((req, res) => {
    const p = decodeURIComponent(req.url.split('?')[0]);
    const type = mime[extname(p)] ?? 'application/octet-stream';
    if (p === base) return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>ocr</title>');
    if (files.has(p)) return res.writeHead(200, { 'content-type': type }).end(files.get(p));
    const file = p.includes('..') ? null : /^\/alt\/(ocr|ort)\//.test(p) ? join('public', p.slice(base.length)) : p.startsWith(`${base}photos/`) ? join(dir, p.slice(base.length)) : null;
    if (!file || !existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': type }).end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await pw[opt.browser].launch();
  const page = await browser.newPage();
  page.on('request', (r) => !r.url().startsWith(origin) && !/^(blob|data):/.test(r.url()) && outside.push(r.url()));
  await page.goto(origin + base);
  const reads = {};
  for (const { id } of set) {
    reads[id] = await page
      .evaluate(
        async ([mod, photo]) => {
          const { recognizeLabel } = await import(mod);
          const blob = await (await fetch(photo)).blob();
          const t = performance.now();
          const text = await recognizeLabel(blob);
          return { text, ms: Math.round(performance.now() - t) };
        },
        [entry, `${base}photos/${id}.jpg`],
      )
      .catch((e) => ({ text: '', error: String(e).slice(0, 200) }));
    if (reads[id].error) console.log(id, reads[id].error);
  }
  await browser.close();
  server.close();
  console.log(`Kaynak dışına giden istek: ${outside.length}`);
  return reads;
}

const reads = opt.score ? JSON.parse(readFileSync(opt.score, 'utf8')) : await readAll();
if (!opt.score) writeFileSync(opt.out ?? join(dir, `okuma-${opt.split}-${opt.browser}.json`), JSON.stringify(reads));

const MAIN = ['kcal', 'protein', 'carb', 'fat'];
const ALL = [...MAIN, 'fiber', 'sugar', 'satFat', 'salt'];
const near = (got, want) => Math.abs(got - want) <= Math.max(0.5, Math.abs(want) * 0.05);
// Ölçüt ±%5 / ±0,5 g; 'birebir' ise etikette yazan hanenin aynısı (7 ↔ 7,4 farkını ilk ölçüt görmez)
const exact = (got, want, us) => Math.abs(got - want) <= (us ? 0.06 : 0.051);
const stat = Object.fromEntries(ALL.map((k) => [k, { dogru: 0, birebir: 0, yanlis: 0, bayraksiz: 0, farkliBayraksiz: 0, okunamadi: 0, toplam: 0 }]));
const group = {};
let full = 0, n = 0, verified = 0, verifiedWrong = 0, wrongFields = 0, silentFields = 0, silentProducts = 0;
const times = [];
for (const p of set) {
  const read = reads[p.id];
  if (!read) continue;
  const r = parseLabel(read.text);
  if (!p.truth) {
    console.log(`${p.id} (tablo yok/okunmaz) → ${JSON.stringify(r.per100)} ${r.verified ? 'DOĞRULANMIŞ!' : r.suspect ? 'şüpheli' : 'boş'}`);
    continue;
  }
  n++;
  if (read.ms) times.push(read.ms);
  let good = 0, silent = 0;
  const bad = [];
  for (const k of ALL) {
    if (p.truth[k] === undefined) continue;
    const s = stat[k];
    const got = r.per100[k];
    s.toplam++;
    if (got !== undefined && exact(got, p.truth[k], p.group === 'us')) s.birebir++;
    else if (got !== undefined && !r.suspect && !r.doubtful.includes(k)) s.farkliBayraksiz++;
    if (got === undefined) s.okunamadi++;
    else if (near(got, p.truth[k])) { s.dogru++; if (MAIN.includes(k)) good++; }
    else {
      s.yanlis++;
      const flagged = r.suspect || r.doubtful.includes(k);
      if (!flagged) s.bayraksiz++;
      if (MAIN.includes(k)) { wrongFields++; if (!flagged) { silentFields++; silent++; } }
      bad.push(`${k} ${got}≠${p.truth[k]}${flagged ? '' : ' BAYRAKSIZ'}`);
    }
  }
  if (good === 4) full++;
  if (silent) silentProducts++;
  if (r.verified) { verified++; if (good < 4) verifiedWrong++; }
  const g = (group[p.group] ??= [0, 0]);
  g[1]++;
  if (good === 4) g[0]++;
  console.log(`${p.id} ${good}/4 ${r.basis} ${r.verified ? '✓' : ''} eksik[${r.missing}] ${bad.join(', ')} ${read.ms ?? '-'} ms`);
}
times.sort((a, b) => a - b);
console.log(`\nÜrün ${n}: dört ana alanı doğru ${full}; doğrulanmış ${verified} (içinde yanlış olan ${verifiedWrong})`);
console.log(`Gruplar (tam/toplam): ${JSON.stringify(group)}`);
console.log(`Ana alanlarda yanlış ${wrongFields}, bayraksız yanlış ${silentFields} (${silentProducts} ürün)`);
console.log(`Süre: ortanca ${times[times.length >> 1]} ms, en uzun ${times.at(-1)} ms`);
console.table(stat);
