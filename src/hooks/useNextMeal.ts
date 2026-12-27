import { useLiveQuery } from 'dexie-react-hooks';
import { mealsForDate } from '../lib/repo';
import { mealTypeForTime } from '../lib/suggestions';
import type { Meal, MealType } from '../lib/types';

/** Sıradaki öğün: saate göre; o öğün zaten yazıldıysa ya da geçmiş bir günse ara öğün. */
export function nextMealType(meals: Pick<Meal, 'type'>[], isToday: boolean): MealType {
  if (!isToday) return 'ara';
  const now = mealTypeForTime(new Date());
  return now !== 'ara' && meals.some((m) => m.type === now) ? 'ara' : now;
}

export function useNextMeal(date: string, today: string): MealType {
  const meals = useLiveQuery(() => mealsForDate(date), [date]);
  return nextMealType(meals ?? [], date === today);
}
