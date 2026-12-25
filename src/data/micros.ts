import { MICRO_KEYS, type Micros, type Nutrients } from '../lib/types';
import data from './micros.json' with { type: 'json' };

/** Gömülü yemeklerin 100 g'daki lif, vitamin ve mineralleri (USDA). scripts/build-micros.mjs üretir; elle değiştirmeyin. */
type Row = (number | null)[];

const toMicros = (row: Row): Micros =>
  Object.fromEntries(
    MICRO_KEYS.flatMap((k) => {
      const v = row[data.keys.indexOf(k)];
      return typeof v === 'number' ? [[k, v]] : [];
    }),
  );

export const MICROS_BY_FOOD: ReadonlyMap<string, Micros> = new Map(Object.entries(data.foods as Record<string, Row>).map(([id, row]) => [id, toMicros(row)]));

/** Çiğ malzemeler: ilk dört sayı kcal, protein, karbonhidrat (lif hariç), yağ */
export const INGREDIENT_NUTRITION: ReadonlyMap<string, { per100: Nutrients; micros: Micros }> = new Map(
  Object.entries(data.ingredients as Record<string, Row>).map(([id, row]) => {
    const [kcal, protein, carb, fat] = row as number[];
    return [id, { per100: { kcal, protein, carb, fat }, micros: toMicros(row.slice(4)) }];
  }),
);
