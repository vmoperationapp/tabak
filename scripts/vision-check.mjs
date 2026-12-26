// Kayıtlı etiket gömmeleriyle (uygulamanın kullandığı dosya) görüntü puanlaması.
// Kullanım: node scripts/vision-check.mjs [foto-klasörü]
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { AutoProcessor, RawImage, SiglipVisionModel } from '@huggingface/transformers';

const dir = process.argv[2] ?? 'eval/photos';
const ex = JSON.parse(await readFile('scripts/eval-exclude.json', 'utf8'));
const OUT_OF_SCOPE = new Set(ex.kapsam_disi);
const AMBIGUOUS = new Set(ex.dosyalar.filter((f) => !OUT_OF_SCOPE.has(f)));

// 1.4.0'ın etiketleri ve modeli (4 bit SigLIP); güncel modelin ölçümü: scripts/ml/parts-score.mjs
const lab = JSON.parse(execFileSync('git', ['show', '415bda4:public/models/tabak-labels.json'], { maxBuffer: 1e8 }).toString());
const labels = lab.labels.map((l) => ({ id: l.id, v: new Float32Array(Buffer.from(l.emb, 'base64').buffer.slice(0)) }));
const processor = await AutoProcessor.from_pretrained(lab.model, { revision: lab.revision });
const model = await SiglipVisionModel.from_pretrained(lab.model, { revision: lab.revision, dtype: lab.dtype });

const files = (await readdir(dir)).filter((f) => f.endsWith('.jpg')).sort();
const res = { inScope: [], outOfScope: [] };
let top1 = 0;
let top3 = 0;
let n = 0;
let below = 0;
for (const f of files) {
  if (AMBIGUOUS.has(f)) continue;
  const out = await model(await processor(await RawImage.read(join(dir, f))));
  const e = out.pooler_output.data;
  const norm = Math.hypot(...e);
  const scores = labels.map((l) => ({ id: l.id, s: l.v.reduce((a, x, j) => a + x * e[j], 0) / norm })).sort((a, b) => b.s - a.s);
  const truth = f.replace(/_\d+\.jpg$/, '');
  const best = scores[0].s;
  if (OUT_OF_SCOPE.has(f)) {
    res.outOfScope.push(`${f}: en iyi ${scores[0].id} ${best.toFixed(3)}`);
  } else {
    n++;
    const rank = scores.findIndex((x) => x.id === truth);
    if (rank === 0) top1++;
    if (rank >= 0 && rank < 3) top3++;
    if (best < 0.04) below++;
    res.inScope.push(`${f}: sıra ${rank + 1}, en iyi ${scores[0].id} ${best.toFixed(3)}`);
  }
}
console.log(res.inScope.join('\n'));
console.log('--- kapsam dışı');
console.log(res.outOfScope.join('\n'));
console.log(JSON.stringify({ images: n, dishes: new Set(files.filter((f) => !AMBIGUOUS.has(f) && !OUT_OF_SCOPE.has(f)).map((f) => f.replace(/_\d+\.jpg$/, ''))).size, top1: `${top1}/${n}`, top3: `${top3}/${n}`, belowThreshold: below }));
