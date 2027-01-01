// YALNIZ GELİŞTİRME. Aynı fotoğrafları sağlayıcılara ve cihazdaki modele sorar, gerçek değerle karşılaştırır.
//   node dev/ai-lab/bench.ts sor <saglayici> [model]   üyelik kotasından; kota dolunca durur, kaldığı yerden sürer
//   node dev/ai-lab/bench.ts yerel                     cihazdaki model, uygulamanın kendi kodu (Chromium)
//   node dev/ai-lab/bench.ts puanla                    karşılaştırma tablosu
// Fotoğraflar, doğru cevaplar ve sonuçlar eval/ai-lab/ altındadır; depoya girmez. Ücretli API yolu yoktur.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ask, codexQuota, Stop } from './providers.ts';
import { PROVIDERS, type Answer, type LabFood, type ProviderId } from './shared.ts';
import { mean, median, pairedCI, scoreOne, type Truth } from './score.ts';

/** Başka bir set: AI_LAB_SET=taze → eval/ai-lab/taze/ (set.json, foto/) */
const DIR = 'eval/ai-lab' + (process.env.AI_LAB_SET ? '/' + process.env.AI_LAB_SET.replace(/[^a-z0-9-]/g, '') : '');
const SET = JSON.parse(readFileSync(`${DIR}/set.json`, 'utf8')) as Record<string, Truth>;
const [cmd, id, model] = process.argv.slice(2);
type Result = { model: string; photos: Record<string, Answer & { offered?: string[] }> ; bad?: Record<string, string> };
const load = (f: string): Result | null => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);

if (cmd === 'sor') {
  if (!Object.hasOwn(PROVIDERS, id)) throw new Error('Sağlayıcı: ' + Object.keys(PROVIDERS).join(', '));
  const p = id as ProviderId, m = model ?? PROVIDERS[p].models[0], file = `${DIR}/sonuc-${m}.json`;
  const res: Result = load(file) ?? { model: m, photos: {}, bad: {} };
  let stop = false;
  const queue = Object.keys(SET).filter((f) => !res.photos[f]);
  const work = async () => {
    for (let f; !stop && (f = queue.shift()); ) {
      // ChatGPT kotası Codex'ten okunur; Grok her fotoğraftan önce kendi içinde denetler; ötekiler kota dolunca bildirir
      if (p === 'chatgpt') { const q = await codexQuota(); console.log(q.text); if (!q.ok) break; }
      // Gemini'nin ücretsiz katmanında dakikalık sınır var: aralık bırakılmazsa günlük hak bitmeden durur
      if (p === 'gemini') await new Promise((r) => setTimeout(r, m.includes('lite') ? 3000 : 11_000));
      try {
        res.photos[f] = await ask(p, readFileSync(`${DIR}/foto/${f}`), m);
        delete res.bad![f];
        console.log(f, (res.photos[f].ms / 1000).toFixed(1) + ' sn', res.photos[f].foods.map((x) => `${x.id === 'diger' ? x.name : x.id} ${x.g}g ${x.kcal}`).join(', '));
      } catch (e) {
        if (e instanceof Stop) { stop = true; console.log('DURDU:', e.message); break; }
        res.bad![f] = (e as Error).message;
        console.log(f, 'hata', (e as Error).message);
      }
      writeFileSync(file, JSON.stringify(res, null, 1));
    }
  };
  // Grok yavaş ve bekleme ağda geçiyor: aynı anda üç fotoğraf, her biri ayrı oturumda. Ötekiler tek tek.
  await Promise.all(Array.from({ length: p === 'grok' ? 3 : 1 }, work));
  console.log('biten', Object.keys(res.photos).length, '/', Object.keys(SET).length);
} else if (cmd === 'yerel') {
  const { createServer } = await import('vite');
  const { chromium } = await import('@playwright/test');
  const server = await createServer({ server: { port: 5191, strictPort: true, watch: null, hmr: false }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // İlk açılışta Vite bağımlılıkları derleyip sayfayı yeniler; ölçüm bundan sonra başlar
  const warm = () => page.evaluate(() => import(/* @vite-ignore */ '/dev/ai-lab/local.ts' as string).then(() => true)).catch(() => false);
  do { await page.goto('http://localhost:5191/', { waitUntil: 'networkidle' }); } while (!(await warm()));
  const res: Result = { model: 'cihazdaki model', photos: {} };
  for (const f of Object.keys(SET)) {
    const b64 = readFileSync(`${DIR}/foto/${f}`).toString('base64');
    res.photos[f] = await page.evaluate(async (data) => {
      const { localAnswer } = await import(/* @vite-ignore */ '/dev/ai-lab/local.ts' as string);
      return localAnswer(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }));
    }, b64);
    console.log(f, res.photos[f].ms + ' ms', res.photos[f].foods.map((x) => `${x.id} ${x.g}g ${Math.round(x.kcal)}`).join(', '));
    writeFileSync(`${DIR}/sonuc-yerel.json`, JSON.stringify(res, null, 1));
  }
  await browser.close();
  await server.close();
} else if (cmd === 'puanla') {
  const names = ['yerel', ...Object.values(PROVIDERS).flatMap((x) => x.models)];
  const local = load(`${DIR}/sonuc-yerel.json`);
  /** Hiç bakmadan verilen tahmin: aynı setteki öteki tabakların ortancası */
  const constant = (f: string): LabFood => {
    const o = Object.keys(SET).filter((x) => x !== f && SET[x].set === SET[f].set && SET[x].g);
    return { id: 'diger', name: '', sure: false, g: median(o.map((x) => SET[x].g!)), kcal: median(o.map((x) => SET[x].kcal!)) };
  };
  const row = (label: string, files: string[], get: (f: string) => LabFood[] | undefined, r?: Result) => {
    const s = files.map((f) => ({ f, t: SET[f], foods: get(f) })).filter((x) => x.foods).map((x) => ({ ...x, r: scoreOne(x.t, x.foods!) }));
    if (!s.length) return;
    const w = s.filter((x) => x.r.dg !== undefined && x.r.dk !== undefined);
    const tot = (k: 'want' | 'hit' | 'wrong' | 'named' | 'nameWant') => s.reduce((a, x) => a + x.r[k], 0);
    const weigh = w.length ? `| ${mean(w.map((x) => Math.abs(x.r.dg!))).toFixed(0)} g (%${median(w.map((x) => (100 * Math.abs(x.r.dg!)) / x.t.g!)).toFixed(0)}) | ${mean(w.map((x) => Math.abs(x.r.dk!))).toFixed(0)} kcal (%${median(w.map((x) => (100 * Math.abs(x.r.dk!)) / x.t.kcal!)).toFixed(0)}) | ${mean(w.map((x) => x.r.dk!)).toFixed(0)}` : '| tartı yok | tartı yok | ';
    // Süresi tek tek ölçülemeyen yanıtlarda ms 0'dır
    const times = s.map((x) => r?.photos[x.f].ms ?? 0).filter(Boolean);
    const time = times.length ? `${(median(times) / 1000).toFixed(1)} sn` : 'ölçülmedi';
    // Aynı tabaklarda kalori hatasının farkı: eksi değer daha az hata demektir; aralık sıfırı içeriyorsa fark kanıtlanmış sayılmaz
    const versus = (other: (f: string) => number) => {
      const [d, lo, hi] = pairedCI(w.map((x) => Math.abs(x.r.dk!)), w.map((x) => other(x.f)));
      return `${d.toFixed(0)} (${lo.toFixed(0)} … ${hi.toFixed(0)})`;
    };
    const near = w.length ? `${w.filter((x) => Math.abs(x.r.dk!) <= 0.2 * x.t.kcal!).length}/${w.length}` : '';
    const diffs = w.length && r ? `${versus((f) => Math.abs(constant(f).kcal - SET[f].kcal!))} | ${r === local || !local ? '' : versus((f) => Math.abs(scoreOne(SET[f], local.photos[f].foods).dk!))}` : ' | ';
    console.log(`| ${label} | ${s.length} | ${tot('hit')}/${tot('want')} | ${s[0].t.partial ? '' : tot('wrong')} | ${r === local || !r ? '' : `${tot('named')}/${tot('nameWant')}`} ${weigh} | ${near} | ${time} | ${diffs} |`);
  };
  for (const set of [...new Set(Object.values(SET).map((t) => t.set)), 'tartılı']) {
    const files = Object.keys(SET).filter((f) => (set === 'tartılı' ? SET[f].g : SET[f].set === set));
    console.log(`\n### ${set}\n| Yöntem | Fotoğraf | Listedeki ad | Yanlış ad | Serbest ad | Gram hatası | Kalori hatası | Yön (kcal) | ±%20 içinde | Süre | Tabandan fark (kcal, %95) | Yerelden fark |\n|---|---|---|---|---|---|---|---|---|---|---|---|`);
    const w = files.filter((f) => SET[f].g);
if (w.length) row('Hep aynı tahmin (ortanca)', w, (f) => [constant(f)]);
    for (const n of names) { const r = load(`${DIR}/sonuc-${n}.json`); if (r) row(r.model, files, (f) => r.photos[f]?.foods, n === 'yerel' ? local! : r); }
  }
} else console.log('Komutlar: sor <saglayici> [model], yerel, puanla');
