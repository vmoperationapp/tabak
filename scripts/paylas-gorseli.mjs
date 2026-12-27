/** Bağlantı paylaşılınca görünen kart (public/paylas.jpg, 1200×630). Yalnız CC0 ve kamu malı fotoğraflar kullanılır. */
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const uri = (f, type) => `data:${type};base64,${readFileSync(f).toString('base64')}`;
const PLATES = [['dolma-biber', 930, 300, 400], ['kuru-fasulye', 1150, 90, 250], ['mucver', 1150, 530, 230], ['sekerpare', 690, 80, 200], ['cig-kofte', 690, 555, 210]];
const svg = readFileSync('public/favicon.svg', 'utf8').replace(/<rect[^>]*\/>/, '');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
@font-face{font-family:YS;src:url(${uri('node_modules/@fontsource/young-serif/files/young-serif-latin-400-normal.woff2', 'font/woff2')});unicode-range:U+0000-00FF}
@font-face{font-family:YS;src:url(${uri('node_modules/@fontsource/young-serif/files/young-serif-latin-ext-400-normal.woff2', 'font/woff2')});unicode-range:U+0100-02FF}
body{margin:0;width:1200px;height:630px;overflow:hidden;background:#204b40;color:#f7f3e8;font-family:YS}
i{position:absolute;translate:-50% -50%;border-radius:50%;background:#183a31;padding:9px}i img{display:block;width:100%;height:100%;object-fit:cover;border-radius:50%}
.b{position:absolute;left:72px;top:176px;display:flex;align-items:center;gap:22px;font-size:104px;line-height:1}.b svg{width:128px;margin:-14px}
p{position:absolute;left:72px;top:330px;margin:0;font-size:46px;line-height:1.18;width:470px;color:#dde7d2}</style>
${PLATES.map(([id, x, y, d]) => `<i style="left:${x}px;top:${y}px;width:${d}px;height:${d}px"><img src="${uri(existsSync(`public/yemek/b/${id}.webp`) ? `public/yemek/b/${id}.webp` : `public/yemek/${id}.webp`, 'image/webp')}"></i>`).join('')}
<div class="b">${svg}Yemilo</div><p>Öğün, su ve kilo günlüğünüz</p>`);
await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
await page.screenshot({ path: 'public/paylas.jpg', type: 'jpeg', quality: 86 });
await browser.close();
