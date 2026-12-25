// Süre ölçümü: tek iş parçacıklı ONNX Runtime WASM ile görüntü kodlayıcı, SlimSAM kodlayıcı ve dokunuş çözücü (ms, ortanca).
// Kullanım: node scripts/ml/segment-time.mjs <çalışma_klasörü>
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { Embedder, cropRGBA, loadRGBA } from './head-lib.mjs';
import { Sam, squareAround } from './segment-lib.mjs';

const W = process.argv[2];
const med = (a) => Math.round([...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]);
const e = await Embedder.open();
const sam = await Sam.open(join(W, 'slimsam'));
const t = { siglip: [], samKodlayici: [], samDokunus: [] };
for (const f of (await readdir(join(W, 'photos/plates'))).slice(0, 5)) {
  const img = await loadRGBA(join(W, 'photos/plates', f));
  const pt = [img.width / 2, img.height / 2];
  let t0 = performance.now();
  await e.embed(cropRGBA(img, squareAround(img, pt, 0.35)));
  t.siglip.push(performance.now() - t0);
  t.samKodlayici.push(await sam.setImage(img));
  t0 = performance.now();
  await sam.masks([pt]);
  t.samDokunus.push(performance.now() - t0);
}
console.log(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, med(v)])), 'ms, 5 görsel; bellek', Math.round(process.memoryUsage().rss / 1e6), 'MB');
