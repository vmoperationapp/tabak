import { fits, foodFit, warnings } from '../lib/foodFit';
import { foodFromItem } from '../lib/portions';
import type { Food, MealItem, Profile } from '../lib/types';

/** Yemek, profildeki alerjen ya da tercihe uymuyorsa ya da bilgisi eksikse uyarı; uyuyorsa hiçbir şey. Yemek seçilen her yerde aynı satır görünür. */
export function FitNote({ food, profile }: { food: Food; profile: Profile | null | undefined }) {
  const fit = foodFit(food, profile);
  const { known, unmarked, gaps } = warnings([fit]);
  const text = [known, unmarked, ...gaps].filter(Boolean).join('. ');
  return text ? <span className={fits(fit) ? 'sub' : 'sub warn-text'} style={{ display: 'block' }}>{text}</span> : null;
}

/** Öğünün içindeki yemeklerin uyarısı tek yerde. Silinmiş yemeğin bilgisi eksik sayılır; profil öğünden sonra değişmiş olabilir. */
export function MealFitNote({ items, foods, profile }: { items: MealItem[]; foods: Map<string, Food>; profile: Profile | null | undefined }) {
  const { known, unmarked, gaps } = warnings(items.map((i) => foodFit(foods.get(i.foodId) ?? foodFromItem(i), profile)));
  const unfit = known ?? unmarked;
  // Bilgisi eksik yemeğin kendi beslenme biçimi uyarısı, başka yemeğinkinin arkasında kaybolmaz
  const rest = [known && unmarked, ...gaps].filter(Boolean);
  return (
    <>
      {unfit && <span className="sub warn-text" style={{ display: 'block' }}>{unfit}</span>}
      {rest.length > 0 && <span className={known && unmarked ? 'sub warn-text' : 'sub'} style={{ display: 'block' }}>{rest.join('. ')}</span>}
    </>
  );
}
