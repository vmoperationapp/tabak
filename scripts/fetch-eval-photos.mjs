// Wikimedia Commons'tan küçük bir Türk yemeği değerlendirme seti indirir (yalnız yerel kullanım;
// görseller eval/photos altına iner ve depoya girmez). Yarıda kalırsa kaldığı yerden devam eder.
// Kullanım: node scripts/fetch-eval-photos.mjs [hedef_klasör]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUT = process.argv[2] ?? 'eval/photos';
await mkdir(OUT, { recursive: true });
const UA = 'TabakEval/1.0 (offline food-recognition evaluation; non-commercial)';

const DISHES = {
  'mercimek-corbasi': 'Mercimek çorbası',
  lahmacun: 'Lahmacun',
  menemen: 'Menemen',
  'kuru-fasulye': 'Kuru fasulye',
  iskender: 'İskender kebap',
  baklava: 'Baklava',
  simit: 'Simit',
  manti: 'Mantı yoğurt',
  karniyarik: 'Karnıyarık',
  sutlac: 'Sütlaç',
  'pirinc-pilavi': 'Turkish rice pilaf',
  'coban-salatasi': 'Çoban salatası',
  cacik: 'Cacık',
  sarma: 'Yaprak sarma',
  kunefe: 'Künefe',
  kisir: 'Kısır',
  'imam-bayildi': 'İmam bayıldı',
  adana: 'Adana kebap',
  gozleme: 'Gözleme',
  'dolma-biber': 'Biber dolması',
  ayran: 'Ayran',
  hamsi: 'Hamsi tava',
  'kiymali-pide': 'Kıymalı pide',
  'mercimek-koftesi': 'Mercimek köftesi',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let meta = {};
try {
  meta = JSON.parse(await readFile(join(OUT, 'sources.json'), 'utf8'));
} catch {
  /* ilk çalıştırma */
}
const done = new Set(Object.values(meta).map((m) => m.label));
for (const [key, q] of Object.entries(DISHES)) {
  if (done.has(key)) continue;
  const params = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6',
    gsrsearch: `${q} filetype:bitmap`, gsrlimit: '5', prop: 'imageinfo',
    iiprop: 'url|extmetadata|mime', iiurlwidth: '512',
  });
  let data;
  try {
    const r = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { headers: { 'User-Agent': UA } });
    data = await r.json();
  } catch (e) {
    console.log('ARAMA HATASI', key, e.message);
    continue;
  }
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  let n = 0;
  for (const p of pages) {
    const ii = p.imageinfo?.[0] ?? {};
    if (!['image/jpeg', 'image/png'].includes(ii.mime) || !ii.thumburl) continue;
    try {
      const r = await fetch(ii.thumburl, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(String(r.status));
      const buf = Buffer.from(await r.arrayBuffer());
      const fname = `${key}_${n}.jpg`;
      await writeFile(join(OUT, fname), buf);
      meta[fname] = { label: key, title: p.title, license: ii.extmetadata?.LicenseShortName?.value, source: ii.descriptionurl };
      n++;
    } catch (e) {
      console.log('İNDİRME HATASI', key, e.message);
    }
    if (n >= 3) break;
    await sleep(1500);
  }
  console.log(key, n);
  await sleep(4000);
}
await writeFile(join(OUT, 'sources.json'), JSON.stringify(meta, null, 1));
console.log('toplam', Object.keys(meta).length);
