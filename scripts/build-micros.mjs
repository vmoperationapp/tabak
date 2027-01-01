// Vitamin-mineral ve lif değerlerini USDA kayıtlarından üretir: src/data/micros.json
//   - USDA yemekleri: FNDDS kaydından aynen.
//   - Katalogdaki tek malzemeli yiyecekler: aşağıdaki eşleme (SR Legacy / FNDDS).
//   - Katalogdaki ev yemekleri: src/data/recipes.ts tarifindeki malzemelerden hesap.
//   - Tarif sayfası olmayan hazır yemekler: aşağıdaki varsayılan karışımdan hesap.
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
  zeytinyagi: 4053, 'aycicek-yagi': 4506, salca: 11546, ketcap: 11935, mayonez: 4025, kasar: 1035, kola: 14148,
  'tavuk-kanat': 5103, karpuz: 9326, kavun: 9181, uzum: 9132, seftali: 9236, kiraz: 9070, armut: 9252, incir: 9089, nar: 9286, erik: 9279, 'antep-fistigi': 12151, aycekirdegi: 12036, 'kabak-cekirdegi': 12014,
};

// Tarif sayfası olmayan hazır/dışarı yemekleri: yalnız vitamin ve mineral için varsayılan karışım, 100 g pişmiş yemekteki çiğ gram
// (SR Legacy numarası). Karışımın kalorisi katalogla %15'ten, makroları 4 g'dan çok ayrışırsa betik durur.
// Bilerek yok: siyah zeytin, üzüm pekmezi, nar ekşisi (USDA'daki benzerleri farklı ürünler).
/** Pişirilmeyenler: vitamin kaybı uygulanmaz */
const RAW_MIXES = new Set(['mevsim-salata', 'acili-ezme', 'haydari', 'cig-kofte', 'cig-kofte-durum', 'pastirma', 'tahin-helvasi']);
const MIXES = {
  simit: [[20481, 62], [12023, 9], [19335, 4], [18375, 1], [2047, 1.3]],
  bazlama: [[20481, 70], [1116, 12], [4506, 1], [18375, 1], [2047, 1.1]],
  pogaca: [[20481, 46], [1001, 12], [4506, 4], [1116, 12], [1019, 14], [1123, 6], [18375, 1], [2047, 0.6]],
  'su-boregi': [[20481, 32], [1123, 12], [1001, 7], [1019, 20], [1174, 10], [2047, 0.6]],
  gozleme: [[20481, 38], [1019, 20], [11457, 12], [4506, 4], [2047, 0.6]],
  ayran: [[1116, 58], [2047, 0.6]],
  tarhana: [[20481, 8], [1116, 9], [11546, 3], [11333, 3], [11282, 3], [1001, 1.6], [2047, 0.8]],
  adana: [[17224, 100], [11821, 8], [2047, 1.3]],
  'et-doner': [[17224, 40], [23567, 64], [1116, 5], [11282, 6], [2047, 1.2]],
  'tavuk-doner': [[5091, 66], [5096, 48], [1116, 5], [2047, 1.1]],
  iskender: [[17224, 15], [23567, 25], [20481, 14], [1116, 18], [11546, 4], [1001, 3.5], [2047, 0.8]],
  hamsi: [[15001, 85], [20020, 11], [4506, 11.5], [2047, 0.8]],
  lahmacun: [[20481, 37], [23572, 30], [11529, 12], [11282, 10], [11333, 6], [11297, 3], [4506, 1.5], [2047, 1]],
  'kiymali-pide': [[20481, 40], [23572, 35], [11282, 10], [11529, 8], [1001, 1.5], [18375, 0.6], [2047, 1.1]],
  manti: [[20481, 27], [23572, 15], [1123, 3], [1116, 25], [11282, 4], [11546, 2], [1001, 3], [2047, 0.9]],
  kunefe: [[20481, 25], [1026, 25], [1001, 10], [19335, 22]],
  leblebi: [[16056, 98], [2047, 0.3]],
  sucuk: [[23577, 133], [11215, 2], [2047, 2.6]],
  pastirma: [[23557, 150], [11215, 3], [2047, 5]],
  'sucuklu-yumurta': [[1123, 74], [23577, 36], [11215, 0.5], [2047, 0.8], [1001, 1]],
  'kasarli-tost': [[20481, 41], [1035, 31], [1001, 4], [18375, 0.6], [2047, 0.7]],
  kuymak: [[20020, 11], [1001, 13], [1035, 24]],
  acma: [[20481, 53], [1001, 9], [4506, 6], [1211, 20], [19335, 5], [1123, 3], [18375, 1], [2047, 0.9]],
  'sigara-boregi': [[18338, 45], [1019, 28], [11297, 3], [1123, 3], [4506, 13]],
  'ispanakli-borek': [[18338, 40], [11457, 30], [11282, 8], [1019, 8], [1211, 10], [1123, 6], [4506, 8], [2047, 0.3]],
  'kiymali-borek': [[18338, 45], [23572, 28], [11282, 12], [1211, 10], [1123, 6], [4506, 6], [2047, 0.4]],
  'patatesli-borek': [[18338, 42], [11352, 34], [11282, 8], [1211, 10], [1123, 6], [4506, 9], [2047, 0.5]],
  lavas: [[20481, 73], [4506, 1], [2047, 1.1]],
  'tavuk-corbasi': [[5062, 9], [20420, 4], [11124, 4], [1001, 1.2], [11546, 1], [2047, 0.7]],
  'domates-corbasi': [[11529, 38], [11546, 3], [20481, 3], [1001, 2.2], [1211, 12], [1035, 2], [2047, 0.6]],
  'sebze-corbasi': [[11352, 14], [11124, 10], [11477, 10], [11282, 5], [20444, 1.5], [1001, 1.5], [2047, 0.6]],
  'etli-kuru-fasulye': [[16049, 21], [23562, 13], [11282, 9], [11546, 3], [4506, 2], [2047, 0.7]],
  'etli-nohut': [[16056, 21], [23562, 13], [11282, 9], [11546, 3], [4506, 2], [2047, 0.7]],
  'barbunya-pilaki': [[16032, 21], [11282, 8], [11124, 8], [11529, 10], [4053, 6], [19335, 0.6], [2047, 0.6]],
  turlu: [[11209, 20], [11477, 18], [11352, 20], [11333, 9], [11529, 20], [11282, 8], [4053, 5], [2047, 0.6]],
  'ispanak-yemegi': [[11457, 75], [11282, 10], [20444, 3], [11546, 2], [4053, 4.5], [2047, 0.6]],
  'zeytinyagli-pirasa': [[11246, 62], [11124, 14], [20444, 3], [4053, 6], [9152, 3], [19335, 0.6], [2047, 0.6]],
  'bezelye-yemegi': [[11304, 45], [11124, 11], [11352, 12], [11282, 8], [4053, 5], [2047, 0.6]],
  mucver: [[11477, 52], [1123, 15], [20481, 14], [1019, 7], [11282, 5], [2045, 1], [4506, 10], [2047, 0.6]],
  musakka: [[11209, 45], [23572, 15], [11282, 9], [11529, 18], [11333, 5], [11546, 2], [4506, 6], [2047, 0.6]],
  'etli-guvec': [[23562, 25], [11352, 18], [11209, 15], [11529, 16], [11333, 8], [11282, 8], [4506, 3], [2047, 0.6]],
  'et-sote': [[23562, 72], [11282, 14], [11333, 12], [11529, 18], [4506, 4], [2047, 0.7]],
  'hunkar-begendi': [[17011, 28], [11209, 32], [1211, 16], [20481, 2.5], [1001, 3.5], [1035, 3], [11282, 6], [11546, 2], [2047, 0.6]],
  'icli-kofte': [[20012, 27], [20466, 5], [23572, 24], [11282, 12], [12155, 4], [4506, 7], [2047, 0.8]],
  'kuzu-sis': [[17013, 105], [17011, 25], [4506, 2], [2047, 0.8]],
  'tavuklu-pilav': [[20444, 26], [5062, 18], [16056, 2.5], [1001, 3.5], [2047, 0.6]],
  'tavuk-doner-durum': [[20481, 26], [5091, 25], [5062, 18], [11529, 10], [11252, 9], [4025, 4], [4506, 1], [2047, 0.9]],
  'et-doner-durum': [[20481, 26], [23562, 28], [17011, 18], [11529, 10], [11282, 7], [11252, 6], [4506, 1], [2047, 0.9]],
  'kofte-ekmek': [[20481, 31], [23572, 36], [11282, 9], [11529, 12], [11333, 4], [18375, 0.4], [2047, 0.9]],
  'balik-ekmek': [[20481, 31], [15046, 34], [11282, 9], [11252, 8], [4506, 1], [9152, 2], [18375, 0.4], [2047, 0.7]],
  'midye-dolma': [[15164, 24], [20444, 21], [11282, 12], [4053, 6], [12147, 1.5], [9085, 2], [2047, 0.6]],
  'etli-sarma': [[11975, 20], [23572, 20], [20444, 10], [11282, 10], [11546, 2], [4506, 2], [2047, 0.4]],
  kumpir: [[11674, 58], [1001, 4], [1035, 7], [11172, 7], [7022, 6], [4025, 4], [11304, 3], [11124, 3], [11935, 3]],
  'cig-kofte': [[20012, 40], [11546, 12], [11282, 6], [4053, 4.5], [9152, 4], [2047, 1]],
  'cig-kofte-durum': [[20481, 23], [20012, 22], [11546, 7], [11282, 4], [4053, 3], [11252, 14], [11205, 8], [9152, 3], [2047, 0.9]],
  haydari: [[1116, 130], [1019, 9], [4053, 3], [11215, 0.8], [2065, 0.6], [2047, 0.3]],
  'acili-ezme': [[11529, 58], [11333, 18], [11282, 12], [11546, 6], [4053, 5], [11297, 4], [2047, 0.8]],
  saksuka: [[11209, 38], [11333, 14], [11352, 12], [11529, 34], [4506, 9], [11215, 0.6], [2047, 0.6]],
  'patlican-salatasi': [[11209, 112], [11333, 8], [4053, 5], [9152, 3], [11215, 0.6], [2047, 0.6]],
  'mevsim-salata': [[11252, 44], [11529, 24], [11205, 16], [11124, 9], [4053, 4], [9152, 3], [2047, 0.3]],
  revani: [[20466, 16], [20481, 7], [19335, 36], [1123, 13], [1116, 9], [4506, 6]],
  sekerpare: [[20481, 27], [20466, 5], [1001, 14], [19335, 36], [1123, 4]],
  kadayif: [[20481, 27], [1001, 10], [12155, 9], [19335, 32]],
  'irmik-helvasi': [[20466, 25], [1001, 11], [19335, 24], [1211, 30], [12147, 2]],
  'tahin-helvasi': [[12166, 54], [19335, 45]],
  lokum: [[19335, 78], [20027, 11]],
  muhallebi: [[1211, 88], [19335, 14], [20027, 5]],
  asure: [[20012, 9], [16056, 3], [16049, 3], [19335, 17], [9298, 4], [9032, 4], [12155, 2.5]],
  enginar: [[11008, 52], [11305, 8], [11124, 8], [11352, 10], [11282, 7], [4053, 7], [9152, 4], [19335, 0.6], [2047, 0.6]],
  'izmir-kofte': [[23572, 32], [20481, 3], [1123, 2], [11282, 6], [11352, 30], [11529, 18], [11546, 3], [11333, 4], [4506, 4], [2047, 0.8]],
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

const mixes = [];
for (const [id, parts] of Object.entries(MIXES)) {
  const food = CATALOG_BY_ID.get(id);
  const total = {};
  for (const [no, grams] of parts) {
    const f = srFood(no, id);
    if (!f) continue;
    for (const [k, v] of Object.entries({ ...read(f, MACROS), ...read(f, MICROS) })) if (typeof v === 'number') total[k] = (total[k] ?? 0) + (v * grams) / 100;
      else if (grams > 5) total[k] = NaN; // değeri eksik malzeme azımsanmayacak kadarsa besin bilinmiyor kalır
  }
  for (const [k, v] of Object.entries(RETENTION)) total[k] *= id === 'ayran' || RAW_MIXES.has(id) ? 1 : v;
  put(id, Object.fromEntries(Object.entries(total).map(([k, v]) => [k, Number.isNaN(v) ? undefined : v])));
  const mix = { kcal: Math.round(total.kcal), protein: +total.protein.toFixed(1), carb: +(total.carb - total.fiber).toFixed(1), fat: +total.fat.toFixed(1) };
  if (Math.abs(mix.kcal / food.per100.kcal - 1) > 0.15 || ['protein', 'carb', 'fat'].some((k) => Math.abs(mix[k] - food.per100[k]) > 4)) problems.push(`${id}: karışım ${JSON.stringify(mix)} katalog ${JSON.stringify(food.per100)}`);
  mixes.push({ id, mix, catalog: food.per100 });
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const rows = (o) => Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
await writeFile('src/data/micros.json', `{\n "source": "USDA FoodData Central: SR Legacy 2018-04, FNDDS 2024-10-31",\n "keys": ${JSON.stringify(Object.keys(MICROS))},\n "foods": {\n${rows(foods)}\n },\n "ingredients": {\n${rows(ingredients)}\n }\n}\n`);
const lines = (a) => a.map((c) => `  ${JSON.stringify(c)}`).join(',\n');
await writeFile('docs/katalog-denetimi.json', `{\n "simple": [\n${lines(simple)}\n ],\n "mixes": [\n${lines(mixes)}\n ],\n "recipes": [\n${lines(check)}\n ]\n}\n`);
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
