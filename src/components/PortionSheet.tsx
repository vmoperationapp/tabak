import { t } from '../lib/i18n';
import { useId, useState } from 'react';
import type { Food, MealItem } from '../lib/types';
import { GRAM_MEASURE, gramsFor, itemNutrients, makeItem, measureName, portionError, withMeasure } from '../lib/portions';
import { fmt0, fmt1, fmtKcal, parseDecimal, toInputNumber } from '../lib/format';
import { Sheet } from './Sheet';
import { FieldError, NumberField } from './Fields';
import { FitNote } from './FitNote';
import { useFavorites, useProfile } from '../hooks/useData';
import { useSave } from '../hooks/useSave';
import { keepFavorite, toggleFavorite } from '../lib/repo';
import { IconEdit, IconInfo, IconMinus, IconPlus, IconStar } from './Icons';

export function PortionSheet({
  food,
  initial,
  submitLabel,
  onSubmit,
  onSwap,
  onClose,
}: {
  food: Food | null;
  initial?: MealItem;
  /** Varsayılan "Öğüne ekle" yerine (tarif ve plan) */
  submitLabel?: string;
  onSubmit: (item: MealItem) => void;
  /** Kalemin yemeği de değiştirilebiliyorsa */
  onSwap?: () => void;
  onClose: () => void;
}) {
  const formId = useId();
  return (
    <Sheet
      open={!!food}
      title={food?.name ?? ''}
      onClose={onClose}
      footer={
        // Alt şeritte: küçük ekranda da kaydırmadan görünür
        <button type="submit" form={formId} className="btn btn-primary btn-big">
          {submitLabel ?? (initial ? t('Porsiyonu güncelle') : t('Öğüne ekle'))}
        </button>
      }
    >
      {food && <PortionForm key={food.id + (initial?.uid ?? '')} id={formId} food={food} initial={initial} onSubmit={onSubmit} onSwap={onSwap} />}
    </Sheet>
  );
}

const SOURCE_NOTE: Record<Food['source'], string> = {
  katalog: t('Değerler tahminidir.'),
  usda: t('Değerler tahminidir (USDA).'),
  off: t('Kaynak: Open Food Facts. Paketle karşılaştırın.'),
  ozel: '',
};

/** Eksi ve artılı sayı alanı. Yazılanı kendiliğinden düzeltmez; yanlışsa kaydederken söylenir. */
export function QuantityField({ label, value, onChange, step, min, error }: { label: string; value: string; onChange: (v: string) => void; step: number; min: number; error?: string }) {
  const id = useId();
  const n = parseDecimal(value);
  const move = (dir: 1 | -1) => onChange(toInputNumber(Number.isFinite(n) ? Math.max(min, n + dir * step) : min, 3));
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="stepper">
        <button type="button" className="btn btn-secondary" aria-label={t('{0}: azalt', label)} onClick={() => move(-1)} disabled={n <= min}>
          <IconMinus />
        </button>
        <input
          id={id}
          name="quantity"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" className="btn btn-secondary" aria-label={t('{0}: artır', label)} onClick={() => move(1)}>
          <IconPlus />
        </button>
      </div>
      <FieldError id={`${id}-err`}>{error}</FieldError>
    </div>
  );
}

function FavoriteButton({ food }: { food: Food }) {
  const save = useSave();
  const on = useFavorites().includes(food.id);
  return (
    <button type="button" className="btn btn-quiet" aria-pressed={on} onClick={() => void save(() => keepFavorite(food).then(() => toggleFavorite(food.id)))}>
      <IconStar filled={on} />
      {on ? t('Favorilerden çıkar') : t('Favorilere ekle')}
    </button>
  );
}

function PortionForm({ id, food, initial, onSubmit, onSwap }: { id: string; food: Food; initial?: MealItem; onSubmit: (item: MealItem) => void; onSwap?: () => void }) {
  const profile = useProfile();
  const initialMeasure: number | 'gram' = (() => {
    if (!initial) return food.measures.length ? 0 : 'gram';
    if (initial.measureLabel === 'gram') return 'gram';
    const i = food.measures.findIndex((m) => m.grams === initial.measureGrams);
    return i >= 0 ? i : 'gram';
  })();
  const [measure, setMeasure] = useState<number | 'gram'>(initialMeasure);
  const [qtyText, setQtyText] = useState(toInputNumber(initial && initialMeasure !== 'gram' ? initial.quantity : 1, 3));
  const [gramText, setGramText] = useState(
    initial ? toInputNumber(initial.grams) : String(food.measures[0]?.grams ?? 100),
  );
  const [error, setError] = useState<string>();
  const [weigh, setWeigh] = useState(false);
  const [gross, setGross] = useState('');
  const [tare, setTare] = useState('');
  const usingScale = measure === 'gram' && weigh;
  const full = parseDecimal(gross);
  const empty = parseDecimal(tare);

  const m = measure === 'gram' ? GRAM_MEASURE : food.measures[measure];
  const quantity = usingScale ? Math.round((full - empty) * 1000) / 1000 : parseDecimal(measure === 'gram' ? gramText : qtyText);
  const problem = usingScale && !(empty >= 0 && full > empty)
    ? t('Dolu tabak boş tabaktan ağır olmalı.')
    : portionError(quantity, m.grams);
  const grams = problem ? 0 : gramsFor(m.grams, quantity);
  const preview = itemNutrients(makeItem(food, 'gram', grams));
  const note = [food.note, SOURCE_NOTE[food.source]].filter(Boolean).join(' ');

  function submit() {
    if (problem) {
      setError(problem);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]')?.focus());
      return;
    }
    onSubmit(initial ? { ...withMeasure(initial, m.label, m.grams, quantity), per100: food.per100, name: food.name } : makeItem(food, measure, quantity));
  }

  return (
    <form
      id={id}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <FitNote food={food} profile={profile} />
      <fieldset style={{ marginTop: 0 }}>
        <legend>{t('Ölçü')}</legend>
        <div className="choices">
          {food.measures.map((ms, i) => (
            <label className="choice" key={ms.label + i}>
              <input
                type="radio"
                name="measure"
                checked={measure === i}
                onChange={() => {
                  setMeasure(i);
                  setError(undefined);
                }}
              />
              <span className="text">
                <strong>{measureName(ms.label)}</strong>
                <span>{t('1 {0} ≈ {1} g', measureName(ms.label), fmt1(ms.grams))}</span>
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
                if (!problem) setGramText(toInputNumber(grams));
                setError(undefined);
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
        <>
          <label className="choice">
            <input type="checkbox" checked={weigh} onChange={e => {
              if (weigh && !problem) setGramText(toInputNumber(grams));
              setWeigh(e.target.checked);
              setError(undefined);
            }} />
            {t('Boş tabak ağırlığını çıkar')}
          </label>
          {weigh ? (
            <>
              <NumberField name="gross" label={t('Dolu tabak')} unit="g" value={gross} onChange={v => { setGross(v); setError(undefined); }} error={error} />
              <NumberField name="tare" label={t('Boş tabak')} unit="g" value={tare} onChange={v => { setTare(v); setError(undefined); }} />
              <p role="status">{!problem && t('Net miktar: {0} g', fmt1(grams))}</p>
            </>
          ) : (
            <NumberField name="grams" label={t('Miktar')} unit="g" value={gramText} onChange={(v) => { setGramText(v); setError(undefined); }} error={error} />
          )}
        </>
      ) : (
        <div style={{ marginTop: 16 }}>
          <QuantityField label={t('Kaç {0}?', measureName(m.label))} value={qtyText} onChange={(v) => { setQtyText(v); setError(undefined); }} step={0.5} min={0.25} error={error} />
        </div>
      )}

      <dl className="nutri-facts" aria-live="polite">
        <div>
          <dt>{t('kcal')}</dt>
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
      <p className="muted small" style={{ marginTop: 6 }}>{t('Toplam {0} g. 100 g için {1}.', fmt1(grams), fmtKcal(food.per100.kcal))}</p>

      {note && (
        <p className="note" style={{ marginTop: 12 }}>
          <IconInfo />
          <span>{note}</span>
        </p>
      )}

      <div className="row-actions" style={{ marginTop: 8 }}>
        {onSwap && (
          <button type="button" className="btn btn-quiet" onClick={onSwap}>
            <IconEdit />
            {t('Yemeği değiştir')}
          </button>
        )}
        {!food.id.startsWith('malz-') && <FavoriteButton food={food} />}
      </div>
    </form>
  );
}
