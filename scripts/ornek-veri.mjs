/** Ekran görüntüleri ve görünüm testleri için bütünüyle sentetik kayıtlar. Saat sabittir: 14 Ekim 2026 Çarşamba 18:40. */
import { CATALOG } from '../src/data/catalog.ts';

export const NOW = new Date('2026-10-14T18:40:00+03:00');
const T = NOW.getTime();
const day = (n) => new Date(T + n * 864e5).toLocaleDateString('sv', { timeZone: 'Europe/Istanbul' });
const byId = new Map(CATALOG.map((f) => [f.id, f]));
let uid = 0;
const item = (id, quantity = 1, m = 0, guess) => {
  const f = byId.get(id);
  if (!f) throw new Error(id);
  const x = f.measures[m];
  return { uid: `u${++uid}`, foodId: id, name: f.name, per100: f.per100, measureLabel: x.label, measureGrams: x.grams, quantity, grams: x.grams * quantity, ...(guess ? { guess } : {}) };
};
const meal = (d, type, time, items, extra = {}) => ({ id: `m${d}${type}`, date: day(d), type, time, items, createdAt: T + d * 864e5, updatedAt: T + d * 864e5, ...extra });

const DAYS = [
  [['kahvalti', '08:30', ['peynir', 'menemen']], ['ogle', '13:00', ['mercimek-corbasi', 'izgara-kofte', 'coban-salatasi']], ['aksam', '19:30', ['taze-fasulye', 'yogurt', 'bulgur-pilavi']]],
  [['kahvalti', '09:00', ['simit', 'beyaz-peynir', 'cay']], ['ogle', '12:40', ['lahmacun', 'ayran']], ['aksam', '20:00', ['levrek', 'mevsim-salata']], ['ara', '16:00', ['elma', 'ceviz']]],
  [['kahvalti', '08:10', ['yulaf', 'muz', 'sut']], ['ogle', '13:10', ['kuru-fasulye', 'pirinc-pilavi', 'cacik']], ['aksam', '19:10', ['tavuk-izgara', 'bulgur-pilavi']]],
  [['ogle', '12:30', ['nohut', 'pirinc-pilavi']], ['aksam', '19:45', ['karniyarik', 'yogurt']], ['ara', '21:15', ['sutlac']]],
];
/** @param {boolean} [photo] öğle öğünü `f1` fotoğrafını taşısın */
export function sampleData(photo = false) {
  const meals = [
    meal(0, 'kahvalti', '08:20', [item('menemen'), item('simit'), item('cay', 2)]),
    meal(0, 'ogle', '12:50', [item('kuru-fasulye', 1, 0, 'medium'), item('pirinc-pilavi', 1, 0, 'medium'), item('cacik')], photo ? { photoId: 'f1' } : {}),
    meal(0, 'ara', '16:15', [item('elma')]),
  ];
  for (let d = 1; d < 40; d++) {
    if (d % 9 === 5) continue;
    for (const [type, time, ids] of DAYS[d % DAYS.length]) if ((d + type.length) % 7) meals.push(meal(-d, type, time, ids.filter((i) => byId.has(i)).map((i) => item(i))));
}
const weights = [];
for (let d = 0; d < 60; d += 2 + (d % 3)) weights.push({ date: day(-d), kg: Math.round((68.4 + d * 0.035 + Math.sin(d * 1.7) * 0.35) * 10) / 10, createdAt: T, updatedAt: T });
const water = [];
for (let d = 0; d < 30; d++) for (let k = 0; k < (d ? 3 + (d % 4) : 5); k++) water.push({ id: `w${d}-${k}`, date: day(-d), time: `${String(9 + k * 2).padStart(2, '0')}:10`, ml: k % 3 === 2 ? 500 : 200, createdAt: T - d * 864e5 + k });
return {
  profile: [{ id: 'me', sex: 'female', age: 36, heightCm: 166, weightKg: 68.4, activity: 'light', goal: 'lose', pace: 0.25, eligibility: { pregnantOrBreastfeeding: false, eatingDisorderHistory: false, medicalDiet: false }, targetsMode: 'auto', water: { goalMl: 2000, source: 'self' }, allergens: [], pantry: ['yogurt'], vegetarian: false, createdAt: T, updatedAt: T }],
  settings: [{ key: 'onboarded', value: true }],
  meals, weights, water,
  favorites: ['menemen', 'mercimek-corbasi', 'yogurt'].map((foodId, i) => ({ foodId, createdAt: T + i })),
  dayNotes: [{ date: day(-1), bloating: false, note: 'Akşam yürüyüşü yaptım.', updatedAt: T }],
  plans: [
    { id: 'p0', date: day(0), type: 'aksam', items: [item('levrek'), item('mevsim-salata'), item('bulgur-pilavi')], createdAt: T },
    { id: 'p1', date: day(1), type: 'kahvalti', items: [item('yulaf'), item('yogurt'), item('muz')], createdAt: T },
    { id: 'p2', date: day(1), type: 'ogle', items: [item('mercimek-corbasi'), item('coban-salatasi')], createdAt: T },
    { id: 'p3', date: day(1), type: 'aksam', items: [item('izgara-kofte'), item('pirinc-pilavi')], createdAt: T },
    { id: 'p4', date: day(2), type: 'aksam', items: [item('imam-bayildi'), item('cacik')], createdAt: T },
  ],
  shopping: [],
};
}

export const fill = (page, data, photo) => page.evaluate(async ([data, photo]) => {
  const db = await new Promise((ok, no) => { const r = indexedDB.open('tabak'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = db.transaction([...Object.keys(data), 'photos'], 'readwrite');
  for (const [s, rows] of Object.entries(data)) for (const row of rows) tx.objectStore(s).put(JSON.parse(JSON.stringify(row)));
  if (photo) tx.objectStore('photos').put({ id: 'f1', data: Uint8Array.from(atob(photo), (c) => c.charCodeAt(0)).buffer, mime: 'image/jpeg', width: 900, height: 700, createdAt: 1 });
  await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); });
  db.close();
}, [data, photo]);

