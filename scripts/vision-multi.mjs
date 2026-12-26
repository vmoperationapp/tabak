// Tabakta birden çok yemek: bütün fotoğraf ile parçalara bölünmüş fotoğrafın karşılaştırması.
// Etiketler elle verildi (eval/photos içindeki çok yemekli görseller). Kullanım: node scripts/vision-multi.mjs
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { AutoProcessor, RawImage, SiglipVisionModel } from '@huggingface/transformers';

const TRUTH = {
  'kuru-fasulye_0.jpg': ['kuru-fasulye', 'pirinc-pilavi'],
  'karniyarik_0.jpg': ['karniyarik', 'coban-salatasi', 'pirinc-pilavi', 'cacik'],
  'imam-bayildi_0.jpg': ['imam-bayildi', 'pirinc-pilavi', 'yogurt'],
  'pirinc-pilavi_2.jpg': ['pirinc-pilavi', 'tavuk-sote'],
  'adana_1.jpg': ['adana', 'domates', 'bulgur-pilavi'],
  'iskender_2.jpg': ['iskender', 'domates', 'yogurt'],
  // Tek yemekli denetim görselleri: parçalara bölmek yanlış yemek ekliyor mu?
  'simit_2.jpg': ['simit'],
  'baklava_1.jpg': ['baklava'],
  'mercimek-corbasi_0.jpg': ['mercimek-corbasi'],
  'manti_1.jpg': ['manti'],
  'kisir_1.jpg': ['kisir'],
  'hamsi_2.jpg': ['hamsi'],
};
const CROPS = [[0, 0, 0.6], [0.4, 0, 0.6], [0, 0.4, 0.6], [0.4, 0.4, 0.6], [0.2, 0.2, 0.6]];

// 1.4.0'ın etiketleri ve modeli (4 bit SigLIP); güncel modelin ölçümü: scripts/ml/parts-score.mjs
const lab = JSON.parse(execFileSync('git', ['show', '415bda4:public/models/tabak-labels.json'], { maxBuffer: 1e8 }).toString());
const labels = lab.labels.map((l) => ({ id: l.id, v: new Float32Array(Buffer.from(l.emb, 'base64').buffer.slice(0)) }));
const processor = await AutoProcessor.from_pretrained(lab.model, { revision: lab.revision });
const model = await SiglipVisionModel.from_pretrained(lab.model, { revision: lab.revision, dtype: lab.dtype });

const views = [];
let ms = 0;
for (const f of Object.keys(TRUTH)) {
  const img = await RawImage.read(`eval/photos/${f}`);
  const { width: w, height: h } = img;
  const parts = [img, ...(await Promise.all(CROPS.map(([x, y, s]) => img.crop([Math.round(x * w), Math.round(y * h), Math.round((x + s) * w) - 1, Math.round((y + s) * h) - 1]))))];
  const t0 = performance.now();
  const e = (await model(await processor(parts))).pooler_output;
  ms += performance.now() - t0;
  const dim = e.dims[1];
  views.push({
    f,
    scores: parts.map((_, i) => {
      const v = e.data.slice(i * dim, (i + 1) * dim);
      const n = Math.hypot(...v);
      return labels.map((l) => ({ id: l.id, s: l.v.reduce((a, x, j) => a + x * v[j], 0) / n })).sort((a, b) => b.s - a.s);
    }),
  });
}

function report(name, pick) {
  let hit = 0, total = 0, wrong = 0, multiHit = 0, multiTotal = 0, singleWrong = 0;
  for (const { f, scores } of views) {
    const got = [...new Set(pick(scores))];
    const truth = TRUTH[f];
    const ok = got.filter((g) => truth.includes(g)).length;
    hit += ok; total += truth.length; wrong += got.length - ok;
    if (truth.length > 1) { multiHit += ok; multiTotal += truth.length; } else singleWrong += got.length - ok;
  }
  console.log(`${name.padEnd(44)} bulunan ${hit}/${total}  yanlış ${wrong}  | çok yemekli ${multiHit}/${multiTotal}, tek yemeklide yanlış ${singleWrong}`);
}
report('bütün fotoğraf, ilk 1', (s) => [s[0][0].id]);
report('bütün fotoğraf, ilk 3 (bugünkü öneri)', (s) => s[0].slice(0, 3).map((x) => x.id));
for (const th of [0.06, 0.08, 0.1]) report(`parçaların birincisi, eşik ${th}`, (s) => s.map((x) => x[0]).filter((x) => x.s >= th).map((x) => x.id));
report('en az 2 parçada birinci, eşik 0.06', (s) => {
  const c = {};
  for (const v of s) if (v[0].s >= 0.06) c[v[0].id] = (c[v[0].id] ?? 0) + 1;
  return Object.keys(c).filter((k) => c[k] >= 2);
});
console.log('\nçok yemekli görseller, parçaların birincileri:');
for (const { f, scores } of views.filter((v) => TRUTH[v.f].length > 1)) console.log(`${f}  doğru: ${TRUTH[f].join(', ')}\n    bütün: ${scores[0].slice(0, 3).map((x) => x.id).join(', ')}\n    parça: ${scores.slice(1).map((x) => `${x[0].id}(${x[0].s.toFixed(2)})`).join(', ')}`);
console.log(`\n6 görünüm için ortalama ${Math.round(ms / views.length)} ms (masaüstü, çok çekirdek)`);
