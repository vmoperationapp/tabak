import { itemName } from '../data/foodNames';
import { lang, t } from './i18n';
import { itemMicros, MICRO_INFO } from './micros';
import { itemNutrients } from './portions';
import { MEAL_TYPE_LABELS } from './suggestions';
import { MICRO_KEYS, type Meal } from './types';

/**
 * Öğün kayıtlarını hesap tablosuna aktarır. Türkçede ayırıcı `;` ve ondalık virgüldür (Türkçe Excel).
 * `=`, `+`, `-`, `@` ile başlayan metin formül sayılmasın diye başına kesme işareti konur.
 */
const sep = lang === 'en' ? ',' : ';';
const number = (n: number | undefined, digits = 1): string => (n === undefined ? '' : lang === 'en' ? n.toFixed(digits) : n.toFixed(digits).replace('.', ','));

export function csvText(s: string): string {
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[";,\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function mealsToCsv(meals: Meal[]): string {
  const head = [t('Tarih'), t('Saat'), t('Öğün'), t('Yemek'), t('Gram'), 'kcal', `${t('Protein')} (g)`, `${t('Karbonhidrat')} (g)`, `${t('Yağ')} (g)`, ...MICRO_KEYS.map((k) => `${MICRO_INFO[k].label} (${MICRO_INFO[k].unit})`)];
  const rows = [...meals]
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
    .flatMap((m) =>
      m.items.map((it) => {
        const n = itemNutrients(it);
        const micro = itemMicros(it);
        return [
          m.date, m.time, csvText(MEAL_TYPE_LABELS[m.type]), csvText(itemName(it)), number(it.grams), number(n.kcal, 0), number(n.protein), number(n.carb), number(n.fat),
          ...MICRO_KEYS.map((k) => number(micro?.[k] === undefined ? undefined : (micro[k]! * it.grams) / 100, 2)),
        ];
      }),
    );
  // BOM: Excel dosyayı UTF-8 olarak açsın
  return `\uFEFF${[head.map(csvText), ...rows].map((r) => r.join(sep)).join('\r\n')}\r\n`;
}
