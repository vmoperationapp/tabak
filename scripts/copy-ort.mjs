// ONNX Runtime Web WASM dosyalarını public/ort altına kopyalar (CDN yerine aynı adresten
// sunulsun diye). public/ort .gitignore'da; dev ve build öncesi otomatik çalışır.
import { access, copyFile, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

// transformers.js'in kullandığı kopyayı tercih et (iç içe kurulmuşsa)
const candidates = ['node_modules/@huggingface/transformers/node_modules/onnxruntime-web', 'node_modules/onnxruntime-web'];
let root;
for (const c of candidates) {
  try {
    await access(join(c, 'package.json'));
    root = c;
    break;
  } catch {
    /* sonraki */
  }
}
if (!root) throw new Error('onnxruntime-web bulunamadı; npm install çalıştırın.');
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const out = `public/ort/${version}`;
await rm('public/ort', { recursive: true, force: true }).catch(() => {});
await mkdir(out, { recursive: true });
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  const from = join(root, 'dist', f);
  const to = join(out, f);
  const [a, b] = await Promise.all([stat(from), stat(to).catch(() => null)]);
  if (!b || b.size !== a.size) await copyFile(from, to);
}
console.log(`ONNX Runtime Web ${version} → ${out}`);
