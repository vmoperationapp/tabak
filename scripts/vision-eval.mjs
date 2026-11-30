// Sıfır atış görsel model değerlendirmesi (Node).
// Kullanım: node scripts/vision-eval.mjs <model-id> <görüntü-dtype> [metin-dtype] [foto-klasörü]
// Fotoğraf klasörü depoya girmez (eval/photos). Etiketler: dosya adındaki "<katalog-id>_<n>.jpg".
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  AutoProcessor,
  AutoTokenizer,
  CLIPTextModelWithProjection,
  CLIPVisionModelWithProjection,
  RawImage,
  SiglipTextModel,
  SiglipVisionModel,
} from '@huggingface/transformers';
import { promptsFor, LABEL_IDS } from './vision-labels.mjs';

const [modelId = 'Xenova/clip-vit-base-patch32', dtype = 'q8', textDtype = dtype, dir = 'eval/photos'] = process.argv.slice(2);
const EXCLUDE = new Set(JSON.parse(await readFile('scripts/eval-exclude.json', 'utf8')).dosyalar);
const siglip = modelId.includes('siglip');

const norm = (v) => {
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
};

const t0 = performance.now();
const tokenizer = await AutoTokenizer.from_pretrained(modelId);
const TextModel = siglip ? SiglipTextModel : CLIPTextModelWithProjection;
const VisionModel = siglip ? SiglipVisionModel : CLIPVisionModelWithProjection;
const textModel = await TextModel.from_pretrained(modelId, { dtype: textDtype });

// Her etiket için istemleri göm, ortalamasını al
const labelEmb = [];
for (const id of LABEL_IDS) {
  const prompts = promptsFor(id);
  const inputs = tokenizer(prompts, siglip ? { padding: 'max_length', truncation: true } : { padding: true, truncation: true });
  const out = await textModel(inputs);
  const t = siglip ? out.pooler_output : out.text_embeds;
  const dim = t.dims[1];
  const data = t.data;
  const avg = new Array(dim).fill(0);
  for (let i = 0; i < prompts.length; i++) {
    const row = norm(Array.from(data.slice(i * dim, (i + 1) * dim)));
    for (let j = 0; j < dim; j++) avg[j] += row[j];
  }
  labelEmb.push(norm(avg));
}
const tText = performance.now() - t0;

const processor = await AutoProcessor.from_pretrained(modelId);
const t1 = performance.now();
const visionModel = await VisionModel.from_pretrained(modelId, { dtype });
const tVisionLoad = performance.now() - t1;

const files = (await readdir(dir)).filter((f) => f.endsWith('.jpg') && !EXCLUDE.has(f)).sort();
let top1 = 0;
let top3 = 0;
let inferMs = 0;
const rows = [];
for (const f of files) {
  const truth = f.replace(/_\d+\.jpg$/, '');
  const image = await RawImage.read(join(dir, f));
  const s = performance.now();
  const inputs = await processor(image);
  const out = await visionModel(inputs);
  inferMs += performance.now() - s;
  const e = norm(Array.from((siglip ? out.pooler_output : out.image_embeds).data));
  const scores = labelEmb.map((l, i) => ({ id: LABEL_IDS[i], s: l.reduce((acc, x, j) => acc + x * e[j], 0) }));
  scores.sort((a, b) => b.s - a.s);
  const rank = scores.findIndex((x) => x.id === truth);
  if (rank === 0) top1++;
  if (rank >= 0 && rank < 3) top3++;
  rows.push(`${f.padEnd(24)} doğru=${truth.padEnd(18)} sıra=${rank + 1}  ilk3=${scores.slice(0, 3).map((x) => `${x.id}(${x.s.toFixed(3)})`).join(', ')}`);
}
console.log(rows.join('\n'));
console.log(
  JSON.stringify(
    {
      model: modelId,
      dtype,
      textDtype,
      labels: LABEL_IDS.length,
      images: files.length,
      top1: `${top1}/${files.length}`,
      top3: `${top3}/${files.length}`,
      textEmbedMs: Math.round(tText),
      visionLoadMs: Math.round(tVisionLoad),
      avgInferMs: Math.round(inferMs / files.length),
    },
    null,
    1,
  ),
);
