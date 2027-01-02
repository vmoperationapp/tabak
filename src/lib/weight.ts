import { addDays, daysBetween } from './dates';
import type { Units } from './format';
import type { WeightEntry } from './types';

/** Kilo girilen ve alınan her yerde aynı sınır: kilo kaydı profildeki kiloyu da değiştirir */
export const okKg = (kg: number): boolean => kg >= 20 && kg <= 400;
export const KG_RANGE: Record<Units, string> = { metric: '20–400 kg', us: '45–880 lb' };

export const AVG_WINDOW_DAYS = 7;
/** 7 günlük pencerede ortalama göstermek için gereken en az ölçüm sayısı */
export const AVG_MIN_COUNT = 3;

export interface AvgPoint {
  date: string;
  avg: number;
  count: number;
}

/** [date-6, date] aralığındaki ölçümlerin ortalaması; yeterli ölçüm yoksa null. */
export function rollingAverage(entries: WeightEntry[], date: string, windowDays = AVG_WINDOW_DAYS, minCount = AVG_MIN_COUNT): AvgPoint | null {
  const start = addDays(date, -(windowDays - 1));
  const inWin = entries.filter((e) => e.date >= start && e.date <= date);
  if (inWin.length < minCount) return null;
  const avg = inWin.reduce((s, e) => s + e.kg, 0) / inWin.length;
  return { date, avg, count: inWin.length };
}

/** Ölçüm olan her gün için kayan ortalama serisi (grafik çizgisi). */
export function averageSeries(entries: WeightEntry[]): AvgPoint[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const out: AvgPoint[] = [];
  for (const e of sorted) {
    const p = rollingAverage(sorted, e.date);
    if (p) out.push(p);
  }
  return out;
}

export interface WeeklyChange {
  current: AvgPoint;
  previous: AvgPoint;
  diff: number;
}

/**
 * Bugünkü 7 günlük ortalama ile 7 gün önceki 7 günlük ortalamayı karşılaştırır.
 * Tek günlük ölçümler arasındaki farkı değil, ortalamalar arasındaki farkı verir.
 */
export function weeklyChange(entries: WeightEntry[], today: string): WeeklyChange | null {
  const current = rollingAverage(entries, today);
  const previous = rollingAverage(entries, addDays(today, -7));
  if (!current || !previous) return null;
  return { current, previous, diff: current.avg - previous.avg };
}

export function filterRange(entries: WeightEntry[], today: string, days: number | 'all'): WeightEntry[] {
  if (days === 'all') return entries;
  return entries.filter((e) => daysBetween(e.date, today) < days && e.date <= today);
}
