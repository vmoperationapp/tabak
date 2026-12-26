// Kullanılan eğitim ve sınama görsellerinin künyesini (başlık, lisans, yazar) scripts/ml/train-set.json dosyasına yazar.
// Gözle ayıklama sonucu <çalışma_klasörü>/review.json dosyasından okunur: { "train": { "<etiket>": [kalan sıra no] }, "holdout": {…} }.
// CC BY / CC BY-SA atfı için gereklidir; görseller depoya girmez. Kullanım: node scripts/ml/head-manifest.mjs <çalışma_klasörü>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const W = process.argv[2];
const { items } = JSON.parse(readFileSync(join(W, 'plan.json'), 'utf8'));
const keep = JSON.parse(readFileSync(join(W, 'review.json'), 'utf8'));
const out = { aciklama: 'Kendi tanıma başlığının eğitim ve sınama görselleri: Wikimedia Commons başlığı, lisans, yazar. Görseller depoda değildir. Biçim: dosya → [başlık, lisans, yazar].' };
const lic = {};
for (const [side, ad] of [['train', 'egitim'], ['neg-train', 'egitim_yemek_olmayan'], ['holdout', 'sinama'], ['neg-test', 'sinama_yemek_olmayan']]) {
  out[ad] = {};
  for (const p of items.filter((x) => x.side === side)) {
    const i = Number(p.file.match(/_(\d+)\.jpg$/)[1]);
    if (!side.startsWith('neg') && !keep[side][p.label]?.includes(i)) continue;
    if (!existsSync(join(W, 'photos', side, p.file))) continue;
    out[ad][p.file] = [p.title, p.license, p.artist && !p.artist.includes('@') ? p.artist : p.user];
    const k = p.license.replace(/ \d.*$/, '');
    lic[k] = (lic[k] ?? 0) + 1;
  }
}
writeFileSync('scripts/ml/train-set.json', `${JSON.stringify(out, null, 0).replace(/\],"/g, '],\n"').replace(/\{"(?=[^"]+":\[)/g, '{\n"')}\n`);
console.log(Object.fromEntries(Object.entries(out).filter(([, v]) => typeof v === 'object').map(([k, v]) => [k, Object.keys(v).length])), lic);
