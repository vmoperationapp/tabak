// Uygulamayla birlikte dağıtılan açık kaynak parçaların lisans metinlerini tek dosyada toplar: public/lisanslar.txt
// Derlemeden önce kendiliğinden çalışır (package.json "prebuild"). Aynı metin bir kez yazılır.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Tarayıcıya giden paketler: package.json bağımlılıkları ve onların pakete giren alt parçaları */
const direct = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies);
const nested = ['@capacitor/core', '@capacitor/android', '@capacitor/ios', '@capacitor/filesystem', '@capacitor/share', '@capacitor/local-notifications', '@capgo/capacitor-health', 'onnxruntime-common', 'scheduler', 'workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies', 'workbox-expiration', 'workbox-cacheable-response', 'workbox-window'];
const MICROSOFT_MIT = readFileSync('node_modules/zod/LICENSE', 'utf8').replace(/Copyright \(c\).*/, 'Copyright (c) Microsoft Corporation');

const OTHER = [
  { name: 'SigLIP 2 base patch16-224 (Google), onnx-community ONNX dönüşümü', license: 'Apache-2.0', url: 'https://huggingface.co/google/siglip2-base-patch16-224', note: 'public/models/siglip2-1 bu modelin görüntü kodlayıcısının 8 bite indirilmiş kopyasıdır (scripts/ml/model-export.py); tabak-ayir-1.onnx (tabaktaki yiyecekleri ayıran küçük ağ) bizim eğittiğimiz ağırlıklardır ve bu modelin son katmanını da içerir (scripts/ml/ayir/disa_aktar.py). Eğitim verisi: Food Recognition 2022 (CC0 1.0), Central Asian Food Scenes Dataset (ISSAI, CC BY 4.0, https://huggingface.co/datasets/issai/Central_Asian_Food_Scenes_Dataset) ve scripts/ml/train-set.json içindeki Commons fotoğrafları; görseller dağıtılmaz.' },
  { name: 'PaddleOCR PP-OCRv5 ve PP-OCRv6 (PaddlePaddle Authors)', license: 'Apache-2.0', url: 'https://github.com/PaddlePaddle/PaddleOCR', note: 'Değiştirilmiş kopyalar; ayrıntı ocr/ppocr-1/NOTICE.txt içinde.' },
  { name: 'USDA FoodData Central: FNDDS 2024-10-31, SR Legacy 2018-04', license: 'CC0-1.0 (kamu malı)', url: 'https://fdc.nal.usda.gov/' },
  { name: 'Open Food Facts (yalnız sorulan ürün, istek anında)', license: 'ODbL-1.0', url: 'https://world.openfoodfacts.org/terms-of-use' },
];

const texts = new Map();
const rows = [];
for (const name of [...direct, ...nested]) {
  const dir = join('node_modules', name);
  const p = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^(licen[sc]e|notice|copying)/i.test(f)) : [];
  const text = files.map((f) => readFileSync(join(dir, f), 'utf8').replace(/\r/g, '').trim()).join('\n\n') || (p.license === 'MIT' && name.startsWith('onnxruntime') ? MICROSOFT_MIT.replace(/\r/g, '').trim() : '');
  if (!text) throw new Error(`Lisans metni yok: ${name}`);
  texts.set(text, [...(texts.get(text) ?? []), name]);
  rows.push(`${name} ${p.version}: ${p.license}`);
}
const line = '='.repeat(78);
writeFileSync('public/lisanslar.txt', [
  'Tabak: açık kaynak bileşenler ve lisansları / open source components and licences',
  '',
  ...rows,
  '',
  ...OTHER.flatMap((o) => [`${o.name}: ${o.license}`, `  ${o.url}`, ...(o.note ? [`  ${o.note}`] : [])]),
  '',
  "ONNX Runtime'ın içindeki üçüncü taraf bildirimleri: https://github.com/microsoft/onnxruntime/blob/main/ThirdPartyNotices.txt",
  '',
  ...[...texts].flatMap(([text, names]) => [line, names.join(', '), line, '', text, '']),
  line, 'Apache License 2.0 (SigLIP 2, PaddleOCR)', line, '', readFileSync('public/ocr/ppocr-1/LICENSE', 'utf8').replace(/\r/g, '').trim(), '',
].join('\n'));
console.log(`${rows.length} paket, ${texts.size} ayrı metin → public/lisanslar.txt`);
