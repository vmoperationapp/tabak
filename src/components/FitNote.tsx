import { ALLERGEN_LABELS } from '../data/catalog';
import { fits, foodFit } from '../lib/foodFit';
import { t } from '../lib/i18n';
import { foodFromItem } from '../lib/portions';
import type { AllergenId, Food, MealItem, Profile } from '../lib/types';

const contains = (l: AllergenId[]) => t('İçerir ya da içerebilir: {0}', l.map((a) => ALLERGEN_LABELS[a]).join(', '));

/** Yemek, profildeki alerjen ya da tercihe uymuyorsa ya da bilgisi eksikse uyarı; uyuyorsa hiçbir şey. Yemek seçilen her yerde aynı satır görünür. */
export function FitNote({ food, profile }: { food: Food; profile: Profile | null | undefined }) {
  const fit = foodFit(food, profile);
  const text = [
    fit.conflicts.length > 0 ? contains(fit.conflicts) : fit.diet,
    fit.unknown,
  ].filter(Boolean).join('. ');
  return text ? <span className={fits(fit) ? 'sub' : 'sub warn-text'} style={{ display: 'block' }}>{text}</span> : null;
}

/** Öğünün içindeki yemeklerin uyarısı tek yerde. Silinmiş yemeğin bilgisi eksik sayılır; profil öğünden sonra değişmiş olabilir. */
export function MealFitNote({ items, foods, profile }: { items: MealItem[]; foods: Map<string, Food>; profile: Profile | null | undefined }) {
  const all = items.map((i) => foodFit(foods.get(i.foodId) ?? foodFromItem(i), profile));
  const conflicts = [...new Set(all.flatMap((f) => f.conflicts))];
  const unfit = conflicts.length ? contains(conflicts) : all.find((f) => f.diet)?.diet;
  // Bilgisi eksik yemeğin kendi beslenme biçimi uyarısı, başka yemeğinkinin arkasında kaybolmaz
  const unsure = all.find((f) => f.unknown);
  const rest = [!unsure?.conflicts.length && unsure?.diet !== unfit && unsure?.diet, unsure?.unknown].filter(Boolean);
  return (
    <>
      {unfit && <span className="sub warn-text" style={{ display: 'block' }}>{unfit}</span>}
      {rest.length > 0 && <span className={rest.length > 1 ? 'sub warn-text' : 'sub'} style={{ display: 'block' }}>{rest.join('. ')}</span>}
    </>
  );
}
