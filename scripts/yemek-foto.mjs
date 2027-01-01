/**
 * Uygulamadaki örnek yemek fotoğraflarını üretir (yalnız serbest lisanslı Wikimedia Commons görselleri; kişisel fotoğraf yoktur).
 *   node scripts/yemek-foto.mjs <kaynak klasörü>
 * Liste: scripts/yemek-foto.json → yemek kimliği: { dosya, baslik, lisans, yazar, kirp: [x, y, boy], buyuk }. `kirp` kısa kenar karesine göredir.
 * Çıktı: public/yemek/<id>.webp (224 px, çevrimdışı pakette), public/yemek/b/<id>.webp (720 px, ilk açılışta iner),
 * src/data/foodPhotos.ts (hangi yemeğin fotoğrafı var) ve src/data/foodPhotoCredits.json (yazar ve lisans; CC BY ve CC BY-SA bunu ister).
 * Kaynak klasöründe `dosya` adıyla Commons'tan indirilmiş özgün görseller bulunur; depoda değildir. Özgünü klasörde olmayan ama çıktısı hazır
 * olan yemek olduğu gibi kalır: yeni fotoğraf eklerken yalnız onun özgünü gerekir.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const src = process.argv[2];
if (!src) throw new Error('Kaynak klasörü verin.');
const list = JSON.parse(readFileSync('scripts/yemek-foto.json', 'utf8'));
mkdirSync('public/yemek/b', { recursive: true });

async function crop(p, size) {
  const im = sharp(`${src}/${p.dosya}`).rotate();
  const { width: w, height: h } = await im.metadata();
  const [x, y, s] = p.kirp;
  const k = Math.min(w, h);
  const c = Math.round(k * s);
  const at = (mid, full) => Math.round(Math.max(0, Math.min(full - c, mid - c / 2)));
  return im
    .extract({ left: at((w - k) / 2 + k * x, w), top: at((h - k) / 2 + k * y, h), width: c, height: c })
    .resize(size, size, { kernel: 'lanczos3', withoutEnlargement: false })
    .normalise({ lower: 0.5, upper: 99.5 })
    .modulate({ saturation: 1.06, brightness: 1.03 })
    .sharpen({ sigma: 0.6 });
}

let small = 0;
let big = 0;
for (const [id, p] of Object.entries(list)) {
  if (!/^(CC0|Public domain|CC BY(-SA)? \d)/.test(p.lisans) || !p.yazar) throw new Error(`Lisans veya yazar eksik: ${id}`);
  const ready = !existsSync(`${src}/${p.dosya}`) && existsSync(`public/yemek/${id}.webp`);
  if (!ready) await (await crop(p, 224)).webp({ quality: 66, effort: 6 }).toFile(`public/yemek/${id}.webp`);
  small += statSync(`public/yemek/${id}.webp`).size;
  if (!p.buyuk) continue;
  if (!ready) await (await crop(p, 720)).webp({ quality: 68, effort: 6 }).toFile(`public/yemek/b/${id}.webp`);
  big += statSync(`public/yemek/b/${id}.webp`).size;
}
const ids = Object.keys(list);
writeFileSync('src/data/foodPhotos.ts', [
  '// Bu dosyayı scripts/yemek-foto.mjs üretir; elle değiştirmeyin.',
  '/** Örnek fotoğrafı olan yemekler: public/yemek/<id>.webp */',
  `export const PHOTO_IDS: ReadonlySet<string> = new Set('${ids.join(' ')}'.split(' '));`,
  '/** Büyük boyu da olanlar: public/yemek/b/<id>.webp */',
  `export const LARGE_PHOTO_IDS: ReadonlySet<string> = new Set('${ids.filter((i) => list[i].buyuk).join(' ')}'.split(' '));`,
  '',
].join('\n'));
writeFileSync('src/data/foodPhotoCredits.json', `{\n${ids.map((i) => `  ${JSON.stringify(i)}: ${JSON.stringify([list[i].baslik, list[i].lisans, list[i].yazar])}`).join(',\n')}\n}\n`);
console.log(`${ids.length} fotoğraf: küçükler ${Math.round(small / 1024)} KB, büyükler ${Math.round(big / 1024)} KB`);
