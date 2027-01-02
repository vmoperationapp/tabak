import { ALLERGEN_LABELS } from '../data/catalog';
import { fits, foodFit } from '../lib/foodFit';
import { t } from '../lib/i18n';
import type { Food, Profile } from '../lib/types';

/** Yemek, profildeki alerjen ya da tercihe uymuyorsa ya da bilgisi eksikse uyarı; uyuyorsa hiçbir şey. Yemek seçilen her yerde aynı satır görünür. */
export function FitNote({ food, profile }: { food: Food; profile: Profile | null | undefined }) {
  const fit = foodFit(food, profile);
  const text = [
    fit.conflicts.length > 0 ? t('İçerir ya da içerebilir: {0}', fit.conflicts.map((a) => ALLERGEN_LABELS[a]).join(', ')) : fit.diet,
    fit.unknown,
  ].filter(Boolean).join('. ');
  return text ? <span className={fits(fit) ? 'sub' : 'sub warn-text'} style={{ display: 'block' }}>{text}</span> : null;
}
