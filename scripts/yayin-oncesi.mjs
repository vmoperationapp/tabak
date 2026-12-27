/**
 * `npm run deploy:site` bununla başlar ve biter; denenmemiş ya da kaydedilmemiş kod ziftbase.com/yemilo adresine gitmesin.
 *   node scripts/yayin-oncesi.mjs        çalışma klasörü temiz mi, birim ve tarayıcı testleri geçiyor mu
 *   node scripts/yayin-oncesi.mjs canli  yayından sonra aynı tarayıcı testleri canlı adreste
 */
import { execFileSync } from 'node:child_process';

const run = (args, env = {}) => execFileSync(process.execPath, args, { stdio: 'inherit', env: { ...process.env, ...env } });
const stop = (why) => {
  console.error(`Yayın durdu: ${why}`);
  process.exit(1);
};
const clean = (why) => {
  const left = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim();
  if (left) stop(`${why}\n${left}`);
};
const PLAYWRIGHT = 'node_modules/@playwright/test/cli.js';

try {
  if (process.argv[2] === 'canli') run([PLAYWRIGHT, 'test'], { YEMILO_URL: 'https://ziftbase.com/yemilo/' });
  else {
    clean('kaydedilmemiş değişiklik var, önce commit edin.');
    run(['node_modules/vitest/vitest.mjs', 'run']);
    // Açık kalmış bir adres, yeni derleme yerine başka siteyi sınatırdı
    run([PLAYWRIGHT, 'test'], { YEMILO_URL: undefined });
    clean('testler sürerken dosyalar değişti, sınanan kod yayınlanacak kod değil.');
  }
} catch {
  stop(process.argv[2] === 'canli' ? 'canlı test geçmedi; site YAYINDA, sonucu inceleyin.' : 'test geçmedi.');
}
