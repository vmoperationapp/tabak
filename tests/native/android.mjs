// Android uygulamasını (deneme APK'sı) öykünücüde ya da USB'yle bağlı telefonda dener. Playwright, WebView'e adb üzerinden bağlanır.
// Kullanım: node tests/native/android.mjs [çıktı_klasörü]      (adb yolda olmalı, uygulama kurulu olmalı; UYGULAMANIN VERİSİNİ SİLER)
// Yalnız sentetik veri kullanır. Sonuç: sonuc.json ve ekran görüntüleri.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { _android } from 'playwright';
import sharp from 'sharp';

const PKG = 'com.ziftbase.yemilo';
const out = process.argv[2] ?? 'test-results/android';
mkdirSync(out, { recursive: true });
const sh = (...a) => execFileSync('adb', ['shell', ...a], { encoding: 'utf8', timeout: 45_000 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, ms = 30_000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`olmadı: ${what}`);
    await wait(500);
  }
}
const top = () => sh('dumpsys activity activities').match(/(?:topResumedActivity|mResumedActivity|ResumedActivity)[^\n]*/)?.[0] ?? '';

const [device] = await _android.devices();
if (!device) throw new Error('Bağlı telefon ya da öykünücü yok');
device.setDefaultTimeout(60_000);
const results = [];
let page;

async function open() {
  sh('am', 'force-stop', PKG);
  sh('am', 'start', '-n', `${PKG}/.MainActivity`);
  // Yeniden açılınca eski sürecin penceresi listede bir süre daha durur: yeni sürecin kimliğiyle eşleştir
  const pid = await until('süreç', () => { try { return Number(sh('pidof', PKG).trim().split(' ')[0]); } catch { return 0; } });
  const view = await until('pencere', () => device.webViews().find((w) => w.pkg() === PKG && w.pid() === pid), 60_000);
  page = await limit(view.page(), 60_000, 'pencereye bağlanma');
  page.setDefaultTimeout(30_000);
  await page.waitForSelector('#root *');
}
/** Uygulamanın ve sayfayı çizen WebView sürecinin belleği (PSS, MB); süreç yoksa null */
function memory() {
  const pss = (name) => {
    try {
      const m = sh(`dumpsys meminfo ${name}`).match(/TOTAL PSS:\s+(\d+)/)?.[1];
      return m ? Math.round(m / 1024) : null;
    } catch {
      return null;
    }
  };
  const view = sh('ps -A -o PID,NAME').split('\n').filter((l) => /webview.*sandboxed_process/.test(l)).map((l) => l.trim().split(/\s+/)[0]);
  return { uygulama: pss(PKG), sayfa: view.map(pss), bos: Math.round(sh('cat /proc/meminfo').match(/MemAvailable:\s+(\d+)/)[1] / 1024) };
}
/** Askıda kalan adım bütün denemeyi durdurmasın */
const limit = (p, ms, what) => Promise.race([p, wait(ms).then(() => { throw new Error(`${what}: ${ms / 1000} sn içinde bitmedi`); })]);
/** Sayfayı çizen süreç kaç kez kapandı (WebView kendi günlüğüne yazar) */
const gone = () => execFileSync('adb', ['logcat', '-d', '-s', 'chromium:E'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('Renderer process').length - 1;
let known = 0;
async function step(name, fn, ms = 180_000, expected = 0) {
  const t = Date.now();
  let r;
  try {
    r = { ad: name, sonuc: 'geçti', bilgi: (await limit(fn(), ms, 'adım')) ?? undefined };
  } catch (e) {
    r = { ad: name, sonuc: 'KALDI', bilgi: String(e?.message ?? e).split('\n').slice(0, 6).join(' | ') };
  }
  // Adım geçmiş görünse de süreç habersiz kapandıysa başarısızdır (1.6.0'da böyle iki kapanma gözden kaçmıştı)
  const n = gone() - known;
  known += n;
  if (n !== expected) r = { ...r, sonuc: 'KALDI', bilgi: `sayfa süreci ${n} kez kapandı (beklenen ${expected}); ${r.bilgi ?? ''}` };
  r.sn = +((Date.now() - t) / 1000).toFixed(1);
  r.bellek = memory();
  results.push(r);
  console.log(`${r.sonuc.padEnd(6)} ${name} (${r.sn} sn)${r.bilgi ? `: ${r.bilgi}` : ''}`);
  try {
    writeFileSync(join(out, `${String(results.length).padStart(2, '0')}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26, timeout: 30_000 }));
  } catch {
    /* görüntü alınamadı; adımın sonucu değişmez */
  }
  // Bir kapanma sonraki adımları da düşürmesin; adım yine başarısız sayılır
  if (n && !expected) await open().catch((e) => console.log('yeniden açılamadı:', e.message));
}
function shot(name) {
  writeFileSync(join(out, `${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26, timeout: 30_000 }));
}
/** Öndeki uygulamanın ekran ağacı (uiautomator); başka uygulamanın düğmesine basmak için */
function screen() {
  sh('uiautomator', 'dump', '/sdcard/ekran.xml');
  return sh('cat', '/sdcard/ekran.xml');
}
function tapOn(pattern) {
  const node = screen().split('<node').find((n) => pattern.test(n));
  const b = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)?.slice(1).map(Number);
  if (!b) return false;
  sh('input', 'tap', String((b[0] + b[2]) >> 1), String((b[1] + b[3]) >> 1));
  return true;
}
const LEAVE = 'Kaydetmeden çık';
/** Kaydedilmemiş öğün varken uygulama çıkışı sorar; soru çıkarsa kişi gibi onaylanır */
async function go(hash) {
  await page.evaluate((h) => void (location.hash = h), hash);
  const yes = page.getByRole('button', { name: LEAVE });
  if (await yes.waitFor({ timeout: 1500 }).then(() => true, () => false)) await yes.click();
  await page.waitForFunction((h) => location.hash === h && !document.querySelector('dialog[open]'), hash);
}
/** Başka uygulama (kamera, dosya seçici, paylaşım) öne geldi mi; geldiyse geri dön */
async function opens(what, pattern) {
  const a = await until(what, () => (pattern.test(top()) ? top() : ''), 20_000);
  return a.match(/[\w.]+\/[\w.$]+/)?.[0];
}
async function back() {
  for (let i = 0; i < 4 && !top().includes(PKG); i++) {
    sh('input', 'keyevent', '4');
    await wait(1200);
  }
  if (!top().includes(PKG)) sh('am', 'start', '-n', `${PKG}/.MainActivity`);
}

console.log('cihaz', device.model(), 'Android', sh('getprop', 'ro.build.version.release').trim(), 'WebView', sh('dumpsys webviewupdate').match(/Current WebView package[^\n]*/)?.[0]);
sh('pm', 'clear', PKG);
sh('pm', 'grant', PKG, 'android.permission.CAMERA');
sh('pm', 'grant', PKG, 'android.permission.POST_NOTIFICATIONS');

await step('Uygulama açılıyor, Türkçe ekran geliyor', async () => {
  await open();
  // Öykünücü İngilizce: dili kaydedip sayfayı yenile. Süreci hemen öldürmek localStorage'ı diske yazılmadan siler.
  await page.evaluate(() => localStorage.setItem('tabak-dil', 'tr'));
  await page.reload();
  await page.getByRole('button', { name: 'Profilsiz başla' }).waitFor();
  await wait(8000); // sonraki adımlar uygulamayı kapatıyor; dil diske yazılsın
  return `${await page.evaluate(() => `${innerWidth}x${innerHeight}`)} ${page.url()}`;
});
await step('Öğün kaydı', async () => {
  await page.getByRole('button', { name: 'Profilsiz başla' }).click();
  await page.locator('.add-next a').click();
  await page.getByLabel('Yemek ara').fill('mercimek corbasi');
  await page.getByRole('button', { name: /Mercimek çorbası/ }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Öğüne ekle', exact: true }).click();
  await page.locator('.savebar button').last().click();
  await page.locator('a.list-row:not(.suggestion)', { hasText: 'Mercimek çorbası' }).waitFor();
});
await step('Kayıt, uygulama kapatılıp internet kesilince de duruyor', async () => {
  sh('svc', 'wifi', 'disable');
  sh('svc', 'data', 'disable');
  try {
    await open();
    await page.locator('a.list-row:not(.suggestion)', { hasText: 'Mercimek çorbası' }).waitFor();
  } finally {
    sh('svc', 'wifi', 'enable');
    sh('svc', 'data', 'enable');
  }
  return page.evaluate(async () => `kalıcı depolama: ${await navigator.storage.persisted()}, kota ${Math.round((await navigator.storage.estimate()).quota / 1e6)} MB`);
});
await step('Kamera düğmesi telefonun kamerasını açıyor, çekilen fotoğraf öğüne geliyor', async () => {
  await go('#/ekle');
  await page.locator('input[name="photo-camera"]').waitFor({ state: 'attached' });
  // Gerçek dokunma: dosya seçici yalnız kişi dokununca açılır
  await page.locator('label:has(input[name="photo-camera"])').click();
  const app = await opens('kamera', /camera/i);
  await wait(4000);
  shot('kamera-1');
  // Kamera uygulamasının ilk açılış soruları (konum, ipucu) çekimi engelliyor
  for (let i = 0; i < 3 && /(NEXT|Next|OK|Allow|While using the app|Got it|GOT IT)"/.test(screen()); i++) {
    tapOn(/text="(NEXT|Next|OK|Allow|While using the app|Got it|GOT IT)"/);
    await wait(1500);
  }
  if (!tapOn(/resource-id="[^"]*:id\/shutter_button"/)) sh('input', 'keyevent', '27');
  await wait(4000);
  shot('kamera-2');
  tapOn(/resource-id="[^"]*:id\/(done_button|btn_done|confirm_button)"/) || tapOn(/content-desc="(Done|OK|Bitti)"/);
  await wait(3000);
  shot('kamera-3');
  await until('uygulamaya dönüş', () => top().includes(PKG), 15_000).catch(back);
  await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).waitFor({ timeout: 15_000 });
  return app;
});
await step('Geri tuşu kaydedilmemiş öğünü kapatmıyor, soruyor', async () => {
  sh('input', 'keyevent', '4');
  await page.getByRole('button', { name: LEAVE }).waitFor({ timeout: 10_000 });
  sh('input', 'keyevent', '4'); // ikinci basış yalnız soruyu kapatır
  await page.getByRole('button', { name: LEAVE }).waitFor({ state: 'detached', timeout: 10_000 });
  await wait(500); // pencerenin kapanış olayı da bitsin; hemen ardından yeni soru açılırsa onu da kapatıyor
  await page.getByRole('button', { name: 'Fotoğrafı kaldır' }).waitFor();
  if (!top().includes(PKG)) throw new Error('uygulama kapandı');
});
await step('Galeri düğmesi fotoğraf seçiciyi açıyor', async () => {
  await go('#/');
  await go('#/ekle?ogun=ogle');
  await page.locator('label:has(input[name="photo-gallery"])').click();
  const app = await opens('seçici', /photopicker|documentsui|providers\.media|gallery|chooser|resolver/i);
  await back();
  return app;
});
await step('Barkod ekranında kamera görüntüsü geliyor', async () => {
  await go('#/');
  await go('#/ekle');
  await page.getByRole('button', { name: 'Barkod', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0);
  await wait(2500); // tarayıcı (WASM) yüklensin, birkaç kare incelensin
  const info = await page.evaluate(() => `${document.querySelector('video').videoWidth}x${document.querySelector('video').videoHeight}`);
  await page.keyboard.press('Escape');
  return info;
});
await step('Fotoğraf modeli paketten yükleniyor ve çalışıyor', async () => {
  await go('#/ayarlar/gorsel');
  await page.getByRole('button', { name: 'Aç', exact: true }).click();
  await page.getByRole('button', { name: 'Yapay zekâyı kapat' }).waitFor({ timeout: 180_000 });
  // Sentetik görüntü: sonuç doğruluğu değil, modelin çalışması denenir
  const plate = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#caa57a"/><circle cx="400" cy="300" r="240" fill="#f4f4f2"/><circle cx="400" cy="300" r="150" fill="#c8561e"/></svg>')).jpeg().toBuffer();
  await go('#/ekle?ogun=ara');
  await page.locator('input[name="photo-gallery"]').setInputFiles({ name: 'deneme.jpg', mimeType: 'image/jpeg', buffer: plate });
  const t = Date.now();
  const busy = page.getByText('Fotoğraf inceleniyor…');
  await busy.waitFor();
  await busy.waitFor({ state: 'detached', timeout: 180_000 });
  if (await page.getByText(/incelenemedi|yüklenemedi/).count()) throw new Error('inceleme hatası');
  return `inceleme ${((Date.now() - t) / 1000).toFixed(1)} sn (öykünücü; telefon hızı değildir)`;
}, 420_000);
await step('Hatırlatıcı bildirimi saatinde geliyor', async () => {
  await go('#/ayarlar/hatirlatici');
  const now = sh('date', '+%H:%M:%S').trim().split(':').map(Number);
  const at = new Date(2000, 0, 1, now[0], now[1] + (now[2] > 30 ? 2 : 1));
  const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  await page.locator('input[type="time"]').first().fill(time);
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await page.getByText(/hatırlatıcı kuruldu/).waitFor();
  const alarms = sh('dumpsys alarm').split('\n').filter((l) => l.includes(PKG) && /RTC|tag=/.test(l)).length;
  sh('input', 'keyevent', '3'); // uygulama arka plandayken gelmeli
  const n = await until('bildirim', () => sh('dumpsys', 'notification', '--noredact').match(/android\.title=String \((Yemilo:[^)]*)\)/)?.[1], 240_000);
  sh('am', 'start', '-n', `${PKG}/.MainActivity`);
  return `${time} için "${n}", kurulu alarm satırı ${alarms}`;
}, 330_000);
await step('Health Connect’ten kilo: izin ekranı açılıyor, izin yoksa veri uydurulmuyor', async () => {
  await go('#/kilo');
  await page.getByText('Kilo kayıtlarını içe aktar').click();
  await page.getByRole('button', { name: 'Sağlık uygulamasından al' }).click();
  const app = await opens('izin ekranı', /healthconnect|health\.connect|permission/i);
  await wait(1500);
  await back();
  await page.getByText('Sağlık uygulamasına ulaşılamadı. İzni telefonun ayarlarından açın.').waitFor();
  // İzin verilince sorgu çalışmalı; öykünücüde kayıt olmadığı için boş dönmesi beklenir
  sh('pm', 'grant', PKG, 'android.permission.health.READ_WEIGHT');
  await open();
  await go('#/kilo');
  await page.getByText('Kilo kayıtlarını içe aktar').click();
  await page.getByRole('button', { name: 'Sağlık uygulamasından al' }).click();
  await wait(3000);
  if (!top().includes(PKG)) await back(); // geçmiş izni ayrıca sorulabilir
  await page.getByText('Kilo kaydı bulunamadı.').waitFor();
  return app;
});
await step('Yedek dosyası paylaşım menüsüne veriliyor', async () => {
  await go('#/ayarlar/yedek');
  await page.getByRole('button', { name: 'Yedeği indir' }).click();
  const app = await opens('paylaşım menüsü', /chooser|resolver|intentresolver/i);
  await back();
  return app;
});
await step('Sayfa süreci kapanırsa uygulama kendini toparlıyor, kayıt duruyor', async () => {
  await go('#/');
  const pid = sh('pidof', PKG).trim();
  const old = page;
  const context = page.context();
  const cdp = await context.newCDPSession(page);
  cdp.send('Page.crash').catch(() => undefined); // bilerek çökert; yanıt gelmez
  page = await until('yeni sayfa', () => context.pages().find((p) => p !== old && !p.isClosed()), 40_000);
  page.setDefaultTimeout(30_000);
  await page.locator('a.list-row:not(.suggestion)', { hasText: 'Mercimek çorbası' }).waitFor();
  if (sh('pidof', PKG).trim() !== pid) throw new Error('uygulama kapanıp yeniden açıldı');
  if (!top().includes(PKG)) throw new Error('uygulama önde değil');
  return 'aynı uygulama süreci, kayıt ekranda';
}, 120_000, 1);
await step('Çökme yok', async () => {
  const log = execFileSync('adb', ['logcat', '-d', '-s', 'AndroidRuntime:E', 'chromium:E', 'Capacitor/Console:E'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  writeFileSync(join(out, 'logcat.txt'), log);
  if (/FATAL EXCEPTION[\s\S]{0,300}yemilo/.test(log)) throw new Error(log.match(/FATAL EXCEPTION[\s\S]{0,400}/)[0]);
  // Yerel (C++) çökmeler Java günlüğünde görünmez; sistem onları am_crash olayıyla yazar
  const crash = execFileSync('adb', ['logcat', '-d', '-b', 'all'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').find((l) => l.includes('am_crash') && l.includes(PKG));
  if (crash) throw new Error(crash);
});

// Süreç kapanırsa nedeni (bellek, çökme, sistem) buradan okunur; öykünücüde yalnız sentetik veri vardır
writeFileSync(join(out, 'sistem.txt'), execFileSync('adb', ['logcat', '-d', '-b', 'all'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').filter((l) => /am_|lmk|lowmemory|libc|DEBUG|yemilo|webview|chromium|sandboxed|ActivityManager|FATAL|oom/i.test(l)).join('\n'));
writeFileSync(join(out, 'sonuc.json'), JSON.stringify({ cihaz: device.model(), android: sh('getprop', 'ro.build.version.release').trim(), sonuclar: results }, null, 1));
await limit(device.close(), 10_000, 'kapanış').catch(() => undefined);
const failed = results.filter((r) => r.sonuc !== 'geçti').length;
console.log(`${results.length - failed}/${results.length} adım geçti`);
process.exit(failed ? 1 : 0);
