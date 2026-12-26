// Aday listesi karşılaştırması: (a) yalnız katalog etiketleri, (b) katalog + ABD yemekleri.
// Aynı görüntü gömmeleri iki listeyle puanlanır; Türk ve ABD yemekleri ayrı sayılır.
// Kullanım: node scripts/vision-compare.mjs [foto-klasörü] [--ayrinti]
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AutoProcessor, AutoTokenizer, RawImage, SiglipTextModel, SiglipVisionModel } from '@huggingface/transformers';
import { LABEL_IDS, US_LABEL_IDS, promptsFor } from './vision-labels.mjs';
import { MIN_SCORE } from '../src/lib/visionConfig.ts';

// 1.4.0'a kadar kullanılan model; bu karşılaştırma onunla yapıldı (docs/gorsel-model.md)
const VISION_MODEL = { id: 'Xenova/siglip-base-patch16-224', revision: '4649052661e53c7000355844105f8a1792088239', dtype: 'q4' };

const args = process.argv.slice(2);
const detail = args.includes('--ayrinti');
const dir = args.find((a) => !a.startsWith('--')) ?? 'eval/photos';
const ex = JSON.parse(await readFile('scripts/eval-exclude.json', 'utf8'));
const OUT_OF_SCOPE = new Set(ex.kapsam_disi);
const SKIP = new Set(ex.dosyalar.filter((f) => !OUT_OF_SCOPE.has(f)));
const opts = { revision: VISION_MODEL.revision, dtype: VISION_MODEL.dtype };

const norm = (v) => {
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
};
const tokenizer = await AutoTokenizer.from_pretrained(VISION_MODEL.id, opts);
const textModel = await SiglipTextModel.from_pretrained(VISION_MODEL.id, opts);
const labels = [];
for (const id of [...LABEL_IDS, ...US_LABEL_IDS]) {
  const { pooler_output: t } = await textModel(tokenizer(promptsFor(id), { padding: 'max_length', truncation: true }));
  const [rows, dim] = t.dims;
  const sum = new Array(dim).fill(0);
  for (let i = 0; i < rows; i++) norm(Array.from(t.data.slice(i * dim, (i + 1) * dim))).forEach((x, j) => (sum[j] += x));
  labels.push({ id, us: id.startsWith('us-'), v: norm(sum) });
}

const processor = await AutoProcessor.from_pretrained(VISION_MODEL.id, opts);
const model = await SiglipVisionModel.from_pretrained(VISION_MODEL.id, opts);
const files = (await readdir(dir)).filter((f) => f.endsWith('.jpg') && !SKIP.has(f)).sort();
const rows = [];
for (const f of files) {
  const e = norm(Array.from((await model(await processor(await RawImage.read(join(dir, f))))).pooler_output.data));
  const all = labels.map((l) => ({ id: l.id, us: l.us, s: l.v.reduce((a, x, j) => a + x * e[j], 0) })).sort((a, b) => b.s - a.s);
  rows.push({ f, truth: f.replace(/_\d+\.jpg$/, ''), a: all.filter((x) => !x.us), b: all });
}

const show = (l) => l.slice(0, 3).map((x) => `${x.id}(${x.s.toFixed(3)})`).join(', ');
const pct = (k, n) => `${k}/${n} (%${n ? Math.round((100 * k) / n) : 0})`;
const inScope = rows.filter((r) => !OUT_OF_SCOPE.has(r.f));
const groups = { 'Türk yemekleri': inScope.filter((r) => !r.truth.startsWith('us-')), 'ABD yemekleri': inScope.filter((r) => r.truth.startsWith('us-')) };
const rank = (r, k) => r[k].findIndex((x) => x.id === r.truth);
/** Uygulamanın gösterdiği: ilk 3 içinde ve eşiğin üstünde */
const shown = (r, k) => rank(r, k) >= 0 && rank(r, k) < 3 && r[k][rank(r, k)].s >= MIN_SCORE;

for (const [name, g] of Object.entries(groups)) {
  console.log(`\n${name}: ${g.length} görsel, ${new Set(g.map((r) => r.truth)).size} yemek`);
  for (const [k, title] of [['a', `(a) katalog, ${LABEL_IDS.length} aday`], ['b', `(b) genişletilmiş, ${labels.length} aday`]]) {
    console.log(
      `  ${title.padEnd(34)} ilk sıra ${pct(g.filter((r) => rank(r, k) === 0).length, g.length)}  ilk üç ${pct(g.filter((r) => { const i = rank(r, k); return i >= 0 && i < 3; }).length, g.length)}` +
        `  ilk üç+eşik ${pct(g.filter((r) => shown(r, k)).length, g.length)}  tanınamadı ${g.filter((r) => r[k][0].s < MIN_SCORE).length}`,
    );
  }
}
const tr = groups['Türk yemekleri'];
for (const [title, n] of [['ilk sıra', 1], ['ilk üç', 3]]) {
  const hit = (r, k) => rank(r, k) >= 0 && rank(r, k) < n;
  console.log(`\nTürk yemekleri ${title}: (b)'de kaybolan ${tr.filter((r) => hit(r, 'a') && !hit(r, 'b')).map((r) => `${r.f} → ${show(r.b)}`).join('; ') || 'yok'}`);
}

console.log('\nYanlış ilk sıra çiftleri (doğru → tahmin):');
for (const k of ['a', 'b']) {
  const c = {};
  for (const r of k === 'a' ? tr : inScope) if (rank(r, k) !== 0) { const p = `${r.truth} → ${r[k][0].id}`; c[p] = (c[p] ?? 0) + 1; }
  console.log(`  (${k}) ${Object.entries(c).sort((x, y) => y[1] - x[1]).map(([p, n]) => (n > 1 ? `${p} ×${n}` : p)).join(', ')}`);
}

console.log(`\nKapsam dışı görseller (eşik ${MIN_SCORE}):`);
for (const r of rows.filter((x) => OUT_OF_SCOPE.has(x.f))) console.log(`  ${r.f}: (a) ${show(r.a)} | (b) ${show(r.b)}`);
console.log('\nEşik taraması (a), kapsam içi Türk yemeği / kapsam dışı görsel / ABD yemeği:');
for (const th of [0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08]) {
  const pass = (g) => g.filter((r) => r.a[0].s >= th).length;
  const oos = rows.filter((x) => OUT_OF_SCOPE.has(x.f));
  const ok = tr.filter((r) => { const i = rank(r, 'a'); return i >= 0 && i < 3 && r.a[i].s >= th; }).length;
  console.log(`  ${th.toFixed(2)}: öneri verilen Türk ${pass(tr)}/${tr.length} (doğrusu ilk üçte ${ok}), kapsam dışı ${pass(oos)}/${oos.length}, ABD ${pass(groups['ABD yemekleri'])}/${groups['ABD yemekleri'].length}`);
}
if (detail) for (const r of rows) console.log(`${r.f.padEnd(28)} a:${String(rank(r, 'a') + 1).padStart(3)} b:${String(rank(r, 'b') + 1).padStart(3)}  a: ${show(r.a)}  | b: ${show(r.b)}`);
