// Kendi başlık için eğitim ve temiz sınama (holdout) görsellerini Wikimedia Commons'tan seçip çalışma klasörüne indirir.
// Yalnız CC0 / kamu malı / CC BY / CC BY-SA. Ayrım kuralları (model sonucu görülmeden, yalnız künyeyle):
//  - eval/photos içindeki 282 dosyanın hiçbiri (başlık ya da sha1) alınmaz;
//  - bir eval görselini yükleyenin AYNI etiketteki ya da ±2 gün içindeki görselleri atılır;
//  - yükleyenler ikiye bölünür (ad özetine göre ~%25'i yalnız sınama); eval görseli yükleyenler sınamaya hiç alınmaz.
// Kullanım: node scripts/ml/head-fetch.mjs <çalışma_klasörü>   (yarıda kalırsa kaldığı yerden sürer)
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { EXTRA, NEW_TR, NON_FOOD, PLATES, SOURCES } from './head-sources.mjs';

const W = process.argv[2];
const PER = { train: 11, holdout: 2 };
/** Dünya mutfağının (dy-) eski değerlendirme seti yok; sınaması bütünüyle bu ayrılan görsellerden, o yüzden daha çok */
const PER_WORLD = { train: 10, holdout: 6 };
/** 1.5.0'da eklenen 64 Türk yemeği ve görseli az kalan yemekler için ek arama */
const PER_NEW = { train: 16, holdout: 6 };
const PER_EXTRA = { train: 10, holdout: 3 };
const PER_USER = { train: 2, holdout: 1 };
const UA = 'food-photo-eval/1.0 (non-commercial evaluation script)';
const FREE = /^(cc0|cc[- ]by(-sa)?([- ]\d|$)|public domain|pd\b|no restrictions)/i;
const BAD = /\b(logo|icon|map|factory|field|plantation|harvest|tree|flower|advert|label|package|packag\w*|museum|painting|drawing|illustration|diagram|chart|machine|menu|art|making|cooking|preparation|shop|restaurant|people|eating)\b/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const h = (s) => parseInt(createHash('sha1').update(s).digest('hex').slice(0, 8), 16) / 2 ** 32;
const strip = (s) => (s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
for (const s of ['train', 'holdout', 'neg-train', 'neg-test', 'plates']) await mkdir(join(W, 'photos', s), { recursive: true });

async function get(url, parse, init) {
  for (let i = 0; i < 9; i++) {
    let wait = 2000 * 2 ** Math.min(i, 4);
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000), ...init });
      if (r.ok) return await parse(r);
      if (r.status === 404) return null;
      if (r.status !== 429 || i > 1) console.log('HTTP', r.status, r.headers.get('retry-after'), url.slice(8, 60));
      if (Number(r.headers.get('retry-after')) > 120) return null; // uzun yasak: bu dosya atlanır
      wait = Math.max(Number(r.headers.get('retry-after')) * 1000 || 0, wait);
    } catch (e) {
      console.log('AĞ', e.message);
    }
    await sleep(wait);
  }
  throw new Error('Sunucu yanıt vermiyor');
}
const api = (p, init) => get(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...p })}`, (r) => r.json(), init);

// Eval görsellerinin yükleyen, sha1 ve tarihi
const EV = join(W, 'eval-meta.json');
let ev = existsSync(EV) ? JSON.parse(await readFile(EV, 'utf8')) : null;
if (!ev) {
  ev = [];
  const all = Object.values(JSON.parse(await readFile('eval/photos/sources.json', 'utf8')));
  for (let i = 0; i < all.length; i += 50) {
    const part = all.slice(i, i + 50);
    const j = await get('https://commons.wikimedia.org/w/api.php', (r) => r.json(), {
      method: 'POST',
      body: new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'imageinfo', iiprop: 'sha1|user|timestamp|extmetadata', iiextmetadatafilter: 'DateTimeOriginal', titles: part.map((p) => p.title).join('|') }),
    });
    const from = Object.fromEntries([...(j.query.normalized ?? []), ...(j.query.redirects ?? [])].map((n) => [n.to, n.from]));
    for (const p of j.query.pages) {
      const ii = p.imageinfo?.[0];
      for (const s of part.filter((x) => x.title === p.title || x.title === from[p.title])) ev.push({ label: s.label, title: p.title, sha1: ii?.sha1, user: ii?.user, date: ii?.extmetadata?.DateTimeOriginal?.value ?? '', up: ii?.timestamp });
    }
  }
  await writeFile(EV, JSON.stringify(ev, null, 1));
  console.log('eval künyesi', ev.length, 'eksik', ev.filter((e) => !e.sha1).length);
}
const day = (s) => {
  const m = /(\d{4})-(\d\d)-(\d\d)/.exec(s ?? '');
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 : null;
};
const near = (a, b) => a !== null && b !== null && Math.abs(a - b) <= 2;
const evTitles = new Set(ev.map((e) => e.title));
const evSha = new Set(ev.map((e) => e.sha1));
const evUsers = new Set(ev.map((e) => e.user));
const sameSeries = (f, label) => ev.some((e) => e.user === f.user && (e.label === label || near(day(f.date), day(e.date)) || near(day(f.up), day(e.up))));

const PLAN = join(W, 'plan.json');
const plan = existsSync(PLAN) ? JSON.parse(await readFile(PLAN, 'utf8')) : { items: [], done: [], eval_ayni: 0, eval_seri: 0 };
const taken = new Set(plan.items.map((p) => p.title));

// Kimliksiz istemcide sınır dakikada ~10 istek: çağrılar tek sırada ve 6 sn arayla gider. Sonraki etiketin listesi, öncekinin görselleri inerken istenir (API tek sırada kalır)
const ahead = new Map();
let chain = Promise.resolve();
function candidates(k) {
  if (!ahead.has(k)) ahead.set(k, (chain = chain.then(() => list(k)).then(async (r) => (await sleep(6200), r))));
  return ahead.get(k);
}
async function list(k) {
  const g = k.startsWith('s:') ? { generator: 'search', gsrsearch: `${k.slice(2)} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '50' } : k.startsWith('p:') ? { generator: 'allimages', gaiprefix: k.slice(2), gailimit: '50' } : { generator: 'categorymembers', gcmtitle: `Category:${k}`, gcmtype: 'file', gcmlimit: '100' };
  const j = await api({ ...g, prop: 'imageinfo', iiprop: 'url|sha1|user|mime|size|timestamp|extmetadata', iiurlwidth: '512', iiextmetadatafilter: 'LicenseShortName|Artist|DateTimeOriginal' });
  // Aramada sıra önemlidir (en ilgili önce); kategoride ad özetine göre karışık alınır
  return (j?.query?.pages ?? []).flatMap((p) => {
    const ii = p.imageinfo?.[0];
    const m = ii?.extmetadata ?? {};
    const license = m.LicenseShortName?.value ?? '';
    // Küçük görsellerde thumburl özgün dosyayı gösterir; o sunucunun indirme sınırı çok düşük, bu yüzden alınmaz
    if (!ii?.thumburl?.startsWith('https://thumb.wikimedia.org/') || !['image/jpeg', 'image/png'].includes(ii.mime) || !FREE.test(license) || Math.min(ii.width, ii.height) < 300) return [];
    return [{ index: p.index, title: p.title, license, artist: strip(m.Artist?.value).replace(/\S+@\S+\.\w+/g, '').slice(0, 100), user: ii.user, sha1: ii.sha1, date: strip(m.DateTimeOriginal?.value).slice(0, 30), up: ii.timestamp, thumb: ii.thumburl.replace(/\?.*$/, '') }];
  }).sort((a, b) => (k.startsWith('s:') ? a.index - b.index : h(a.title) - h(b.title))).map(({ index, ...f }) => f);
}
async function download(items) {
  const q = [...items];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let p; (p = q.shift()); ) {
      const buf = await get(p.thumb, async (r) => Buffer.from(await r.arrayBuffer()));
      if (buf) await writeFile(join(W, 'photos', p.side, p.file), buf);
      await sleep(100);
    }
  }));
}
const save = () => writeFile(PLAN, JSON.stringify(plan, null, 1));

for (const c of PLATES) {
  if (plan.done.includes(`plates:${c}`)) continue;
  const items = (await candidates(c)).filter((f) => !taken.has(f.title) && !evTitles.has(f.title) && !evSha.has(f.sha1)).slice(0, 25)
    .map((f, i) => ({ side: 'plates', label: '-', kategori: c, file: `${c.toLowerCase().replace(/ /g, '-')}_${String(i).padStart(2, '0')}.jpg`, ...f }));
  await download(items);
  for (const f of items) taken.add(f.title);
  plan.items.push(...items);
  plan.done.push(`plates:${c}`);
  await save();
}
const plateUsers = new Set(plan.items.filter((p) => p.side === 'plates').map((p) => p.user));
// Yemek olmayanlar ve etiketler dönüşümlü gider; süre yetmezse ikisi de orantılı kalır
const all = Object.entries(SOURCES);
const tr = all.filter(([id]) => !id.startsWith('us-'));
const us = all.filter(([id]) => id.startsWith('us-'));
const jobs = [...all.slice(0, 38), ...NON_FOOD.slice(0, 10).map((c) => [`neg:${c}`, [c]])];
// Kalanlar bir Türk, iki ABD sırasıyla: süre yetmezse iki mutfak da orantılı kalır
for (let i = 38, j = 0; i < tr.length || j < us.length; i++, j += 2) jobs.push(...tr.slice(i, i + 1), ...us.slice(j, j + 2));
for (const [id, ks] of Object.entries(EXTRA)) jobs.push([`ek:${id}`, ks]);
for (const [i, [job, ks]] of jobs.entries()) {
  if (plan.done.includes(job)) continue;
  const extra = job.startsWith('ek:');
  const id = extra ? job.slice(3) : job;
  const isNew = NEW_TR.includes(id);
  void candidates(ks[0]);
  for (const [nid, nks] of jobs.slice(i + 1, i + 3)) if (!plan.done.includes(nid)) void candidates(nks[0]);
  const items = [];
  const users = {};
  const neg = id.startsWith('neg:');
  const want = neg ? { train: 2, holdout: 1 } : extra ? PER_EXTRA : isNew ? PER_NEW : id.startsWith('dy-') ? PER_WORLD : PER;
  const n = { train: 0, holdout: 0 };
  // Ek aramada dosya numarası kaldığı yerden sürer
  const from = { train: 0, holdout: 0 };
  if (extra) for (const p of plan.items) if (p.label === id && p.side in from) from[p.side] = Math.max(from[p.side], Number(p.file.match(/_(\d+)\.jpg$/)[1]) + 1);
  for (const k of ks) {
    if (n.train >= want.train && n.holdout >= want.holdout) break;
    if (n.train >= (isNew ? 12 : 6) && k !== ks[0]) break; // API sınırı düşük: ikinci kaynak yalnız ilki yetmezse
    for (const f of await candidates(k)) {
      if (taken.has(f.title) || (!neg && BAD.test(f.title))) continue;
      if (evTitles.has(f.title) || evSha.has(f.sha1)) { plan.eval_ayni++; continue; }
      if (sameSeries(f, id)) { plan.eval_seri++; continue; }
      const side = !evUsers.has(f.user) && !plateUsers.has(f.user) && h(`holdout:${f.user}`) < 0.25 ? 'holdout' : 'train';
      if (n[side] >= want[side] || (users[f.user] ?? 0) >= PER_USER[side]) continue;
      users[f.user] = (users[f.user] ?? 0) + 1;
      taken.add(f.title);
      const dir = neg ? { train: 'neg-train', holdout: 'neg-test' }[side] : side;
      const base = neg ? id.slice(4).toLowerCase().replace(/ /g, '-') : id;
      items.push({ side: dir, label: neg ? '-' : id, kategori: k, file: `${base}_${String(from[side] + n[side]++).padStart(2, '0')}.jpg`, ...f });
    }
  }
  await download(items);
  plan.items.push(...items);
  plan.done.push(job);
  await save();
  console.log(plan.done.length, job, n.train, n.holdout);
}
console.log('bitti', plan.items.length, 'eval ile aynı atılan', plan.eval_ayni, 'eval serisi atılan', plan.eval_seri);
