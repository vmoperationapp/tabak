/**
 * ziftbase.com/yemilo için yayın klasörü: dist-site/yemilo/. Cloudflare dosyayı adresin tamamıyla aradığı için uygulama aynı adlı alt
 * klasörde durur; ana sayfaya ve Zift Base'in öteki projelerine ait hiçbir dosya burada yoktur (docs/yemilo-gecisi.md).
 *   npm run build:site
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { siteHeaders } from './site-headers.mjs';

const OUT = 'dist-site';
const APP = join(OUT, 'yemilo');
rmSync(OUT, { recursive: true, force: true });
const env = { ...process.env, BASE_PATH: '/yemilo/' };
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit', env });
run('scripts/copy-ort.mjs');
run('scripts/build-licenses.mjs');
run('node_modules/typescript/bin/tsc', '-b');
run('node_modules/vite/bin/vite.js', 'build', '--outDir', APP);
run('scripts/check-bundle.mjs', APP);
const html = readFileSync(join(APP, 'index.html'), 'utf8');
writeFileSync(join(OUT, '_headers'), siteHeaders(readFileSync('site/_headers', 'utf8'), html));
for (const f of ['404.html', 'sitemap.xml']) copyFileSync(`site/${f}`, join(APP, f));

// Ücretsiz Cloudflare planının sınırları: dosya başına 25 MiB, 20.000 dosya
const files = readdirSync(OUT, { recursive: true }).map((f) => join(OUT, f)).filter((f) => statSync(f).isFile());
const big = files.filter((f) => statSync(f).size > 25 * 1024 * 1024);
const wrong = [...html.matchAll(/(?:src|href)="(\/[^"]*)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('/yemilo/'));
if (big.length || wrong.length || !existsSync(join(APP, 'sw.js'))) throw new Error(`Yayın klasörü bozuk: ${JSON.stringify({ big, wrong })}`);
console.log(`${OUT}: ${files.length} dosya, ${(files.reduce((n, f) => n + statSync(f).size, 0) / 1048576).toFixed(0)} MB`);
