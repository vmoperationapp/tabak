import type { MealType } from './types';
import { MEAL_TYPE_ORDER } from './suggestions';

/** Bugün ekranındaki tabağın kenarındaki yaprak sayısı */
export const PETALS = 36;

/**
 * Tabağın yapraklarını öğünlere dağıtır. Hedef varsa her yaprak hedefin 1/36'sıdır; hedef yoksa (ya da aşıldıysa) dolu yapraklar
 * öğünlerin o günkü paylarını gösterir. Aşan miktar ayrıca işaretlenmez: ekranda sayı olarak yazar.
 */
export function platePetals(kcal: Partial<Record<MealType, number>>, target?: number): (MealType | null)[] {
  const total = MEAL_TYPE_ORDER.reduce((s, k) => s + Math.max(0, kcal[k] ?? 0), 0);
  const whole = Math.max(target ?? 0, total);
  const out: (MealType | null)[] = [];
  let sum = 0;
  if (whole > 0)
    for (const type of MEAL_TYPE_ORDER) {
      sum += Math.max(0, kcal[type] ?? 0);
      while (out.length < Math.round((sum / whole) * PETALS)) out.push(type);
    }
  while (out.length < PETALS) out.push(null);
  return out;
}
