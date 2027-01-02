import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { fill, sampleData } from '../../scripts/ornek-veri.mjs';

// Taşıma testlerinin ortak parçaları: eski ve yeni adres aynı tarayıcıda, ağa çıkılmadan açılır. Kayıtlar sentetiktir.
export const OLD = 'https://vmoperationapp.github.io/tabak/';
export const NEW = 'https://ziftbase.com/yemilo/';
// Windows'taki WebKit derlemesi satır başına ~15 ms yazar; yüzlerce kayıt bu yüzden birkaç saniye sürer
export const SLOW = { timeout: 25_000 };
/** Sınanan derleme: yayın klasörü sınanıyorsa o, yoksa Playwright'ın az önce derlediği */
const BUILD = process.env.YEMILO_URL ? 'dist-site/yemilo' : 'dist';
/** Canlı site sınanıyorsa iki adres de gerçekten ağdan açılır; yalnız uydurma site ve dışarı istekler yakalanır */
const LIVE = !!process.env.YEMILO_URL?.startsWith('https://');
/** Bu bilgisayardaki sunucu sınanıyorsa iki adres de ondan açılır */
const LOCAL = process.env.YEMILO_URL?.startsWith('http://localhost') ? process.env.YEMILO_URL : undefined;
export const PHOTO = readFileSync('public/yemek/kuru-fasulye.webp').toString('base64');

/** Sunucular verilirse eski ve yeni adres ayrı sürümlerden açılır (iki sürümün birbiriyle konuşması için) */
export async function serve(context: BrowserContext, servers: { old?: string; fresh?: string } = {}) {
  const outside: string[] = [];
  // Geliştirme sunucusunun sayfası canlı adrese bağlanmaya çalışmasın
  if (LOCAL) await context.routeWebSocket(/.*/, () => {});
  await context.route(/^https?:\/\/(?!localhost)/, async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/(tabak|yemilo)\//, '/');
    const file = join(BUILD, decodeURIComponent(path).replace(/\/$/, '/index.html'));
    if (url.host === 'baska.example') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' });
    if (!['vmoperationapp.github.io', 'ziftbase.com'].includes(url.host)) outside.push(url.href);
    else if (LIVE) return route.continue();
    else {
      const server = (url.host === 'ziftbase.com' ? servers.fresh : servers.old) ?? LOCAL;
      if (server) {
        const href = new URL(path.slice(1) + url.search, server).href;
        // Yerel sunucuya giden istek arada kopabiliyor; bir kez yinelenmezse sayfa "dosya yok" sanıp boş kalır
        const r = await context.request.get(href).catch(() => context.request.get(href)).catch(() => null);
        if (r) return route.fulfill({ response: r }).catch(() => {});
      } else if (existsSync(file) && statSync(file).isFile()) return route.fulfill({ path: file });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  return outside;
}

/** Bütün tabloların satırları; fotoğraflar bayt bayt, alan sırası önemsiz */
export const dump = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open('tabak');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    const names = ['profile', 'meals', 'photos', 'water', 'dayNotes', 'weights', 'foods', 'favorites', 'plans', 'shopping'];
    const tx = db.transaction(names);
    const all: Record<string, string[]> = {};
    for (const n of names) {
      const rows = await new Promise<unknown[]>((ok) => {
        const r = tx.objectStore(n).getAll();
        r.onsuccess = () => ok(r.result);
      });
      all[n] = rows.map((row) => JSON.stringify(row, (_, v) => (v instanceof ArrayBuffer ? [...new Uint8Array(v)].join() : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)));
    }
    db.close();
    return all;
  });

/** Örnek kayıtlarla dolu eski adres */
export async function oldSite(page: Page, change?: (data: Record<string, unknown[]>) => void) {
  await page.goto(OLD);
  await expect(page.getByText('Tabak artık Yemilo. Yeni adresi')).toBeVisible(SLOW);
  const data = sampleData(true) as Record<string, unknown[]>;
  data.dayNotes = [{ date: '2026-10-13', bloating: 'hafif', text: 'Akşam yürüyüşü yaptım.', updatedAt: 1 }];
  data.shopping = [{ id: 's1', name: 'Mercimek', aisle: 'Kuru gıda', source: 'manual', done: true, createdAt: 1 }];
  data.settings.push({ key: 'reminders', value: { meals: { ogle: '12:45' }, water: ['10:00'] } }, { key: 'visionEnabled', value: true });
  change?.(data);
  await fill(page, data, PHOTO);
  await page.evaluate(() => localStorage.setItem('tabak-tema', 'dark'));
  await page.reload();
  await expect(page.getByText('Kayıtlarınızı yeni adrese taşıyın')).toBeVisible(SLOW);
}
