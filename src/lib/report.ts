import { addDays, daysBetween, parseDateKey } from './dates';
import { sumMicros, type MicroAmount } from './micros';
import { addNutrients, dayNutrients, itemNutrients, ZERO } from './portions';
import type { Meal, MealItem, MealType, MicroKey, Nutrients, WaterEntry, WeightEntry } from './types';
import { averageSeries } from './weight';

/**
 * Haftalık ve aylık raporlar. Ortalamalar yalnız öğün kaydı olan günlerden alınır; kayıt girilmeyen gün
 * ortalamayı düşürmez. Bugün henüz bitmediği için ortalamaya katılmaz; başka gün yoksa tek başına ve öyle adlandırılarak gösterilir.
 * (Yöntem openCalory `analytics.ts` ile aynı ilkeyi izler, MIT; kod burada yeniden yazıldı.)
 */
export interface Period {
  kind: 'week' | 'month';
  from: string;
  to: string;
}

export function weekPeriod(date: string): Period {
  const weekday = (parseDateKey(date).getDay() + 6) % 7; // pazartesi = 0
  const from = addDays(date, -weekday);
  return { kind: 'week', from, to: addDays(from, 6) };
}

export function monthPeriod(date: string): Period {
  const d = parseDateKey(date);
  const from = `${date.slice(0, 7)}-01`;
  return { kind: 'month', from, to: addDays(from, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - 1) };
}

export function shiftPeriod(p: Period, step: -1 | 1): Period {
  const anchor = step < 0 ? addDays(p.from, -1) : addDays(p.to, 1);
  return p.kind === 'week' ? weekPeriod(anchor) : monthPeriod(anchor);
}

export interface ReportDay {
  date: string;
  n: Nutrients;
  logged: boolean;
  water: number;
}

export interface TopFood {
  foodId: string;
  name: string;
  kcal: number;
  share: number;
  times: number;
}

export interface Report {
  days: ReportDay[];
  /** Ortalamaya giren gün sayısı */
  countedDays: number;
  /** Bitmiş gün yok: değerler ortalama değil, bugünün şu ana kadarki toplamıdır */
  todayOnly: boolean;
  /** Ortalamaya giren ama yalnız bir öğünü yazılmış gün sayısı: ortalama düşük çıkabilir */
  singleMealDays: number;
  avg: Nutrients;
  /** Enerjinin makrolara dağılımı, toplamı 1 */
  macroShare: { protein: number; carb: number; fat: number } | null;
  byMeal: { type: MealType; kcal: number; share: number }[];
  topFoods: TopFood[];
  waterAvg: number | null;
  waterDays: number;
  /** 7 günlük ortalamaların dönem başı ve sonu; yeterli ölçüm yoksa null */
  weight: { first: number; last: number } | null;
  weightCount: number;
  micros: Record<MicroKey, MicroAmount>;
}

export interface ReportInput {
  period: Period;
  today: string;
  meals: Meal[];
  water: WaterEntry[];
  weights: WeightEntry[];
}

const inside = (p: Period) => (x: { date: string }) => x.date >= p.from && x.date <= p.to;

export function buildReport({ period, today, meals, water, weights }: ReportInput): Report {
  const past = (x: { date: string }) => inside(period)(x) && x.date <= today;
  // İleri tarihli kayıt (ör. tarihi yanlış seçilmiş ya da cihaz saati değişmiş) hiçbir sayıya girmez
  const mine = meals.filter(past);
  const byDate = new Map<string, Meal[]>();
  for (const m of mine) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
  const waterBy = new Map<string, number>();
  for (const w of water.filter(past)) waterBy.set(w.date, (waterBy.get(w.date) ?? 0) + w.ml);

  const days: ReportDay[] = Array.from({ length: daysBetween(period.from, period.to) + 1 }, (_, i) => {
    const date = addDays(period.from, i);
    const list = byDate.get(date) ?? [];
    return { date, n: dayNutrients(list), logged: list.some((m) => m.items.length > 0), water: waterBy.get(date) ?? 0 };
  });

  const complete = days.filter((d) => d.logged && d.date !== today);
  const counted = complete.length ? complete : days.filter((d) => d.logged);
  const dates = new Set(counted.map((d) => d.date));
  const singleMeal = complete.filter((d) => new Set(byDate.get(d.date)!.filter((m) => m.items.length > 0).map((m) => m.type)).size === 1);
  const total = counted.reduce((s, d) => addNutrients(s, d.n), ZERO);
  const per = Math.max(1, counted.length);
  const avg: Nutrients = { kcal: total.kcal / per, protein: total.protein / per, carb: total.carb / per, fat: total.fat / per };

  const energy = avg.protein * 4 + avg.carb * 4 + avg.fat * 9;
  const macroShare = energy > 0 ? { protein: (avg.protein * 4) / energy, carb: (avg.carb * 4) / energy, fat: (avg.fat * 9) / energy } : null;

  const countedMeals = mine.filter((m) => dates.has(m.date));
  const mealKcal = new Map<MealType, number>();
  const foods = new Map<string, TopFood>();
  const items: MealItem[] = [];
  for (const m of countedMeals) {
    for (const it of m.items) {
      const kcal = itemNutrients(it).kcal;
      items.push(it);
      mealKcal.set(m.type, (mealKcal.get(m.type) ?? 0) + kcal);
      const f = foods.get(it.foodId) ?? { foodId: it.foodId, name: it.name, kcal: 0, share: 0, times: 0 };
      foods.set(it.foodId, { ...f, kcal: f.kcal + kcal, times: f.times + 1 });
    }
  }
  const micros = sumMicros(items);
  for (const m of Object.values(micros)) m.amount /= per;

  const waterDays = days.filter((d) => d.water > 0 && d.date !== today);
  const series = averageSeries(weights).filter(past);

  return {
    days,
    countedDays: counted.length,
    todayOnly: counted.length > 0 && complete.length === 0,
    singleMealDays: singleMeal.length,
    avg,
    macroShare,
    byMeal: (['kahvalti', 'ogle', 'aksam', 'ara'] as const)
      .filter((type) => mealKcal.has(type))
      .map((type) => ({ type, kcal: mealKcal.get(type)! / per, share: total.kcal > 0 ? mealKcal.get(type)! / total.kcal : 0 })),
    topFoods: [...foods.values()]
      .map((f) => ({ ...f, share: total.kcal > 0 ? f.kcal / total.kcal : 0 }))
      .sort((a, b) => b.kcal - a.kcal)
      .slice(0, 5),
    waterAvg: waterDays.length ? waterDays.reduce((s, d) => s + d.water, 0) / waterDays.length : null,
    waterDays: waterDays.length,
    weight: series.length >= 2 ? { first: series[0].avg, last: series[series.length - 1].avg } : null,
    weightCount: weights.filter(past).length,
    micros,
  };
}
