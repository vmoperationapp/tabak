import { useState } from 'react';
import type { Food, MealItem } from '../lib/types';
import { GRAM_MEASURE, gramsFor, itemNutrients, makeItem, withMeasure } from '../lib/portions';
import { fmt0, fmt1, fmtKcal, parseDecimal, toInputNumber } from '../lib/format';
import { Sheet } from './Sheet';
import { NumberField, Stepper } from './Fields';
import { IconInfo } from './Icons';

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
  onSubmit,
  onClose,
}: {
  food: Food | null;
  initial?: MealItem;
  onSubmit: (item: MealItem) => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!food} title={food?.name ?? ''} onClose={onClose}>
      {food && <PortionForm key={food.id + (initial?.uid ?? '')} food={food} initial={initial} onSubmit={onSubmit} />}
    </Sheet>
  );
}

function PortionForm({ food, initial, onSubmit }: { food: Food; initial?: MealItem; onSubmit: (item: MealItem) => void }) {
  const initialMeasure: number | 'gram' = (() => {
    if (!initial) return food.measures.length ? 0 : 'gram';
    if (initial.measureLabel === 'gram') return 'gram';
    const i = food.measures.findIndex((m) => m.label === initial.measureLabel && m.grams === initial.measureGrams);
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
      setError('0 ile 5.000 g arasında bir miktar girin.');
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
        <legend>Ölçü</legend>
        <div className="choices">
          {food.measures.map((ms, i) => (
            <label className="choice" key={ms.label + i}>
              <input type="radio" name="measure" checked={measure === i} onChange={() => setMeasure(i)} />
              <span className="text">
                <strong>{ms.label}</strong>
                <span>1 {ms.label} ≈ {fmt1(ms.grams)} g (varsayım)</span>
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
              <strong>Gram</strong>
              <span>Tartarak girin</span>
            </span>
          </label>
        </div>
      </fieldset>

      {measure === 'gram' ? (
        <NumberField name="grams" label="Miktar" unit="g" value={gramText} onChange={(v) => { setGramText(v); setError(undefined); }} error={error} />
      ) : (
        <div style={{ marginTop: 16 }}>
          <Stepper label={`Kaç ${m.label}?`} value={qty} onChange={setQty} step={0.5} min={0.25} max={40} />
        </div>
      )}

      <dl className="nutri-facts" aria-live="polite">
        <div>
          <dt>Enerji</dt>
          <dd>{fmt0(preview.kcal)}</dd>
        </div>
        <div>
          <dt>Protein</dt>
          <dd>{fmt1(preview.protein)} g</dd>
        </div>
        <div>
          <dt>Karb.</dt>
          <dd>{fmt1(preview.carb)} g</dd>
        </div>
        <div>
          <dt>Yağ</dt>
          <dd>{fmt1(preview.fat)} g</dd>
        </div>
      </dl>
      <p className="muted small" style={{ marginTop: 6 }}>
        Toplam {fmt1(grams)} g, enerji kcal cinsinden. 100 g için {fmtKcal(food.per100.kcal)}.
      </p>

      <p className="note" style={{ marginTop: 12 }}>
        <IconInfo />
        <span>
          {food.note ? `${food.note} ` : ''}
          {food.source === 'katalog'
            ? 'Değerler tahminidir; tarif, yağ miktarı ve porsiyona göre değişir.'
            : 'Bu sizin eklediğiniz bir yemek; değerler girdiğiniz bilgilere dayanır.'}
        </span>
      </p>

      <button type="submit" className="btn btn-primary btn-block btn-big" style={{ marginTop: 16 }}>
        {initial ? 'Porsiyonu güncelle' : 'Öğüne ekle'}
      </button>
    </form>
  );
}
