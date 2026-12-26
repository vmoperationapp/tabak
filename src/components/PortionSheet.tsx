import { t } from '../lib/i18n';
import { useState } from 'react';
import type { Food, MealItem } from '../lib/types';
import { GRAM_MEASURE, gramsFor, itemNutrients, makeItem, withMeasure } from '../lib/portions';
import { fmt0, fmt1, fmtKcal, parseDecimal, toInputNumber } from '../lib/format';
import { Sheet } from './Sheet';
import { NumberField, Stepper } from './Fields';
import { useFavorites } from '../hooks/useData';
import { keepUsdaFood, toggleFavorite } from '../lib/repo';
import { IconInfo, IconStar } from './Icons';

/** Kalemden, katalogda artık olmayan yemekler için geçici yemek tanımı üretir. */
export function foodFromItem(item: MealItem): Food {
  return {
    id: item.foodId,
    name: item.name,
    category: 'ana_yemek',
    per100: item.per100,
    measures: item.measureLabel === 'gram' ? [] : [{ label: item.measureLabel, grams: item.measureGrams }],
    vegetarian: true,
    source: 'ozel',
  };
}

export function PortionSheet({
  food,
  initial,
  submitLabel,
  onSubmit,
  onClose,
}: {
  food: Food | null;
  initial?: MealItem;
  /** Varsayılan "Öğüne ekle" yerine (tarif ve plan) */
  submitLabel?: string;
  onSubmit: (item: MealItem) => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!food} title={food?.name ?? ''} onClose={onClose}>
      {food && <PortionForm key={food.id + (initial?.uid ?? '')} food={food} initial={initial} submitLabel={submitLabel} onSubmit={onSubmit} />}
    </Sheet>
  );
}

const SOURCE_NOTE: Record<Food['source'], string> = {
  katalog: t('Değerler tahminidir; tarif, yağ miktarı ve porsiyona göre değişir.'),
  usda: t('Değerler USDA FoodData Central ortalamasıdır; marka ve tarife göre değişir.'),
  off: t('Değerler Open Food Facts’ten gelir; gönüllüler girdiği için paketle karşılaştırın.'),
  ozel: t('Bu sizin eklediğiniz bir yemek; değerler girdiğiniz bilgilere dayanır.'),
};

function FavoriteButton({ food }: { food: Food }) {
  const foodId = food.id;
  const on = useFavorites().includes(foodId);
  return (
    <button type="button" className="btn btn-quiet" aria-pressed={on} onClick={() => void keepUsdaFood(food).then(() => toggleFavorite(foodId))}>
      <IconStar filled={on} />
      {on ? t('Favorilerden çıkar') : t('Favorilere ekle')}
    </button>
  );
}

function PortionForm({ food, initial, submitLabel, onSubmit }: { food: Food; initial?: MealItem; submitLabel?: string; onSubmit: (item: MealItem) => void }) {
  const initialMeasure: number | 'gram' = (() => {
    if (!initial) return food.measures.length ? 0 : 'gram';
    if (initial.measureLabel === 'gram') return 'gram';
    const i = food.measures.findIndex((m) => m.grams === initial.measureGrams);
    return i >= 0 ? i : 'gram';
  })();
  const [measure, setMeasure] = useState<number | 'gram'>(initialMeasure);
  const [qty, setQty] = useState(initial && initialMeasure !== 'gram' ? initial.quantity : 1);
  const [gramText, setGramText] = useState(
    initial ? toInputNumber(initial.grams) : String(food.measures[0]?.grams ?? 100),
  );
  const [error, setError] = useState<string>();

  const gramValue = parseDecimal(gramText);
  const m = measure === 'gram' ? GRAM_MEASURE : food.measures[measure];
  const grams = measure === 'gram' ? (Number.isFinite(gramValue) ? gramValue : 0) : gramsFor(m.grams, qty);
  const preview = itemNutrients({ ...makeItem(food, 'gram', grams), grams });

  function submit() {
    if (measure === 'gram' && (!Number.isFinite(gramValue) || gramValue <= 0 || gramValue > 5000)) {
      setError(t('0 ile 5.000 g arasında bir miktar girin.'));
      return;
    }
    let item: MealItem;
    if (initial) {
      item =
        measure === 'gram'
          ? withMeasure(initial, 'gram', 1, gramValue)
          : withMeasure(initial, m.label, m.grams, qty);
      item = { ...item, per100: food.per100, name: food.name };
    } else {
      item = measure === 'gram' ? makeItem(food, 'gram', gramValue) : makeItem(food, measure, qty);
    }
    onSubmit(item);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <fieldset style={{ marginTop: 0 }}>
        <legend>{t('Ölçü')}</legend>
        <div className="choices">
          {food.measures.map((ms, i) => (
            <label className="choice" key={ms.label + i}>
              <input type="radio" name="measure" checked={measure === i} onChange={() => setMeasure(i)} />
              <span className="text">
                <strong>{ms.label}</strong>
                <span>{t('1 {0} ≈ {1} g (varsayım)', ms.label, fmt1(ms.grams))}</span>
              </span>
            </label>
          ))}
          <label className="choice">
            <input
              type="radio"
              name="measure"
              checked={measure === 'gram'}
              onChange={() => {
                setMeasure('gram');
                setGramText(toInputNumber(grams));
              }}
            />
            <span className="text">
              <strong>{t('Gram')}</strong>
              <span>{t('Tartarak girin')}</span>
            </span>
          </label>
        </div>
      </fieldset>

      {measure === 'gram' ? (
        <NumberField name="grams" label={t('Miktar')} unit="g" value={gramText} onChange={(v) => { setGramText(v); setError(undefined); }} error={error} />
      ) : (
        <div style={{ marginTop: 16 }}>
          <Stepper label={t('Kaç {0}?', m.label)} value={qty} onChange={setQty} step={0.5} min={0.25} max={40} />
        </div>
      )}

      <dl className="nutri-facts" aria-live="polite">
        <div>
          <dt>{t('Enerji')}</dt>
          <dd>{fmt0(preview.kcal)}</dd>
        </div>
        <div>
          <dt>{t('Protein')}</dt>
          <dd>{fmt1(preview.protein)} g</dd>
        </div>
        <div>
          <dt>{t('Karb.')}</dt>
          <dd>{fmt1(preview.carb)} g</dd>
        </div>
        <div>
          <dt>{t('Yağ')}</dt>
          <dd>{fmt1(preview.fat)} g</dd>
        </div>
      </dl>
      <p className="muted small" style={{ marginTop: 6 }}>{t('Toplam {0} g, enerji kcal cinsinden. 100 g için {1}.', fmt1(grams), fmtKcal(food.per100.kcal))}</p>

      <p className="note" style={{ marginTop: 12 }}>
        <IconInfo />
        <span>
          {food.note ? `${food.note} ` : ''}
          {SOURCE_NOTE[food.source]}
        </span>
      </p>

      <button type="submit" className="btn btn-primary btn-block btn-big" style={{ marginTop: 16 }}>
        {submitLabel ?? (initial ? t('Porsiyonu güncelle') : t('Öğüne ekle'))}
      </button>
      {!food.id.startsWith('malz-') && (
        <div style={{ marginTop: 8, textAlign: 'center' }}>
          <FavoriteButton food={food} />
        </div>
      )}
    </form>
  );
}
