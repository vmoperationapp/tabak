import { t } from '../lib/i18n';
import { timeKey } from '../lib/dates';
import { db } from '../lib/db';
import { eatPlan, undoEatPlan } from '../lib/repo';
import { DEFAULT_TIME } from '../lib/suggestions';
import { useToast } from '../components/Toast';
import { useSave } from './useSave';

/** "Yedim": planlanan öğünü günlüğe geçirir, geri alma sunar. */
export function useEatPlan() {
  const toast = useToast();
  const save = useSave();
  return async (id: string, today: string) => {
    await save(async () => {
      const plan = await db.plans.get(id);
      if (!plan) return;
      const r = await eatPlan(id, plan.date === today ? timeKey(new Date()) : DEFAULT_TIME[plan.type]);
      if (r) toast.show(t('Öğün günlüğe eklendi.'), { actionLabel: t('Geri al'), onAction: () => void save(() => undoEatPlan(r)) });
    });
  };
}
