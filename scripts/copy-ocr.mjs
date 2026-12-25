// Etiket okuma (Tesseract) dosyalarını public/ocr/<sürüm> altına kopyalar: worker, WASM çekirdek ve Türkçe
// dil verisi CDN yerine uygulamayla aynı adresten sunulur. public/ocr .gitignore'da olmalı; dev ve build
// öncesi çalışır. Kullanıcı yalnız ilk taramada iner: worker + tek bir çekirdek + dil verisi.
import { copyFile, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

const LIB = 'node_modules/tesseract.js';
const CORE = 'node_modules/tesseract.js-core';
// İngilizce veri bilerek yok: Türkçe model İngilizce etiketi de okuyor, İngilizce model eklenince
// ondalık virgüller kayboluyor (docs/etiket-okuma.md).
const LANG = 'node_modules/@tesseract.js-data/tur/4.0.0_best_int/tur.traineddata.gz';

const { version } = JSON.parse(
  await readFile(join(LIB, 'package.json'), 'utf8').catch(() => {
    throw new Error('tesseract.js bulunamadı; npm install çalıştırın.');
  }),
);
const out = `public/ocr/${version}`;
await rm('public/ocr', { recursive: true, force: true }).catch(() => {});
await mkdir(out, { recursive: true });
const files = [
  join(LIB, 'dist/worker.min.js'),
  // SIMD'li çekirdek; eski iPhone'lar (iOS 16.4 öncesi) için SIMD'siz yedeği. Cihaz yalnız birini indirir.
  join(CORE, 'tesseract-core-simd-lstm.js'),
  join(CORE, 'tesseract-core-simd-lstm.wasm'),
  join(CORE, 'tesseract-core-lstm.js'),
  join(CORE, 'tesseract-core-lstm.wasm'),
  // Apache-2.0: dağıtılan dosyaların lisansı
  join(CORE, 'LICENSE'),
  LANG,
];
let bytes = 0;
for (const from of files) {
  await copyFile(from, join(out, from.split(/[\\/]/).pop()));
  bytes += (await stat(from)).size;
}
console.log(`Tesseract ${version} → ${out} (${(bytes / 1e6).toFixed(1)} MB)`);
