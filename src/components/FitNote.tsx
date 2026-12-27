import { ALLERGEN_LABELS } from '../data/catalog';
import { fits, foodFit } from '../lib/foodFit';
import { t } from '../lib/i18n';
import type { Food, Profile } from '../lib/types';

/** Yemek, profildeki alerjen ya da tercihe uymuyorsa tek satır uyarı; uyuyorsa hiçbir şey. Yemek seçilen her yerde aynı satır görünür. */
export function FitNote({ food, profile }: { food: Food; profile: Profile | null | undefined }) {
  const fit = foodFit(food, profile);
  if (!fits(fit)) {
    return (
      <span className="sub warn-text" style={{ display: 'block' }}>
        {fit.conflicts.length > 0 ? t('İçerir ya da içerebilir: {0}', fit.conflicts.map((a) => ALLERGEN_LABELS[a]).join(', ')) : fit.diet}
      </span>
    );
  }
  return fit.unknown ? <span className="sub" style={{ display: 'block' }}>{fit.unknown}</span> : null;
}
