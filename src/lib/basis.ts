import { parseDecimal, toInputNumber } from './format';

export type Basis = 'portion' | 'per100';

/** Besin formundaki bir sayı: yazıda görünen yuvarlanmış, `exact` yuvarlanmamış değerdir; kişi yazınca `exact` düşer. */
export interface Amount {
  text: string;
  basis: Basis;
  exact?: number;
}

/** Kayıttan ya da etiketten gelen 100 g değeri */
export const per100Amount = (n: number | undefined): Amount => ({ text: toInputNumber(n), basis: 'per100', ...(n === undefined ? {} : { exact: n }) });

const valid = (grams: number) => Number.isFinite(grams) && grams > 0;
const convert = (n: number, from: Basis, to: Basis, grams: number) => (from === to ? n : to === 'portion' ? (n * grams) / 100 : (n * 100) / grams);
/** Alanın kendi birimindeki sayısı */
export const amountValue = (a: Amount): number => a.exact ?? parseDecimal(a.text);

/** Alanda görünen yazı. Ölçünün gramı bilinmeden açılan kayıtlı değer, gram yazılınca çevrilip görünür. */
export function amountText(a: Amount, basis: Basis, grams: number): string {
  if (a.basis === basis) return a.text;
  return valid(grams) && a.exact !== undefined ? toInputNumber(convert(a.exact, a.basis, basis, grams)) : '';
}

/** "1 ölçü" ile "100 g" arasında geçiş. Gram yazılmamışsa çevrilemez: elle yazılan sayı yeni birimin sayılır, kayıtlı değer bekler. */
export function switchAmount(a: Amount, basis: Basis, grams: number): Amount {
  if (a.basis === basis) return a;
  const n = amountValue(a);
  if (!Number.isFinite(n)) return { ...a, basis };
  if (!valid(grams)) return a.exact === undefined ? { ...a, basis } : a;
  const exact = convert(n, a.basis, basis, grams);
  return { text: toInputNumber(exact), basis, exact };
}

/** Kaydedilecek 100 g değeri, yuvarlanmadan. Boş ya da okunamayan yazı NaN verir. */
export const amountPer100 = (a: Amount, grams: number): number => convert(amountValue(a), a.basis, 'per100', grams);
