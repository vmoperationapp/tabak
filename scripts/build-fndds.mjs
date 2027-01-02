// USDA FNDDS'in tamamını (yenmeye hazır yemekler) uygulamanın içinde aranabilir küçük bir dosyaya çevirir: src/data/fndds.json
// Bebek maması, hazır mama ve anne sütü alınmaz; src/data/usda.json içinde Türkçe adıyla bulunanlar tekrar yazılmaz.
// Veri kamu malıdır (CC0). Kaynak: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip
// Kullanım: node scripts/build-fndds.mjs <surveyDownload.json>
import { readFile, writeFile } from 'node:fs/promises';
import { ingredientsOf, MEAT, porkOf, SEA, stated } from './usda-diet.mjs';

const survey = JSON.parse(await readFile(process.argv[2], 'utf8')).SurveyFoods;
const own = new Set(JSON.parse(await readFile('src/data/usda.json', 'utf8')).foods.map((f) => f.fdcId));
const byCode = new Map(survey.map((f) => [String(f.foodCode), f]));
const ingredients = ingredientsOf(byCode);
const isPork = porkOf(byCode);
// Sıra src/lib/types.ts MICRO_KEYS ile aynıdır: [USDA besin numarası, ondalık]
const MICROS = [['291', 1], ['606', 1], ['307', 0], ['306', 0], ['301', 0], ['303', 2], ['304', 0], ['309', 2], ['320', 0], ['401', 1], ['328', 1], ['323', 2], ['418', 2], ['435', 0]];
const LABELS = [
  [/^cup( \(8 fl oz\)|, NFS)?$/, 'su bardağı (240 ml)'], [/^tablespoon$/, 'yemek kaşığı'], [/^teaspoon$/, 'çay kaşığı'], [/^fl oz( \(.*\))?$/, 'fl oz (30 ml)'],
  [/^(slice|slice, NFS|slice, any size|regular slice|medium slice|medium or regular slice)$/, 'dilim'], [/^large or thick slice$/, 'kalın dilim'], [/^small or thin(\/very thin)? slice$/, 'ince dilim'],
  [/^(piece|piece, NFS|piece\/slice, any size|item, any size)$/, 'parça'], [/^small$/, 'küçük boy'], [/^(medium|regular|small\/regular)$/, 'orta boy'], [/^large$/, 'büyük boy'], [/^egg$/, 'yumurta'],
  [/^(sandwich|sandwich, any size|regular sandwich)$/, 'sandviç'], [/^large sandwich$/, 'büyük sandviç'], [/^can( \(.*\))?$/, 'kutu'], [/^(bar)$/, 'bar'], [/^(package|packet|pouch)$/, 'paket'], [/^patty$/, 'köfte'],
  [/^(small\/regular|small) fillet$/, 'küçük fileto'], [/^large fillet$/, 'büyük fileto'], [/^whole$/, 'bütün'], [/^steak$/, 'biftek'], [/^(cookie|cracker|chip|nut|stick)$/, 'adet'],
];
const SKIP = /^(Human milk|Baby |Formula)/;
const r = (v, d) => (typeof v === 'number' ? Number(v.toFixed(d)) : null);

const foods = [];
let skipped = 0;
for (const f of survey) {
  if (SKIP.test(f.wweiaFoodCategory?.wweiaFoodCategoryDescription ?? '') || own.has(f.fdcId)) {
    skipped++;
    continue;
  }
  const at = (no) => f.foodNutrients.find((n) => n.nutrient.number === no)?.amount;
  const [kcal, protein, carb, fat, fiber] = ['208', '203', '205', '204', '291'].map(at);
  if ([kcal, protein, carb, fat, fiber].some((v) => typeof v !== 'number')) throw new Error(`Eksik değer: ${f.description}`);
  const portions = [...f.foodPortions].sort((a, b) => a.sequenceNumber - b.sequenceNumber)
    .filter((p) => p.gramWeight > 0 && /^1 /.test(p.portionDescription) && !/cubic inch|surface inch|yields|^1 oz\b/.test(p.portionDescription))
    .slice(0, 4).map((p) => {
      const en = p.portionDescription.slice(2);
      const tr = LABELS.find(([re]) => re.test(en))?.[1];
      return tr ? [en, p.gramWeight, tr] : [en, p.gramWeight];
    });
  const list = [f.description, ...ingredients(f)].map(stated);
  // Yalnız kaynakta görünen et ve balık yazılır; görünmemesi "yok" demek değildir, o yemekler bilinmiyor kalır
  const diet = list.some((x) => MEAT.test(x)) ? 1 : list.some((x) => SEA.test(x)) ? 2 : 0;
  foods.push([f.fdcId, f.description, r(kcal, 0), r(protein, 1), r(Math.max(0, carb - fiber), 1), r(fat, 1), MICROS.map(([no, d]) => r(at(no), d)), portions, diet + (isPork(f) ? 4 : 0)]);
}
await writeFile('src/data/fndds.json', JSON.stringify({ release: '2024-10-31', foods }));
console.log(`${foods.length} yemek yazıldı, ${skipped} atlandı`);
