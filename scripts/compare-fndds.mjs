/**
 * Türk kataloğunu USDA'nın hazır yemek kayıtlarıyla (FNDDS) karşılaştırır → docs/katalog-usda.json
 * FNDDS kayıtları kendi tarifleriyle hesaplanmıştır; bizim tariflerden bağımsızdır, ama ABD'deki hâlini anlatır.
 * Çalıştırma: node --no-warnings scripts/compare-fndds.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { CATALOG } from '../src/data/catalog.ts';

const PAIRS = {
  baklava: 'Baklava', humus: 'Hummus, plain', sarma: 'Grape leaves stuffed with rice', 'etli-sarma': 'Stuffed grape leaves with beef and rice', 'dolma-biber': 'Stuffed pepper, with rice and meat',
  sutlac: 'Pudding, rice', cacik: 'Tzatziki dip', 'mercimek-corbasi': 'Soup, lentil', 'tavuk-izgara': 'Chicken breast, baked, broiled, or roasted, skin not eaten, from raw', 'patates-kizartmasi': 'Potato, french fries, from fresh, fried',
  'yumurta-haslama': 'Egg, whole, boiled or poached', 'pirinc-pilavi': 'Rice, white, cooked, fat added, NS as to fat type', 'bulgur-pilavi': 'Bulgur, fat added', makarna: 'Pasta, cooked', 'taze-fasulye': 'Green beans, fresh, cooked with oil',
  'beyaz-peynir': 'Cheese, Feta', yogurt: 'Yogurt, whole milk, plain', ceviz: 'Walnuts, excluding honey roasted', musakka: 'Eggplant and meat casserole', nohut: 'Chickpeas, from dried, fat added', 'kuru-fasulye': 'White beans, from dried, fat added',
};
const rows = JSON.parse(readFileSync('src/data/fndds.json', 'utf8')).foods;
const byId = new Map(CATALOG.map((f) => [f.id, f]));
const out = [];
for (const [id, name] of Object.entries(PAIRS)) {
  const c = byId.get(id);
  const u = rows.find((r) => r[1] === name);
  if (!c || !u) {
    console.log('bulunamadı', id, c ? '' : '(katalog)', u ? '' : `(USDA: ${name})`);
    continue;
  }
  out.push({ id, ad: c.name, usda: name, fdcId: u[0], katalog: [c.per100.kcal, c.per100.protein, c.per100.carb, c.per100.fat], usdaDeger: u.slice(2, 6), kcalFark: Math.round((c.per100.kcal / u[2] - 1) * 100) });
}
writeFileSync('docs/katalog-usda.json', `${JSON.stringify({ not: '100 g başına [kcal, protein, karbonhidrat (lif hariç), yağ]. kcalFark: katalog USDA kaydına göre yüzde.', yemekler: out }, null, 1)}\n`);
const abs = out.map((x) => Math.abs(x.kcalFark)).sort((a, b) => a - b);
console.log(out.map((x) => `${x.id} ${x.katalog.join('/')} | ${x.usdaDeger.join('/')} | %${x.kcalFark}`).join('\n'));
console.log(out.length, 'yemek; ortanca mutlak fark %', abs[Math.floor(abs.length / 2)], '; ±%20 içinde', abs.filter((x) => x <= 20).length);
