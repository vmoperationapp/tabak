import { parseDateKey } from './dates';

const LOCALE = 'tr-TR';

const nf0 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });

export const fmt0 = (n: number) => nf0.format(Math.round(n));
export const fmt1 = (n: number) => nf1.format(n);
export const fmt2 = (n: number) => nf2.format(n);

export const fmtKcal = (n: number) => `${fmt0(n)} kcal`;
export const fmtG = (n: number) => `${fmt0(n)} g`;
export const fmtMl = (n: number) => `${fmt0(n)} ml`;
export const fmtKg = (n: number) => `${fmt1(n)} kg`;

const dLong = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', weekday: 'long' });
const dLongYear = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
const dShort = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });
const dNumeric = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' });
const dt = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

export function fmtDateLong(key: string, withYear = false): string {
  return (withYear ? dLongYear : dLong).format(parseDateKey(key));
}
export const fmtDateShort = (key: string) => dShort.format(parseDateKey(key));
export const fmtDateNumeric = (key: string) => dNumeric.format(parseDateKey(key));
export const fmtDateTime = (ms: number) => dt.format(new Date(ms));

/**
 * Kullanıcı girişindeki ondalık sayıyı çözer. "78,4" ve "78.4" ikisi de 78.4 olur.
 * Hem nokta hem virgül varsa Türkçe yazım (1.240,5) varsayılır.
 */
export function parseDecimal(input: string): number {
  let s = input.trim().replace(/\s/g, '');
  if (s === '') return NaN;
  if (s.includes('.') && s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

/** Bir sayıyı Türkçe giriş alanına yazılacak biçime çevirir (ondalık ayırıcı virgül). */
export function toInputNumber(n: number | undefined, digits = 1): string {
  if (n === undefined || Number.isNaN(n)) return '';
  const factor = 10 ** digits;
  return String(Math.round(n * factor) / factor).replace('.', ',');
}
