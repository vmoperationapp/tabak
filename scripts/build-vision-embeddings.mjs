// Katalog etiketlerinin SigLIP metin gömmelerini üretir → scripts/ml/text-labels.json
// Cihazda yalnız görüntü kodlayıcı çalışır; metin tarafı burada bir kez hesaplanır.
// Kullanım: node scripts/build-vision-embeddings.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { AutoTokenizer, SiglipTextModel } from '@huggingface/transformers';
import { LABEL_IDS, US_LABEL_IDS, WORLD_LABEL_IDS, promptsFor } from './vision-labels.mjs';
import { VISION_MODEL } from '../src/lib/visionConfig.ts';

const tokenizer = await AutoTokenizer.from_pretrained(VISION_MODEL.id, { revision: VISION_MODEL.revision });
const textModel = await SiglipTextModel.from_pretrained(VISION_MODEL.id, { revision: VISION_MODEL.revision, dtype: VISION_MODEL.dtype });

const norm = (v) => {
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
};

const labels = [];
let dim = 0;
for (const id of [...LABEL_IDS, ...US_LABEL_IDS, ...WORLD_LABEL_IDS]) {
  const prompts = promptsFor(id);
  const out = await textModel(tokenizer(prompts, { padding: 'max_length', truncation: true }));
  const t = out.pooler_output;
  dim = t.dims[1];
  const avg = new Array(dim).fill(0);
  for (let i = 0; i < prompts.length; i++) {
    const row = norm(Array.from(t.data.slice(i * dim, (i + 1) * dim)));
    for (let j = 0; j < dim; j++) avg[j] += row[j];
  }
  const v = Float32Array.from(norm(avg));
  labels.push({ id, emb: Buffer.from(v.buffer).toString('base64') });
}

await mkdir('public/models', { recursive: true });
await writeFile(
  'scripts/ml/text-labels.json',
  JSON.stringify({
    model: VISION_MODEL.id,
    revision: VISION_MODEL.revision,
    dtype: VISION_MODEL.dtype,
    dim,
    prompts: 'scripts/vision-labels.mjs',
    labels,
  }),
);
console.log(`${labels.length} etiket, ${dim} boyut yazıldı`);
