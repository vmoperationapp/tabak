import { useState } from 'react';
import type { Food } from '../lib/types';
import { parseDecimal, toInputNumber } from '../lib/format';
import { newId } from '../lib/ids';
import { saveCustomFood } from '../lib/repo';
import { Sheet } from './Sheet';
import { FieldError, NumberField } from './Fields';

type Basis = 'portion' | 'per100';

interface Errors {
  name?: string;
  portionLabel?: string;
  portionGrams?: string;
  kcal?: string;
  protein?: string;
  carb?: string;
  fat?: string;
  total?: string;
}

/** Katalogda olmayan yemeği ekleme/düzenleme formu. Değerler 100 g'a çevrilip saklanır. */
export function CustomFoodSheet({
  open,
  initial,
  initialName,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial?: Food;
  initialName?: string;
  onClose: () => void;
  onSaved: (f: Food) => void;
}) {
  return (
    <Sheet open={open} title={initial ? 'Özel yemeği düzenle' : 'Özel yemek ekle'} onClose={onClose}>
      {open && <CustomFoodForm initial={initial} initialName={initialName} onSaved={onSaved} />}
    </Sheet>
  );
}

function CustomFoodForm({ initial, initialName, onSaved }: { initial?: Food; initialName?: string; onSaved: (f: Food) => void }) {
  const firstMeasure = initial?.measures[0];
  const [name, setName] = useState(initial?.name ?? initialName ?? '');
  const [basis, setBasis] = useState<Basis>(initial ? 'per100' : 'portion');
  const [portionLabel, setPortionLabel] = useState(firstMeasure?.label ?? 'porsiyon');
  const [portionGrams, setPortionGrams] = useState(firstMeasure ? toInputNumber(firstMeasure.grams) : '');
  const [kcal, setKcal] = useState(initial ? toInputNumber(initial.per100.kcal) : '');
  const [protein, setProtein] = useState(initial ? toInputNumber(initial.per100.protein) : '');
  const [carb, setCarb] = useState(initial ? toInputNumber(initial.per100.carb) : '');
  const [fat, setFat] = useState(initial ? toInputNumber(initial.per100.fat) : '');
  const [vegetarian, setVegetarian] = useState(initial?.vegetarian ?? false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const err: Errors = {};
    const g = parseDecimal(portionGrams);
    const k = parseDecimal(kcal);
    const opt = (s: string) => (s.trim() === '' ? 0 : parseDecimal(s));
    const p = opt(protein);
    const c = opt(carb);
    const f = opt(fat);

    if (!name.trim()) err.name = 'Yemeğin adını yazın.';
    if (!portionLabel.trim()) err.portionLabel = 'Ölçü adını yazın (ör. kase, dilim).';
    if (basis === 'portion' || portionGrams.trim()) {
      if (!Number.isFinite(g) || g <= 0 || g > 5000) err.portionGrams = '1 ile 5.000 g arasında bir gramaj girin.';
    }
    if (!Number.isFinite(k) || k < 0) err.kcal = 'Enerji değerini sayı olarak girin.';
    if (!Number.isFinite(p) || p < 0) err.protein = 'Geçerli bir sayı girin.';
    if (!Number.isFinite(c) || c < 0) err.carb = 'Geçerli bir sayı girin.';
    if (!Number.isFinite(f) || f < 0) err.fat = 'Geçerli bir sayı girin.';

    if (Object.keys(err).length === 0) {
      const factor = basis === 'portion' ? 100 / g : 1;
      const per100 = { kcal: k * factor, protein: p * factor, carb: c * factor, fat: f * factor };
      if (per100.kcal > 1000) err.kcal = '100 g için enerji 1.000 kcal’yi geçemez; gramajı ve değeri kontrol edin.';
      if (per100.protein + per100.carb + per100.fat > 100.5)
        err.total = 'Protein, karbonhidrat ve yağ toplamı porsiyon gramajından fazla olamaz.';
      if (Object.keys(err).length === 0) {
        setSaving(true);
        const measureGrams = Number.isFinite(g) && g > 0 ? g : 100;
        const food = await saveCustomFood({
          id: initial?.id ?? `ozel-${newId()}`,
          name: name.trim(),
          category: initial?.category ?? 'ana_yemek',
          per100: {
            kcal: Math.round(per100.kcal * 10) / 10,
            protein: Math.round(per100.protein * 10) / 10,
            carb: Math.round(per100.carb * 10) / 10,
            fat: Math.round(per100.fat * 10) / 10,
          },
          measures: [{ label: portionLabel.trim(), grams: measureGrams }],
          vegetarian,
        });
        setSaving(false);
        onSaved(food);
        return;
      }
    }
    setErrors(err);
    // İlk hatalı alana odaklan
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]');
      el?.focus();
    });
  }

  const unitWord = basis === 'portion' ? `1 ${portionLabel || 'porsiyon'}` : '100 g';

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="cf-name">Yemeğin adı</label>
        <input
          id="cf-name"
          name="food-name"
          type="text"
          autoComplete="off"
          value={name}
          placeholder="ör. Annemin mercimekli bulguru…"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'cf-name-err' : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        <FieldError id="cf-name-err">{errors.name}</FieldError>
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="field">
          <label htmlFor="cf-plabel">Ölçü adı</label>
          <input
            id="cf-plabel"
            name="portion-label"
            type="text"
            autoComplete="off"
            value={portionLabel}
            aria-invalid={errors.portionLabel ? true : undefined}
            onChange={(e) => setPortionLabel(e.target.value)}
          />
          <FieldError id="cf-plabel-err">{errors.portionLabel}</FieldError>
        </div>
        <NumberField
          name="portion-grams"
          label="Ölçü gramajı"
          unit="g"
          value={portionGrams}
          onChange={setPortionGrams}
          error={errors.portionGrams}
          placeholder="ör. 250…"
        />
      </div>

      <fieldset>
        <legend>Değerler neye göre?</legend>
        <div className="segmented">
          <label>
            <input type="radio" name="basis" checked={basis === 'portion'} onChange={() => setBasis('portion')} />1 ölçü için
          </label>
          <label>
            <input type="radio" name="basis" checked={basis === 'per100'} onChange={() => setBasis('per100')} />
            100 g için
          </label>
        </div>
        <p className="hint" style={{ marginTop: 6 }}>
          Paket etiketindeki değerler genellikle 100 g içindir.
        </p>
      </fieldset>

      <NumberField name="kcal" label={`Enerji (${unitWord})`} unit="kcal" value={kcal} onChange={setKcal} error={errors.kcal} />
      <div className="grid-3" style={{ marginTop: 4 }}>
        <NumberField name="protein" label="Protein" unit="g" value={protein} onChange={setProtein} error={errors.protein} />
        <NumberField name="carb" label="Karb." unit="g" value={carb} onChange={setCarb} error={errors.carb} />
        <NumberField name="fat" label="Yağ" unit="g" value={fat} onChange={setFat} error={errors.fat} />
      </div>
      <p className="hint" style={{ marginTop: 6 }}>
        Bilmediğiniz makroları boş bırakabilirsiniz; 0 kabul edilir.
      </p>
      <FieldError id="cf-total-err">{errors.total}</FieldError>

      <label className="choice" style={{ marginTop: 16 }}>
        <input type="checkbox" name="vegetarian" checked={vegetarian} onChange={(e) => setVegetarian(e.target.checked)} />
        <span className="text">
          <strong>Et ve balık içermiyor</strong>
          <span>Vejetaryen önerilerde kullanılır.</span>
        </span>
      </label>

      <button type="submit" className="btn btn-primary btn-block btn-big" style={{ marginTop: 18 }} disabled={saving}>
        {saving ? 'Kaydediliyor…' : 'Yemeği kaydet'}
      </button>
    </form>
  );
}
