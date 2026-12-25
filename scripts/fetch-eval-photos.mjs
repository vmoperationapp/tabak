// Wikimedia Commons'tan küçük bir Türk yemeği değerlendirme seti indirir (yalnız yerel kullanım;
// görseller eval/photos altına iner ve depoya girmez). Yarıda kalırsa kaldığı yerden devam eder:
// her yemek için hedef sayıya ulaşana kadar daha önce inmemiş görselleri ekler. Sunucu meşgulse
// bekler, üst üste yanıt alamazsa durur (sonra yeniden çalıştırın).
// Kullanım: node scripts/fetch-eval-photos.mjs [hedef_klasör]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUT = process.argv[2] ?? 'eval/photos';
await mkdir(OUT, { recursive: true });
const UA = 'food-photo-eval/1.0 (non-commercial evaluation script)';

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
  'izgara-kofte': 'Izgara köfte',
  'tavuk-doner': 'Tavuk döner',
  'et-doner': 'Et döner',
  'bulgur-pilavi': 'Bulgur pilavı',
  nohut: 'Nohut yemeği',
  'taze-fasulye': 'Taze fasulye yemeği',
  ezogelin: 'Ezogelin çorbası',
  tarhana: 'Tarhana çorbası',
  yayla: 'Yayla çorbası',
  'su-boregi': 'Su böreği',
  pogaca: 'Poğaça',
  bazlama: 'Bazlama',
  humus: 'Hummus plate',
  levrek: 'Grilled sea bass',
  'tavuk-izgara': 'Grilled chicken breast plate',
  'tavuk-sote': 'Tavuk sote',
  'sahanda-yumurta': 'Sahanda yumurta',
  'patates-kizartmasi': 'French fries plate',
  makarna: 'Plain pasta plate',
  'turk-kahvesi': 'Turkish coffee cup',
  cay: 'Turkish tea glass',
  yogurt: 'Plain yogurt bowl',
  // ABD'de yaygın yemekler
  'us-cheeseburger': 'Cheeseburger',
  'us-peynirli-pizza': 'Cheese pizza slice',
  'us-mac-cheese': 'Macaroni and cheese',
  'us-taco': 'Tacos plate',
  'us-burrito': 'Burrito',
  'us-pancake': 'Pancakes breakfast',
  'us-waffle': 'Waffle plate',
  'us-bagel': 'Bagel',
  'us-cirpilmis-yumurta': 'Scrambled eggs',
  'us-nugget': 'Chicken nuggets',
  'us-kizarmis-tavuk-gogsu': 'Fried chicken plate',
  'us-biftek': 'Beef steak plate',
  'us-somon': 'Baked salmon fillet',
  'us-lazanya': 'Lasagna plate',
  'us-kizarmis-pirinc': 'Fried rice',
  'us-sushi': 'Sushi plate',
  'us-chili': 'Chili con carne bowl',
  'us-patates-puresi': 'Mashed potatoes',
  'us-sezar-salata': 'Caesar salad',
  'us-donut': 'Doughnut glazed',
  'us-cikolatali-kurabiye': 'Chocolate chip cookies',
  'us-elmali-turta': 'Apple pie slice',
  'us-cheesecake': 'Cheesecake slice',
  'us-nachos': 'Nachos',
  'us-ramen': 'Ramen bowl',
  'us-yumurtali-ekmek': 'French toast',
};

/** Commons kategorisi olanlar kategoriden, olmayanlar aramayla bulunur (arama sık sık meşgul). */
const CATEGORIES = {
  'mercimek-corbasi': 'Lentil soups of Turkey',
  lahmacun: 'Lahmacun in Turkey',
  'kuru-fasulye': 'Kuru fasulye',
  iskender: 'Iskender Kebap',
  baklava: 'Turkish baklava',
  simit: 'Simit',
  karniyarik: 'Karnıyarık',
  sutlac: 'Sütlaç',
  'pirinc-pilavi': 'Pilaf of Turkey',
  'coban-salatasi': 'Çoban salad',
  sarma: 'Vine leaf rolls in Turkey',
  kisir: 'Kisir',
  adana: 'Adana Kebap',
  gozleme: 'Gözleme',
  ayran: 'Ayran',
  'kiymali-pide': 'Pide',
  'izgara-kofte': 'Meatballs in Turkey',
  'et-doner': 'Döner kebap in Turkey',
  yayla: 'Yayla soup',
  tarhana: 'Tarhana soup',
  pogaca: 'Poğaça',
  'su-boregi': 'Su böreği',
  bazlama: 'Bazlama',
  humus: 'Hummus',
  'turk-kahvesi': 'Turkish coffee',
  'patates-kizartmasi': 'French fries',
  'sahanda-yumurta': 'Fried eggs',
  'tavuk-izgara': 'Chicken breast dishes',
  'taze-fasulye': 'Bean dishes of Turkey',
  nohut: 'Chickpea dishes of Turkey',
  'bulgur-pilavi': 'Bulgur',
  makarna: 'Pasta dishes of Turkey',
  yogurt: 'Yogurt',
  'us-cheeseburger': 'Cheeseburgers',
  'us-mac-cheese': 'Macaroni and cheese',
  'us-taco': 'Tacos',
  'us-burrito': 'Burritos',
  'us-pancake': 'Pancakes',
  'us-waffle': 'Waffles',
  'us-bagel': 'Bagels',
  'us-cirpilmis-yumurta': 'Scrambled eggs',
  'us-nugget': 'Chicken nuggets',
  'us-kizarmis-tavuk-gogsu': 'Fried chicken',
  'us-biftek': 'Beef steaks',
  'us-somon': 'Salmon dishes',
  'us-lazanya': 'Lasagna',
  'us-kizarmis-pirinc': 'Fried rice',
  'us-sushi': 'Sushi',
  'us-chili': 'Chili con carne',
  'us-patates-puresi': 'Mashed potatoes',
  'us-sezar-salata': 'Caesar salad',
  'us-donut': 'Glazed doughnuts',
  'us-cikolatali-kurabiye': 'Chocolate chip cookies',
  'us-elmali-turta': 'Apple pies',
  'us-cheesecake': 'Cheesecakes',
  'us-nachos': 'Nachos',
  'us-ramen': 'Ramen',
  'us-yumurtali-ekmek': 'French toast',
};

/** Yemek başına hedeflenen görsel sayısı */
const target = (key) => (key.startsWith('us-') ? 4 : 5);
const MAX_FAILS = 4;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let meta = {};
try {
  meta = JSON.parse(await readFile(join(OUT, 'sources.json'), 'utf8'));
} catch {
  /* ilk çalıştırma */
}

let fails = 0;
let searchDown = false;
/** Sunucu meşgul ya da hız sınırı varsa bekleyip yeniden dener; üst üste MAX_FAILS hatada null döner. */
async function get(url, parse) {
  for (;;) {
    let wait = 0;
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (r.ok) {
        const out = await parse(r);
        if (!out?.error) {
          fails = 0;
          return out;
        }
        console.log('MEŞGUL', out.error.code);
      } else {
        console.log('HTTP', r.status);
        if (r.status === 404) return null;
        wait = Number(r.headers.get('retry-after')) * 1000 || 0;
      }
    } catch (e) {
      console.log('AĞ HATASI', e.message);
    }
    if (++fails >= MAX_FAILS) return null;
    await sleep(Math.max(wait, 20000 * 2 ** (fails - 1)));
  }
}

for (const [key, q] of Object.entries(DISHES)) {
  const mine = Object.entries(meta).filter(([, m]) => m.label === key);
  if (mine.length >= target(key)) continue;
  const seen = new Set(mine.map(([, m]) => m.title));
  let n = Math.max(-1, ...mine.map(([f]) => Number(f.match(/_(\d+)\.jpg$/)[1]))) + 1;
  const cat = CATEGORIES[key];
  if (!cat && searchDown) continue;
  const params = new URLSearchParams({
    action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: '512',
    ...(cat
      ? { generator: 'categorymembers', gcmtitle: `Category:${cat}`, gcmtype: 'file', gcmlimit: '50' }
      : { generator: 'search', gsrnamespace: '6', gsrsearch: `${q} filetype:bitmap`, gsrlimit: '10' }),
  });
  const data = await get(`https://commons.wikimedia.org/w/api.php?${params}`, (r) => r.json());
  if (fails >= MAX_FAILS) {
    if (cat) break;
    console.log('ARAMA MEŞGUL, aramalı yemekler atlanıyor');
    searchDown = true;
    fails = 0;
    continue;
  }
  let pages = Object.values(data?.query?.pages ?? {});
  if (cat) {
    // Aynı çekimin art arda kareleri gelmesin diye listeye eşit aralıklarla dağıtılır
    pages.sort((x, y) => x.title.localeCompare(y.title));
    const step = Math.max(1, Math.floor(pages.length / (target(key) + 1)));
    pages = [...pages.filter((_, i) => i % step === 0), ...pages.filter((_, i) => i % step !== 0)];
  } else pages.sort((x, y) => (x.index ?? 99) - (y.index ?? 99));
  for (const p of pages) {
    if (Object.values(meta).filter((m) => m.label === key).length >= target(key)) break;
    const ii = p.imageinfo?.[0] ?? {};
    if (seen.has(p.title) || !['image/jpeg', 'image/png'].includes(ii.mime) || !ii.thumburl) continue;
    await sleep(2000);
    const buf = await get(ii.thumburl, async (r) => Buffer.from(await r.arrayBuffer()));
    if (fails >= MAX_FAILS) break;
    if (!buf) continue;
    const fname = `${key}_${n++}.jpg`;
    await writeFile(join(OUT, fname), buf);
    meta[fname] = { label: key, title: p.title, license: ii.extmetadata?.LicenseShortName?.value, source: ii.descriptionurl };
    await writeFile(join(OUT, 'sources.json'), JSON.stringify(meta, null, 1));
  }
  if (fails >= MAX_FAILS) break;
  console.log(key, Object.values(meta).filter((m) => m.label === key).length);
  await sleep(8000);
}
if (fails >= MAX_FAILS) console.log('DURDU: sunucu yanıt vermiyor, daha sonra yeniden çalıştırın');
console.log('toplam', Object.keys(meta).length);
