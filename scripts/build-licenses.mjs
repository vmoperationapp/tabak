// Uygulamayla birlikte dağıtılan açık kaynak parçaların lisans metinlerini tek dosyada toplar: public/lisanslar.txt
// Derlemeden önce kendiliğinden çalışır (package.json "prebuild"). Aynı metin bir kez yazılır.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Tarayıcıya giden paketler: package.json bağımlılıkları ve onların pakete giren alt parçaları */
const direct = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies);
const nested = ['@capacitor/core', '@capacitor/android', '@capacitor/ios', '@capacitor/filesystem', '@capacitor/share', '@capacitor/local-notifications', '@capgo/capacitor-health', 'onnxruntime-common', 'scheduler', 'workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies', 'workbox-expiration', 'workbox-cacheable-response', 'workbox-window'];
const MICROSOFT_MIT = readFileSync('node_modules/zod/LICENSE', 'utf8').replace(/Copyright \(c\).*/, 'Copyright (c) Microsoft Corporation');

const OTHER = [
  { name: 'SigLIP 2 base patch16-224 (Google), onnx-community ONNX dönüşümü', license: 'Apache-2.0', url: 'https://huggingface.co/google/siglip2-base-patch16-224', note: 'public/models/siglip2-1 bu modelin görüntü kodlayıcısının 8 bite indirilmiş kopyasıdır (scripts/ml/model-export.py); tabak-ayir-2.onnx (tabaktaki yiyecekleri ayıran küçük ağ) bizim eğittiğimiz ağırlıklardır ve bu modelin son katmanını da içerir (scripts/ml/ayir/disa_aktar.py). Eğitim verisi: Food Recognition 2022 (CC0 1.0), Central Asian Food Scenes Dataset (ISSAI, CC BY 4.0, https://huggingface.co/datasets/issai/Central_Asian_Food_Scenes_Dataset), scripts/ml/train-set.json içindeki Commons fotoğrafları ve E4024 kullanıcısının 330 Türk sofrası fotoğrafı (Wikimedia Commons, CC BY-SA 3.0 ve 4.0; başlıklar scripts/ml/ayir/sofra-egitim.json); görseller dağıtılmaz. Maskeler Segment Anything ile çıkarıldı (facebook/sam-vit-large, Apache-2.0; uygulamada yok).' },
  { name: 'TurkishFoods-25 (yunusserhat)', license: 'Apache-2.0', url: 'https://huggingface.co/datasets/yunusserhat/TurkishFoods-25', note: 'public/models/tabak-labels-5.json içindeki 36 yemek vektörünün eğitiminde kullanıldı (scripts/ml/joint-train.py); görseller dağıtılmaz. Lisans veri kümesi sayfasının beyanıdır, tek tek görsellerin hakları doğrulanmadı.' },
  { name: 'Yakın plan etiketlerinin eğitim fotoğrafları', license: 'CC0 1.0, CC BY, CC BY-SA', url: 'https://commons.wikimedia.org', note: 'public/models/tabak-labels-5.json içindeki yakın plan vektörleri (near) bizim eğittiğimiz ağırlıklardır (scripts/ml/ayir/yakin.py). Eğitim verisi: yukarıdaki Food Recognition 2022, Central Asian Food Scenes Dataset, train-set.json ve E4024 fotoğrafları ile 180 fotoğrafçının Wikimedia Commons ve Flickr\'daki 196 sofra fotoğrafı; yazar, lisans ve adresleri scripts/ml/ayir/sofra2-egitim.json içinde. Görseller dağıtılmaz.' },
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
/** Örnek yemek fotoğrafları: scripts/yemek-foto.mjs üretir, kaynağı src/data/foodPhotoCredits.json */
const photos = Object.values(JSON.parse(readFileSync('src/data/foodPhotoCredits.json', 'utf8')));
const commons = (title) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(title.replaceAll(' ', '_'))}`;
const deed = (l) => { const m = /^CC BY(-SA)? (\d\.\d)/.exec(l); return m ? `https://creativecommons.org/licenses/by${m[1] ? '-sa' : ''}/${m[2]}/` : l.startsWith('CC0') ? 'https://creativecommons.org/publicdomain/zero/1.0/' : ''; };

const line = '='.repeat(78);
const text = [
  'Yemilo: açık kaynak bileşenler ve lisansları / open source components and licences',
  '',
  ...rows,
  '',
  ...OTHER.flatMap((o) => [`${o.name}: ${o.license}`, `  ${o.url}`, ...(o.note ? [`  ${o.note}`] : [])]),
  '',
  "ONNX Runtime'ın içindeki üçüncü taraf bildirimleri: https://github.com/microsoft/onnxruntime/blob/main/ThirdPartyNotices.txt",
  '',
  line, 'Örnek yemek fotoğrafları / example food photos (Wikimedia Commons)', line, '',
  'Fotoğraflar kırpıldı, küçültüldü ve renkleri düzeltildi; değiştirilmiş kopyalar kendi özgün lisanslarıyla dağıtılır.',
  'Photos were cropped, resized and colour-corrected; the adapted copies are distributed under their original licences.',
  '',
  ...[...new Set(photos.map((x) => x[1]))].sort().map((l) => `${l}: ${deed(l)}`),
  '',
  ...photos.flatMap(([title, licence, author]) => [`${title}: ${author}, ${licence}`, `  ${commons(title)}`]),
  '',
  ...[...texts].flatMap(([text, names]) => [line, names.join(', '), line, '', text, '']),
  line, 'Apache License 2.0 (SigLIP 2, PaddleOCR)', line, '', readFileSync('public/ocr/ppocr-1/LICENSE', 'utf8').replace(/\r/g, '').trim(), '',
].join('\n');
// Aynı içerik yeniden yazılmaz: başka bir program dosyayı okurken yazmak Windows'ta derlemeyi durduruyordu
const OUT = 'public/lisanslar.txt';
if (!existsSync(OUT) || readFileSync(OUT, 'utf8').replace(/\r/g, '') !== text.replace(/\r/g, '')) writeFileSync(OUT, text);
console.log(`${rows.length} paket, ${photos.length} fotoğraf, ${texts.size} ayrı metin → public/lisanslar.txt`);
