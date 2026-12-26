// Otomatik tabak analizi ölçümü, 2. adım: uygulamanın seçim koduyla (src/lib/visionParts.ts) puanlar.
// Kullanım: node scripts/ml/parts-score.mjs tabak <parts-embed klasörü> [gerçekler.json]   (varsayılan scripts/ml/plate-set.json)
//           node scripts/ml/parts-score.mjs tek <parts-embed klasörü>                       (dosya adı: <yemek kimliği>_NN.jpg)
// Uygulama gibi: birden az yiyecek bulunursa ayırma gösterilmez.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeLabels, rankLabels } from '../../src/lib/visionScore.ts';
import { MIN_BEST, MIN_SCORE, TOP_K } from '../../src/lib/visionConfig.ts';
import { partWindows, pickParts } from '../../src/lib/visionParts.ts';
import { twinsOf } from '../../src/data/visionTwins.ts';

const [mode, dir, truthFile = 'scripts/ml/plate-set.json'] = process.argv.slice(2);
const labels = decodeLabels(JSON.parse(readFileSync('public/models/tabak-labels-2.json', 'utf8')));
const sizes = JSON.parse(readFileSync(join(dir, 'boyutlar.json'), 'utf8'));
// Fotoğrafta aynı görünen yemekler tek öneridir (visionTwins): doğru yemek ikizin satırındaysa bulunmuş sayılır
const same = (got, id) => [...got].some((g) => g === id || twinsOf(g).includes(id));
const read = (f) => {
  const b = readFileSync(join(dir, `${f}.bin`));
  const all = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const parts = pickParts(all.subarray(768), partWindows(...sizes[f]).centers, labels);
  return { whole: rankLabels(all.subarray(0, 768), labels, TOP_K, MIN_SCORE, MIN_BEST).map((g) => g.id), parts: parts.length > 1 ? parts : [] };
};
if (mode === 'tabak') {
  const raw = JSON.parse(readFileSync(truthFile, 'utf8'));
  const truth = Object.entries(raw.gorseller ?? raw).filter(([f]) => existsSync(join(dir, `${f}.bin`)));
  const c = { total: 0, whole: 0, wholeExtra: 0, parts: 0, partsExtra: 0, both: 0, near: 0, located: 0 };
  for (const [f, v] of truth) {
    const foods = v.yiyecekler ?? v.map((id) => ({ id }));
    const want = new Set(foods.map((x) => x.id));
    const { whole, parts } = read(f);
    const got = new Set(parts.map((p) => p.id));
    c.total += want.size;
    for (const id of want) (c.whole += same(whole, id)), (c.parts += same(got, id)), (c.both += same(whole, id) || same(got, id));
    c.wholeExtra += whole.filter((id) => !same(want, id)).length;
    c.partsExtra += [...got].filter((id) => !same(want, id)).length;
    for (const p of parts) {
      const at = foods.filter((x) => x.id === p.id && x.x !== undefined);
      if (!at.length) continue;
      c.located++;
      c.near += at.some((x) => Math.hypot(x.x - p.x, x.y - p.y) < 0.2);
    }
  }
  console.log(`${truth.length} fotoğraf, ${c.total} yiyecek: bütün fotoğraf ${c.whole} (+${c.wholeExtra} yanlış) | otomatik ayırma ${c.parts} (+${c.partsExtra} yanlış) | ikisi birlikte ${c.both} | yeri doğru ${c.near}/${c.located}`);
} else {
  const n = { photos: 0, whole: 0, both: 0, multi: 0, extra: 0 };
  for (const f of Object.keys(sizes)) {
    const id = f.replace(/_\d+\.\w+$/, '');
    const { whole, parts } = read(f);
    n.photos++;
    n.whole += same(whole, id);
    n.both += same(whole, id) || same(parts.map((p) => p.id), id);
    n.multi += parts.length > 1;
    n.extra += parts.filter((p) => !same([p.id], id) && !whole.includes(p.id)).length;
  }
  console.log(`${n.photos} tek yemekli fotoğraf: ilk ${TOP_K} öneride ${n.whole} | ayırma ile birlikte ${n.both} | birden çok yiyecek görülen ${n.multi} | listeye eklenen yanlış ${n.extra}`);
}
