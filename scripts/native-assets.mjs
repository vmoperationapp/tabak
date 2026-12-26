// iOS ve Android projelerinin simge, açılış ekranı ve sürüm numarasını web uygulamasıyla aynı kaynaktan üretir:
// public/favicon.svg ve package.json. `npm run build:native` çalıştırır; elle değiştirilen simge bir sonraki derlemede ezilir.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const PETROL = '#0e4340';
const PAPER = '#fbf8ee';
const svg = readFileSync('public/favicon.svg', 'utf8');
const plate = Buffer.from(svg.replace(/<rect[^>]*\/>/, '')); // köşeli zemin olmadan yalnız tabak
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

/** Tabağı `size` karenin ortasına, `scale` oranında yerleştirir. */
async function icon(size, scale, background) {
  const inner = Math.round(size * scale);
  const img = await sharp(plate, { density: 300 }).resize(inner, inner).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: img }]).png();
}
const round = (size) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`);

const RES = 'android/app/src/main/res/';
for (const [d, px] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  const full = await (await icon(px, 1, PETROL)).toBuffer();
  await sharp(full).toFile(`${RES}mipmap-${d}/ic_launcher.png`);
  await sharp(full).composite([{ input: round(px), blend: 'dest-in' }]).toFile(`${RES}mipmap-${d}/ic_launcher_round.png`);
  // Uyarlanan simgede dış üçte bir kırpılabilir: tabak ortadaki güvenli alana sığar
  await (await icon(Math.round(px * 2.25), 0.62)).toFile(`${RES}mipmap-${d}/ic_launcher_foreground.png`);
}
writeFileSync(`${RES}values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${PETROL}</color>\n</resources>\n`);

const splash = async (w, h, file) => {
  const s = Math.round(Math.min(w, h) * 0.4);
  const img = await sharp(plate, { density: 300 }).resize(s, s).png().toBuffer();
  await sharp({ create: { width: w, height: h, channels: 3, background: PAPER } }).composite([{ input: img }]).png({ palette: true }).toFile(file);
};
for (const dir of readdirSync(RES).filter((d) => d.startsWith('drawable'))) {
  if (!readdirSync(RES + dir).includes('splash.png')) continue;
  const { width, height } = await sharp(`${RES}${dir}/splash.png`).metadata();
  const file = `${RES}${dir}/splash.png`;
  await splash(width, height, file);
}
const IOS = 'ios/App/App/Assets.xcassets/';
await sharp(await (await icon(1024, 1, PETROL)).toBuffer()).flatten({ background: PETROL }).toFile(`${IOS}AppIcon.appiconset/AppIcon-512@2x.png`);
for (const f of readdirSync(`${IOS}Splash.imageset`).filter((x) => x.endsWith('.png'))) await splash(2732, 2732, `${IOS}Splash.imageset/${f}`);

const project = 'ios/App/App.xcodeproj/project.pbxproj';
writeFileSync(project, readFileSync(project, 'utf8').replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`));
console.log(`Simge, açılış ekranı ve sürüm (${version}) native projelere yazıldı`);
