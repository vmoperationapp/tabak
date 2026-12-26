// Vitamin-mineral ve lif değerlerini USDA kayıtlarından üretir: src/data/micros.json
//   - USDA yemekleri: FNDDS kaydından aynen.
//   - Katalogdaki tek malzemeli yiyecekler: aşağıdaki eşleme (SR Legacy / FNDDS).
//   - Katalogdaki ev yemekleri: src/data/recipes.ts tarifindeki malzemelerden hesap.
//   - Karşılığı olmayan yemek yazılmaz; uygulama onu "bilinmiyor" sayar, 0 saymaz.
// Aynı çalıştırma tariflerden hesaplanan kalori ve makroları katalogla karşılaştırıp docs/katalog-denetimi.json yazar.
//
// Veri kamu malıdır (CC0). Kaynak dosyalar depoya girmez:
// https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_json_2018-04.zip
// https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip
// Kullanım: node scripts/build-micros.mjs <sr_legacy.json> <surveyDownload.json>
import { readFile, writeFile } from 'node:fs/promises';
import { CATALOG_BY_ID } from '../src/data/catalog.ts';
import { INGREDIENT_BY_ID, INGREDIENTS } from '../src/data/ingredients.ts';
import { RECIPES } from '../src/data/recipes.ts';

const [srPath, fnddsPath] = process.argv.slice(2);
if (!srPath || !fnddsPath) throw new Error('Kullanım: node scripts/build-micros.mjs <sr_legacy.json> <surveyDownload.json>');

// Anahtar → USDA besin numarası, ondalık
const MICROS = {
  fiber: ['291', 1], satFat: ['606', 1], sodium: ['307', 0], potassium: ['306', 0], calcium: ['301', 0], iron: ['303', 2],
  magnesium: ['304', 0], zinc: ['309', 2], vitA: ['320', 0], vitC: ['401', 1], vitD: ['328', 1], vitE: ['323', 2], b12: ['418', 2], folate: ['435', 0],
};
const MACROS = { kcal: '208', protein: '203', carb: '205', fat: '204' };
// Pişirmede suya geçme ve ısı kaybı için sade varsayım (USDA kayıp tablolarının orta düzeyi)
const RETENTION = { vitC: 0.6, folate: 0.7 };
const RAW_DISHES = new Set(['coban-salatasi', 'cacik']);

// Tek malzemeli katalog yiyecekleri → SR Legacy numarası. Siyah zeytin yok: USDA'daki konserve zeytin
// Gemlik zeytininden çok daha az yağlı, aynı ürün değil.
const SIMPLE = {
  'beyaz-peynir': 1019, lor: 1037, 'yesil-zeytin': 9195, 'yumurta-haslama': 1129, 'sahanda-yumurta': 1128,
  'beyaz-ekmek': 18069, 'tam-bugday-ekmegi': 18075, yulaf: 8120, bal: 19296, recel: 19297, tahin: 12166, tereyagi: 1001,
  yogurt: 1116, sut: 1174, cay: 14355, 'turk-kahvesi': 14209, seker: 19335, 'portakal-suyu': 9206, makarna: 20421, 'patates-kizartmasi': 21138,
  domates: 11529, salatalik: 11205, elma: 9003, muz: 9040, portakal: 9200, mandalina: 9218, 'kuru-kayisi': 9032, ceviz: 12155, findik: 12120,
  zeytinyagi: 4053, 'aycicek-yagi': 4506, salca: 11546, ketcap: 11935, mayonez: 4025,
};

const [sr, survey] = await Promise.all([srPath, fnddsPath].map(async (p) => JSON.parse(await readFile(p, 'utf8'))));
const srBy = new Map((sr.SRLegacyFoods ?? []).map((f) => [String(f.ndbNumber), f]));
const fnBy = new Map([...survey.SurveyFoods, ...(sr.SRLegacyFoods ?? [])].map((f) => [f.fdcId, f]));
const amount = (f, no) => f.foodNutrients.find((n) => String(n.nutrient.number) === no)?.amount;
const problems = [];

function read(f, map) {
  return Object.fromEntries(Object.entries(map).map(([k, v]) => [k, amount(f, Array.isArray(v) ? v[0] : v)]));
}
function srFood(no, who) {
  const f = srBy.get(String(no));
  if (!f) problems.push(`${who}: SR Legacy ${no} yok`);
  return f;
}
const round = (k, v) => (typeof v === 'number' ? Number(v.toFixed(MICROS[k][1])) : null);

const foods = {};
/** Tek malzemeliler: katalog değeri ile USDA kaydı yan yana (bağımsız karşılaştırma) */
const simple = [];
const put = (id, v) => (foods[id] = Object.keys(MICROS).map((k) => round(k, v[k])));

const usda = JSON.parse(await readFile('src/data/usda.json', 'utf8'));
for (const f of usda.foods) {
  const rec = fnBy.get(f.fdcId);
  if (!rec) problems.push(`${f.id}: USDA ${f.fdcId} yok`);
  else put(f.id, read(rec, MICROS));
}
for (const [id, no] of Object.entries(SIMPLE)) {
  if (!CATALOG_BY_ID.has(id)) problems.push(`${id}: katalogda yok`);
  const f = srFood(no, id);
  if (!f) continue;
  put(id, read(f, MICROS));
  const m = read(f, MACROS);
  simple.push({
    id,
    usda: { kcal: Math.round(m.kcal), protein: +m.protein.toFixed(1), carb: +Math.max(0, m.carb - (amount(f, '291') ?? 0)).toFixed(1), fat: +m.fat.toFixed(1) },
    catalog: CATALOG_BY_ID.get(id).per100,
  });
}

// Tariflerde kullanılan çiğ malzemeler: makrolar (karbonhidrat lif hariç) ve mikrolar
const ingredients = {};
for (const ing of INGREDIENTS) {
  const f = srFood(ing.ndb, ing.id);
  if (!f) continue;
  const m = read(f, MACROS);
  const v = read(f, MICROS);
  ingredients[ing.id] = [
    Math.round(m.kcal), +m.protein.toFixed(1), +Math.max(0, m.carb - (v.fiber ?? 0)).toFixed(1), +m.fat.toFixed(1),
    ...Object.keys(MICROS).map((k) => round(k, v[k])),
  ];
}

const check = [];
for (const r of RECIPES) {
  const food = CATALOG_BY_ID.get(r.foodId);
  if (!food) {
    problems.push(`${r.foodId}: katalogda yok`);
    continue;
  }
  const total = {};
  const missing = {};
  const rawWeight = r.ingredients.reduce((s, [, g]) => s + g, 0);
  for (const [id, grams] of r.ingredients) {
    const ing = INGREDIENT_BY_ID.get(id);
    if (!ing) {
      problems.push(`${r.foodId}: malzeme yok: ${id}`);
      continue;
    }
    const f = srFood(ing.ndb, `${r.foodId}/${id}`);
    if (!f) continue;
    for (const [k, v] of Object.entries({ ...read(f, MACROS), ...read(f, MICROS) })) {
      if (typeof v === 'number') total[k] = (total[k] ?? 0) + (v * grams) / 100;
      else missing[k] = (missing[k] ?? 0) + grams;
    }
  }
  const per100 = Object.fromEntries(Object.entries(total).map(([k, v]) => [k, (v / r.yieldGrams) * 100]));
  // Değeri eksik malzemeler ağırlığın %5'ini geçiyorsa o besin bilinmiyor sayılır
  for (const k of Object.keys(MICROS)) if ((missing[k] ?? 0) / rawWeight > 0.05) delete per100[k];
  if (!RAW_DISHES.has(r.foodId)) for (const [k, v] of Object.entries(RETENTION)) if (per100[k] !== undefined) per100[k] *= v;
  put(r.foodId, per100);
  check.push({
    id: r.foodId,
    // Katalogla aynı tanım: karbonhidrat lif hariç
    recipe: { kcal: Math.round(per100.kcal), protein: +per100.protein.toFixed(1), carb: +(per100.carb - (per100.fiber ?? 0)).toFixed(1), fat: +per100.fat.toFixed(1) },
    catalog: food.per100,
  });
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const rows = (o) => Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
await writeFile('src/data/micros.json', `{\n "source": "USDA FoodData Central: SR Legacy 2018-04, FNDDS 2024-10-31",\n "keys": ${JSON.stringify(Object.keys(MICROS))},\n "foods": {\n${rows(foods)}\n },\n "ingredients": {\n${rows(ingredients)}\n }\n}\n`);
const lines = (a) => a.map((c) => `  ${JSON.stringify(c)}`).join(',\n');
await writeFile('docs/katalog-denetimi.json', `{\n "simple": [\n${lines(simple)}\n ],\n "recipes": [\n${lines(check)}\n ]\n}\n`);
console.log(`${Object.keys(foods).length} yemek → src/data/micros.json`);
for (const c of check) {
  const d = Math.round((c.recipe.kcal / c.catalog.kcal - 1) * 100);
  console.log(`${c.id.padEnd(18)} tarif ${JSON.stringify(c.recipe)} katalog ${JSON.stringify(c.catalog)} ${d > 0 ? '+' : ''}${d}%`);
}
console.log('--- tek malzemeli, USDA kaydına göre');
for (const c of simple) {
  const d = Math.round((c.catalog.kcal / Math.max(1, c.usda.kcal) - 1) * 100);
  console.log(`${c.id.padEnd(18)} usda ${JSON.stringify(c.usda)} katalog ${JSON.stringify(c.catalog)} ${d > 0 ? '+' : ''}${d}%`);
}
console.log('Bilinmeyen:', [...CATALOG_BY_ID.keys()].filter((id) => !foods[id]).join(', '));
