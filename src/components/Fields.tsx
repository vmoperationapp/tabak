import { lang, t } from '../lib/i18n';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { IconAlert, IconMinus, IconPlus } from './Icons';
import { fmt2, parseDecimal, setUnits, type Units } from '../lib/format';

export function FieldError({ id, children }: { id: string; children?: ReactNode }) {
  if (!children) return null;
  return (
    <p className="error-text" id={id}>
      <IconAlert />
      <span>{children}</span>
    </p>
  );
}

/**
 * Ondalık sayı alanı. type="number" yerine metin + inputMode="decimal" kullanılır;
 * böylece Türkçe klavyede virgül de nokta da çalışır.
 */
export function NumberField({
  label,
  value,
  onChange,
  unit,
  hint,
  error,
  name,
  placeholder,
  inputMode = 'decimal',
  id: idProp,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  unit?: string;
  hint?: ReactNode;
  error?: string;
  name: string;
  placeholder?: string;
  inputMode?: 'decimal' | 'numeric';
  id?: string;
}) {
  const auto = useId();
  const id = idProp ?? auto;
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const describedBy = [hint ? hintId : '', error ? errId : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && (
        <p className="hint" id={hintId}>
          {hint}
        </p>
      )}
      <div className={unit ? 'input-unit' : undefined}>
        <input
          id={id}
          name={name}
          type="text"
          inputMode={inputMode}
          autoComplete="off"
          enterKeyHint="done"
          value={value}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
        />
        {unit && (
          <span className="unit" aria-hidden="true">
            {unit}
          </span>
        )}
      </div>
      <FieldError id={errId}>{error}</FieldError>
    </div>
  );
}

/** Kilo ve boy birimi. Yalnız İngilizcede sorulur; Türkçede herkes kg ve cm kullanır. */
export function UnitPicker({ value, onChange }: { value: Units; onChange: (u: Units) => void }) {
  if (lang !== 'en') return null;
  const options: [Units, string][] = [
    ['metric', t('kg ve cm')],
    ['us', t('lb ve ft')],
  ];
  return (
    <fieldset>
      <legend>{t('Birimler')}</legend>
      <div className="segmented">
        {options.map(([u, label]) => (
          <label key={u}>
            <input
              type="radio"
              name="units"
              checked={value === u}
              onChange={() => {
                setUnits(u);
                onChange(u);
              }}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Stepper({
  label,
  value,
  onChange,
  step = 0.5,
  min = 0.25,
  max = 50,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  const id = useId();
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100));
  const [text, setText] = useState(() => fmt2(value));
  useEffect(() => {
    setText((t) => (parseDecimal(t) === value ? t : fmt2(value)));
  }, [value]);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="stepper">
        <button
          type="button"
          className="btn btn-secondary"
          aria-label={t('{0}: azalt', label)}
          onClick={() => onChange(clamp(value - step))}
          disabled={value <= min}
        >
          <IconMinus />
        </button>
        <input
          id={id}
          name={`${id}-qty`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const v = parseDecimal(e.target.value);
            if (Number.isFinite(v) && v > 0) onChange(clamp(v));
          }}
          onBlur={() => setText(fmt2(value))}
        />
        <button
          type="button"
          className="btn btn-secondary"
          aria-label={t('{0}: artır', label)}
          onClick={() => onChange(clamp(value + step))}
          disabled={value >= max}
        >
          <IconPlus />
        </button>
      </div>
    </div>
  );
}
