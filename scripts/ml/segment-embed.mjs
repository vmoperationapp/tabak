// Dokunulan yiyecek için kırpma yöntemlerinin gömmelerini üretir: bütün fotoğraf, dokunuş çevresinde kare, SlimSAM maskesi.
// Puanlama ayrı adımdadır (segment-score.py); böylece bugünkü etiketler ve kendi başlığımız aynı gömmelerle karşılaştırılır.
// Kullanım: node scripts/ml/segment-embed.mjs <çalışma_klasörü> [--part i/n] [--auto]
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Embedder, cropRGBA, loadRGBA } from './head-lib.mjs';
import { Sam, greyOutside, maskBox, squareAround } from './segment-lib.mjs';

const W = process.argv[2];
const [part, parts] = (process.argv.includes('--part') ? process.argv[process.argv.indexOf('--part') + 1] : '0/1').split('/').map(Number);
const auto = process.argv.includes('--auto');
const SIZES = [0.25, 0.35, 0.5, 0.7];
const set = JSON.parse(await readFile('scripts/ml/plate-set.json', 'utf8')).gorseller;
const e = await Embedder.open();
const sam = await Sam.open(join(W, 'slimsam'));
const b64 = (v) => Buffer.from(v.buffer).toString('base64');
const out = [];
const files = Object.keys(set).filter((_, i) => i % parts === part);
for (const f of files) {
  const img = await loadRGBA(join(W, 'photos/plates', f));
  const row = { f, foods: [], auto: [] };
  const time = { siglip: [], enc: 0, dec: [] };
  const emb = async (im) => {
    const t = performance.now();
    const v = await e.embed(im);
    time.siglip.push(performance.now() - t);
    return b64(v);
  };
  row.whole = await emb(img);
  time.enc = await sam.setImage(img);
  for (const food of set[f].yiyecekler) {
    const pt = [food.x * img.width, food.y * img.height];
    const r = { id: food.id, x: food.x, y: food.y };
    for (const s of SIZES) r[`kare${s}`] = await emb(cropRGBA(img, squareAround(img, pt, s)));
    const t = performance.now();
    const ms = (await sam.masks([pt]))[0].filter((m) => m.box);
    time.dec.push(performance.now() - t);
    // En yüksek IoU tahminli maske (modelin kendi seçimi)
    const best = ms.sort((a, b) => b.score - a.score)[0];
    if (best) {
      r.mask = { score: best.score, area: best.area, box: best.box.map((v) => Math.round(v)) };
      r.samKutu = await emb(cropRGBA(img, maskBox(img, best)));
      r.samGri = await emb(cropRGBA(greyOutside(img, best), maskBox(img, best)));
    }
    row.foods.push(r);
  }
  if (auto) {
    // Otomatik: 6×6 nokta → güvenli ve kararlı maskeler → örtüşenleri birleştir (kutu IoU) → her birini sınıfla
    const pts = Array.from({ length: 36 }, (_, i) => [((i % 6) + 0.5) / 6 * img.width, (Math.floor(i / 6) + 0.5) / 6 * img.height]);
    const all = (await sam.masks(pts)).flat().filter((m) => m.box && m.score > 0.85 && m.stability > 0.85 && m.area > 0.01 && m.area < 0.4).sort((a, b) => b.score - a.score);
    const keep = [];
    for (const m of all) {
      const dup = keep.some((k) => {
        let inter = 0, a = 0, b = 0;
        for (let i = 0; i < m.bits.length; i++) { inter += m.bits[i] & k.bits[i]; a += m.bits[i]; b += k.bits[i]; }
        return inter / Math.min(a, b) > 0.7;
      });
      if (!dup) keep.push(m);
    }
    for (const m of keep) row.auto.push({ box: m.box.map(Math.round), v: await emb(cropRGBA(img, maskBox(img, m))) });
  }
  row.time = time;
  out.push(row);
  console.log(f, row.foods.length, 'otomatik bölge', row.auto.length);
  await writeFile(join(W, `segment-${part}.json`), JSON.stringify(out));
}
