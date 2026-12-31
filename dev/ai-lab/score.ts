// YALNIZ GELİŞTİRME. Bir tahmini gerçek değerle karşılaştırır. Gerçek gram ve kalori yoksa hata HESAPLANMAZ.
import { twinsOf } from '../../src/data/visionTwins.ts';
import type { LabFood } from './shared.ts';

/** Fotoğrafta görünen bir yiyecek: kabul edilen liste kimlikleri (listede yoksa boş) ve serbest adda aranan sözcük */
export interface TruthFood { ids: string[]; re: string }
export interface Truth { set: string; foods: TruthFood[]; g?: number; kcal?: number; /** Yanlış sayılmayan öteki kimlikler (sos gibi) */ ok?: string[]; /** Başlıktan bilinen yemek; tabaktaki ötekiler bilinmediği için fazladan adlar yanlış sayılmaz */ partial?: boolean }

const same = (a: string, b: string) => a === b || twinsOf(a).includes(b);
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
export const mean = (l: number[]) => (l.length ? sum(l) / l.length : NaN);
export const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); const m = s.length >> 1; return !s.length ? NaN : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** En büyük bire bir eşleştirme: bir tahmin iki gerçek kalemi karşılayamaz.
 *  Sıra değişse de eşleşme sayısı değişmez; belirsiz ikizlerde yeniden eşleştirmeye izin verilir.
 */
function matchedPredictions<T, U>(predictions: T[], truth: U[], fits: (prediction: T, item: U) => boolean): Set<number> {
  const owners = new Map<number, number>();
  const match = (p: number, seen: Set<number>): boolean => {
    for (let i = 0; i < truth.length; i++) {
      if (seen.has(i) || !fits(predictions[p], truth[i])) continue;
      seen.add(i);
      const owner = owners.get(i);
      if (owner === undefined || match(owner, seen)) {
        owners.set(i, p);
        return true;
      }
    }
    return false;
  };
  predictions.forEach((_, p) => match(p, new Set()));
  return new Set(owners.values());
}

export function scoreOne(t: Truth, foods: LabFood[]) {
  const listed = t.foods.filter((f) => f.ids.length);
  // Bire bir sayımda aynı kimlikteki ayrı kalemler de ayrı tahmindir.
  // İzinli ekleri sona al: eşit çözümde yanlış sayılabilecek tahmin öncelikle eşleşsin.
  const got = foods.map((f) => f.id).filter((id) => id !== 'diger')
    .sort((a, b) => Number(t.ok?.includes(a) ?? false) - Number(t.ok?.includes(b) ?? false));
  const fits = (id: string, f: TruthFood) => f.ids.some((x) => same(x, id));
  const matched = matchedPredictions(got, listed, fits);
  const named = matchedPredictions(foods, t.foods, (x, f) => new RegExp(f.re, 'i').test(x.name)).size;
  const g = sum(foods.map((f) => f.g)), kcal = sum(foods.map((f) => f.kcal));
  return {
    want: listed.length,
    hit: matched.size,
    wrong: t.partial ? 0 : got.filter((id, i) => !matched.has(i) && !t.ok?.includes(id)).length,
    named,
    nameWant: t.foods.length,
    g, kcal,
    dg: t.g ? g - t.g : undefined,
    dk: t.kcal ? kcal - t.kcal : undefined,
  };
}

/** Aynı fotoğraflarda iki yöntemin ortalama farkı ve %95 aralığı (yeniden örnekleme, sabit tohum) */
export function pairedCI(a: number[], b: number[], rounds = 10_000): [number, number, number] {
  const d = a.map((x, i) => x - b[i]);
  let s = 20261226;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  const m = Array.from({ length: rounds }, () => mean(d.map(() => d[Math.floor(rnd() * d.length)]))).sort((x, y) => x - y);
  return [mean(d), m[Math.floor(rounds * 0.025)], m[Math.floor(rounds * 0.975)]];
}
