// Bir klasördeki görsellerin gömmelerini uygulamanın yolundan üretir ve tek dosyaya yazar.
// Kullanım: node scripts/ml/head-embed.mjs <görsel_klasörü> <çıktı.bin> [--jobs 6] [--runtime wasm|node] [--prep aa|bilinear|bicubic|half]
// Çıktı: <çıktı.bin> (Float32, satır başına 768) ve <çıktı.bin>.json (dosya adları, satır sırasıyla).
// Yarıda kalırsa önceki satırları yeniden kullanır.
import { fork } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DIM, Embedder, loadRGBA } from './head-lib.mjs';

const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const [dir, out] = process.argv.slice(2);
const jobs = Number(arg('--jobs', 6));
const runtime = arg('--runtime', 'wasm');
const prep = arg('--prep', 'aa');

if (process.send) {
  // Alt süreç: ana süreçten dosya adı alır, gömmeyi geri yollar
  const e = await Embedder.open({ runtime });
  process.on('message', async (f) => {
    try {
      const v = await e.embed(await loadRGBA(join(dir, f)), prep);
      process.send({ f, v: Buffer.from(v.buffer).toString('base64') });
    } catch (err) {
      process.send({ f, error: String(err?.message ?? err) });
    }
  });
  process.send({ ready: true });
} else {
  const files = (await readdir(dir)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
  const have = new Map();
  if (existsSync(`${out}.json`)) {
    const names = JSON.parse(await readFile(`${out}.json`, 'utf8'));
    const buf = await readFile(out);
    names.forEach((n, i) => have.set(n, Buffer.from(buf.subarray(i * DIM * 4, (i + 1) * DIM * 4))));
  }
  const todo = files.filter((f) => !have.has(f));
  const t0 = Date.now();
  let done = 0;
  await Promise.all(
    Array.from({ length: Math.min(jobs, Math.max(1, todo.length)) }, () =>
      new Promise((resolve) => {
        const c = fork(process.argv[1], process.argv.slice(2), { execArgv: ['--no-warnings'] });
        const next = () => {
          const f = todo.shift();
          if (f) c.send(f);
          else {
            c.kill();
            resolve();
          }
        };
        c.on('message', (m) => {
          if (m.f) {
            if (m.error) console.log('HATA', m.f, m.error);
            else have.set(m.f, Buffer.from(m.v, 'base64'));
            if (++done % 200 === 0) console.log(done, `${((Date.now() - t0) / done).toFixed(0)} ms/görsel`);
          }
          next();
        });
      }),
    ),
  );
  const names = files.filter((f) => have.has(f));
  await writeFile(out, Buffer.concat(names.map((n) => have.get(n))));
  await writeFile(`${out}.json`, JSON.stringify(names));
  console.log(`${names.length} gömme → ${out}  (${((Date.now() - t0) / 1000).toFixed(0)} sn)`);
}
