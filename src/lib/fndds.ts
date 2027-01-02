import FNDDS_URL from '../data/fndds.json?url';
import { USDA_WORDS } from '../data/usdaWords';
import { lang } from './i18n';
import { normalizeTr, PORK_SAID } from './search';
import { MICRO_KEYS, type Food, type FoodDiet, type Micros } from './types';

/** Adı içeriğiyle değişir: liste yenilenince başka olur */
export { FNDDS_URL };

/**
 * USDA'nın yemek listesinin (FNDDS) tamamı: scripts/build-fndds.mjs üretir. Uygulamayla birlikte gelir, istenince açılır;
 * arama cihazda yapılır. Adlar İngilizcedir. Et, balık ve domuz yalnız kaynakta görülüyorsa yazılır, görülmüyorsa bilinmiyor
 * kalır; alerjen bilgisi yoktur.
 */
export type FnddsRow = [fdcId: number, name: string, kcal: number, protein: number, carb: number, fat: number, micros: (number | null)[], measures: [en: string, grams: number, tr?: string][], flags: number];

const DIET: (FoodDiet | undefined)[] = [undefined, 'et', 'deniz'];

export interface FnddsIndex {
  rows: FnddsRow[];
  /** Adların arama için sadeleşmiş hâli; başında ve kelime aralarında boşluk */
  names: string[];
}

export const fnddsIndex = (rows: FnddsRow[]): FnddsIndex => ({ rows, names: rows.map((r) => ` ${normalizeTr(r[1])}`) });

let loading: Promise<FnddsIndex> | null = null;

export function loadFndds(): Promise<FnddsIndex> {
  loading ??= fetch(FNDDS_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`USDA listesi açılamadı (${r.status})`);
      return r.json() as Promise<{ foods: FnddsRow[] }>;
    })
    .then((j) => fnddsIndex(j.foods));
  loading.catch(() => (loading = null));
  return loading;
}

/** Üç harfli kökler ("et", "süt") yalnız yaygın eklerle tanınır; yoksa "et" ile başlayan her kelimeye uyar. */
const SUFFIX = /^(l?[iu]|s[iu]|l[ae]r[iu]?)?$/;

/** Yazılan kelime ve varsa İngilizce karşılıkları ("tavuklu" → "tavuk" → "chicken"). */
function wordsFor(token: string): string[] {
  const hit = USDA_WORDS.find(([root]) => token.startsWith(root) && (root.length > 3 || SUFFIX.test(token.slice(root.length))));
  return hit ? [...hit[1].map(normalizeTr), token] : [token];
}

export function searchFndds(query: string, { rows, names }: FnddsIndex, limit = 25): FnddsRow[] {
  const q = normalizeTr(query);
  if (q.length < 2) return [];
  const tokens = q.split(' ').map(wordsFor);
  const found: { row: FnddsRow; score: number; matched: number }[] = [];
  names.forEach((name, i) => {
    let score = 0;
    let matched = 0;
    for (const options of tokens) {
      const at = Math.min(...options.map((w) => name.indexOf(` ${w}`)).filter((x) => x >= 0));
      if (at === Infinity) continue;
      matched++;
      score += at === 0 ? 3 : 1;
    }
    // Kelimelerin en az yarısı geçmeli; hepsi geçenler varsa aşağıda yalnız onlar kalır
    if (matched * 2 < tokens.length || !matched) return;
    // Genel kayıtlar (NFS: ayrıntı belirtilmemiş) ve kısa adlar önce
    if (/ nfs$| ns as to /.test(name)) score += 1;
    found.push({ row: rows[i], matched, score: score - name.length / 100 });
  });
  const most = Math.max(...found.map((x) => x.matched));
  const list = found.filter((x) => x.matched === most).sort((a, b) => b.score - a.score).map((x) => x.row);
  // "sosis" yazana ilk sırada domuzsuzu
  const first = q.split(' ').some((w) => PORK_SAID.has(w)) ? 0 : list.findIndex((r) => !(r[8] & 4));
  if (first > 0) list.unshift(...list.splice(first, 1));
  return list.slice(0, limit);
}

export function fnddsFood([id, name, kcal, protein, carb, fat, micros, measures, flags]: FnddsRow): Food {
  const diet = DIET[flags & 3];
  return {
    id: `fdc-${id}`,
    name,
    category: 'ana_yemek',
    per100: { kcal, protein, carb, fat },
    measures: measures.map(([en, grams, tr]) => ({ label: lang === 'en' ? en : (tr ?? en), labelEn: en.slice(0, 60), grams })).map((m) => ({ ...m, label: m.label.slice(0, 60) })),
    vegetarian: false,
    ...(diet ? { diet } : {}),
    ...(flags & 4 ? { pork: true } : {}),
    allergensPartial: true,
    micros: Object.fromEntries(MICRO_KEYS.flatMap((k, i) => (micros[i] === null ? [] : [[k, micros[i]]]))) as Micros,
    source: 'usda',
  };
}
