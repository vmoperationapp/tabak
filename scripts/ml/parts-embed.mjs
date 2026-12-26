// Otomatik tabak analizi ölçümü, 1. adım: fotoğrafların pencere gömmelerini uygulamanın yolundan üretir (aynı model, WASM).
// Kullanım: node scripts/ml/parts-embed.mjs <klasör> <çıktı_klasörü> [--jobs 6] [--list dosyalar.json]
// Çıktı: fotoğraf başına <ad>.bin (Float32: ilk satır bütün fotoğraf, sonra pencereler) ve boyutlar.json. Kalanı yeniden kullanır.
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRGBA, openSession, visionModelFile } from './head-lib.mjs';
import { resizeBicubicRGB, toSiglipCHW } from '../../src/lib/resize.ts';
import { VISION_MODEL } from '../../src/lib/visionConfig.ts';
import { partWindows } from '../../src/lib/visionParts.ts';

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const [dir, out] = process.argv.slice(2);

if (process.send) {
  const model = await openSession(visionModelFile());
  const pool = await openSession(new URL(`../../public/models/${VISION_MODEL.pool}`, import.meta.url));
  process.on('message', async (f) => {
    try {
      const im = await loadRGBA(join(dir, f));
      const chw = toSiglipCHW(resizeBicubicRGB(im.data, im.width, im.height, 224, 224), 224);
      const o = await model.session.run({ pixel_values: new model.ort.Tensor('float32', chw, [1, 3, 224, 224]) });
      const w = partWindows(im.width, im.height);
      const e = await pool.session.run({ tokens: new pool.ort.Tensor('float32', o.last_hidden_state.data, [196, 768]), mask: new pool.ort.Tensor('float32', w.mask, [w.count, 196]) });
      const all = new Float32Array((w.count + 1) * 768);
      all.set(o.pooler_output.data);
      all.set(e.emb.data, 768);
      writeFileSync(join(out, `${f}.bin`), Buffer.from(all.buffer));
      process.send({ f, wh: [im.width, im.height] });
    } catch (err) {
      process.send({ f, error: String(err?.message ?? err) });
    }
  });
  process.send({ ready: true });
} else {
  mkdirSync(out, { recursive: true });
  const sizes = existsSync(join(out, 'boyutlar.json')) ? JSON.parse(readFileSync(join(out, 'boyutlar.json'), 'utf8')) : {};
  const list = arg('--list') ? JSON.parse(readFileSync(arg('--list'), 'utf8')) : readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
  const todo = list.filter((f) => !sizes[f]);
  const save = () => writeFileSync(join(out, 'boyutlar.json'), JSON.stringify(sizes));
  await Promise.all(Array.from({ length: Math.min(Number(arg('--jobs', 6)), todo.length) }, () => new Promise((done) => {
    const c = fork(process.argv[1], process.argv.slice(2), { execArgv: ['--no-warnings'] });
    c.on('message', (m) => {
      if (m.error) console.log('HATA', m.f, m.error);
      else if (m.f) sizes[m.f] = m.wh;
      if (m.f && Object.keys(sizes).length % 20 === 0) save();
      const f = todo.shift();
      if (f) c.send(f);
      else c.kill(), done();
    });
  })));
  save();
  console.log(Object.keys(sizes).length, 'fotoğraf hazır');
}
