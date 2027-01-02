import { parseDateKey } from './dates';
import { lang, LOCALE, type Lang } from './i18n';

const nf0 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });

export const fmt0 = (n: number) => nf0.format(Math.round(n));
export const fmt1 = (n: number) => nf1.format(n);
export const fmt2 = (n: number) => nf2.format(n);

export const fmtKcal = (n: number) => `${fmt0(n)} kcal`;
/** 0,42 → "%42" (İngilizcede "42%") */
export const fmtPct = (share: number) => (lang === 'en' ? `${fmt0(share * 100)}%` : `%${fmt0(share * 100)}`);
export const fmtG = (n: number) => `${fmt0(n)} g`;
export const fmtMl = (n: number) => `${fmt0(n)} ml`;

/** Kilo ve boy birimi. Kayıt hep kg ve cm'dir; seçim yalnız İngilizcede vardır ve bu cihazda saklanır. */
export type Units = 'metric' | 'us';
export const UNITS_KEY = 'tabak-birim';
const KG_PER_LB = 0.45359237;
const CM_PER_INCH = 2.54;

function savedUnits(): Units {
  if (lang !== 'en') return 'metric';
  try {
    return localStorage.getItem(UNITS_KEY) === 'us' ? 'us' : 'metric';
  } catch {
    return 'metric';
  }
}
let units = savedUnits();
export const getUnits = () => units;
export function setUnits(next: Units): void {
  units = next;
  try {
    localStorage.setItem(UNITS_KEY, next);
  } catch {
    // Saklanamazsa seçim uygulama kapanana kadar geçerlidir
  }
}

/** Taşımayla gelen seçim; burada seçilmişse o kalır */
export function adoptUnits(next: Units): void {
  try {
    if (localStorage.getItem(UNITS_KEY) === null) localStorage.setItem(UNITS_KEY, next);
  } catch {
    // Saklanamazsa buradaki kalır
  }
  units = savedUnits();
}

export const weightUnit = (u: Units = units) => (u === 'us' ? 'lb' : 'kg');
export const kgInUnit = (kg: number, u: Units = units) => (u === 'us' ? kg / KG_PER_LB : kg);
/** Libre iki basamakla saklanır; bir basamak girilen 0,1 libreyi kaydırıyor */
export const kgFromUnit = (v: number, u: Units = units) => (u === 'us' ? Math.round(v * KG_PER_LB * 100) / 100 : Math.round(v * 10) / 10);
export const fmtKg = (kg: number, u: Units = units) => `${fmt1(kgInUnit(kg, u))} ${weightUnit(u)}`;

/** Boy alanlarının metni: [cm, ''] ya da [ayak, inç] */
export function heightFields(cm: number, u: Units = units): [string, string] {
  if (u === 'metric') return [toInputNumber(cm), ''];
  const inches = Math.round((cm / CM_PER_INCH) * 10) / 10;
  const ft = Math.floor(inches / 12);
  return [String(ft), toInputNumber(inches - ft * 12)];
}
export function heightFromFields([a, b]: [string, string], u: Units = units): number {
  if (u === 'metric') return parseDecimal(a);
  const inch = b.trim() === '' ? 0 : parseDecimal(b);
  return inch >= 0 && inch < 12 ? Math.round((parseDecimal(a) * 12 + inch) * CM_PER_INCH * 10) / 10 : NaN;
}

const dLong = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', weekday: 'long' });
const dLongYear = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
const dShort = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });
const dt = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

const dMonth = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
const dWeekShort = new Intl.DateTimeFormat(LOCALE, { weekday: 'short' });
const dWeekLong = new Intl.DateTimeFormat(LOCALE, { weekday: 'long' });

/** 'YYYY-AA' → "Aralık 2026" */
export const fmtMonth = (month: string) => dMonth.format(parseDateKey(`${month}-01`));

/** Pazartesiden başlayan gün adları */
export function weekdayNames(): { short: string; long: string }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(2024, 0, 1 + i); // 1 Ocak 2024 pazartesi
    return { short: dWeekShort.format(d), long: dWeekLong.format(d) };
  });
}

export function fmtDateLong(key: string, withYear = false): string {
  return (withYear ? dLongYear : dLong).format(parseDateKey(key));
}
export const fmtDateShort = (key: string) => dShort.format(parseDateKey(key));
export const fmtDateTime = (ms: number) => dt.format(new Date(ms));

/**
 * Kullanıcı girişindeki ondalık sayıyı çözer. "78,4" ve "78.4" ikisi de 78.4 olur.
 * Hem nokta hem virgül varsa Türkçe yazım (1.240,5) varsayılır; İngilizcede 1,240.5 okunur.
 */
export function parseDecimal(input: string, language: Lang = lang): number {
  let s = input.trim().replace(/\s/g, '');
  if (s === '') return NaN;
  if (language === 'en' && /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (language === 'tr' && /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.500 → bin beş yüz
  else if (s.includes('.') && s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

/** Bir sayıyı Türkçe giriş alanına yazılacak biçime çevirir (ondalık ayırıcı virgül). */
export function toInputNumber(n: number | undefined, digits = 1): string {
  if (n === undefined || Number.isNaN(n)) return '';
  const factor = 10 ** digits;
  const s = String(Math.round(n * factor) / factor);
  return lang === 'en' ? s : s.replace('.', ',');
}
