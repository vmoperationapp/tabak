import { t } from '../lib/i18n';
import { useState } from 'react';
import { ALLERGEN_LABELS } from '../data/catalog';
import type { AllergenId, Food, FoodDiet, Micros } from '../lib/types';
import type { LabelResult, MainField } from '../lib/labelParser';
import { parseDecimal, toInputNumber } from '../lib/format';
import { db } from '../lib/db';
import { newId } from '../lib/ids';
import { saveCustomFood } from '../lib/repo';
import { useSetting } from '../hooks/useData';
import { useSave } from '../hooks/useSave';
import { Sheet } from './Sheet';
import { FieldError, NumberField } from './Fields';
import { LabelPaste, LabelReader } from './LabelReader';

type Basis = 'portion' | 'per100';

interface Errors {
  /** Kayıt yazılamadı */
  save?: string;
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
  barcode,
  onClose,
  onSaved,
}: {
  open: boolean;
  initial?: Food;
  initialName?: string;
  /** Barkodu bulunamayan ürün: yemeğe yazılır, aynı barkod bir dahaki sefere internetsiz bulunur */
  barcode?: string;
  onClose: () => void;
  onSaved: (f: Food) => void;
}) {
  return (
    <Sheet open={open} title={initial ? t('Özel yemeği düzenle') : t('Özel yemek ekle')} onClose={onClose}>
      {open && <CustomFoodForm initial={initial} initialName={initialName} barcode={barcode} onSaved={onSaved} />}
    </Sheet>
  );
}

function CustomFoodForm({ initial, initialName, barcode, onSaved }: { initial?: Food; initialName?: string; barcode?: string; onSaved: (f: Food) => void }) {
  const firstMeasure = initial?.measures[0];
  const [name, setName] = useState(initial?.name ?? initialName?.slice(0, 200) ?? '');
  const [basis, setBasis] = useState<Basis>(initial || barcode ? 'per100' : 'portion');
  const [portionLabel, setPortionLabel] = useState(firstMeasure?.label ?? t('porsiyon'));
  const [portionGrams, setPortionGrams] = useState(firstMeasure ? toInputNumber(firstMeasure.grams) : '');
  const [kcal, setKcal] = useState(initial ? toInputNumber(initial.per100.kcal) : '');
  const [protein, setProtein] = useState(initial ? toInputNumber(initial.per100.protein) : '');
  const [carb, setCarb] = useState(initial ? toInputNumber(initial.per100.carb) : '');
  const [fat, setFat] = useState(initial ? toInputNumber(initial.per100.fat) : '');
  const [diet, setDiet] = useState<FoodDiet | ''>(initial?.diet ?? (initial?.vegetarian ? 'vejetaryen' : ''));
  const [pork, setPork] = useState(initial?.pork ?? false);
  /** undefined: kullanıcı belirtmedi, "bilinmiyor" kalır */
  const [allergens, setAllergens] = useState<AllergenId[] | undefined>(initial?.allergens);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const save = useSave();
  const labelReading = useSetting('labelReadingEnabled', false);
  /** Etiketten okunamayan ana değerler: boş bırakılırsa 0 sayılmaz, istenir */
  const [unread, setUnread] = useState<MainField[]>([]);
  const [labelMicros, setLabelMicros] = useState<Micros>();

  function fillFromLabel(r: LabelResult) {
    const v = r.per100;
    const str = (n: number | undefined) => (n === undefined ? '' : toInputNumber(n));
    setBasis('per100');
    setKcal(str(v.kcal));
    setProtein(str(v.protein));
    setCarb(str(v.carb));
    setFat(str(v.fat));
    if (r.servingGrams && !portionGrams.trim()) setPortionGrams(toInputNumber(r.servingGrams));
    setUnread(r.missing);
    const m: Micros = {};
    if (v.fiber !== undefined) m.fiber = v.fiber;
    if (v.satFat !== undefined) m.satFat = v.satFat;
    // Etikette tuz yazar; sodyum = tuz / 2,5 (AB 1169/2011)
    if (v.salt !== undefined) m.sodium = Math.round((v.salt / 2.5) * 1000);
    setLabelMicros(Object.keys(m).length ? m : undefined);
    setErrors({});
  }

  /** Açılıp kapatılan alerjen "hiçbiri yok" demek değildir; yeni yemekte bilinmiyora döner */
  function toggleAllergen(a: AllergenId) {
    setAllergens((l = []) => {
      const next = l.includes(a) ? l.filter((x) => x !== a) : [...l, a];
      return next.length || initial?.allergens?.length ? next : undefined;
    });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const err: Errors = {};
    const g = parseDecimal(portionGrams);
    const k = parseDecimal(kcal);
    const opt = (s: string) => (s.trim() === '' ? 0 : parseDecimal(s));
    const p = opt(protein);
    const c = opt(carb);
    const f = opt(fat);

    if (!name.trim()) err.name = t('Yemeğin adını yazın.');
    if (!portionLabel.trim()) err.portionLabel = t('Ölçü adını yazın (ör. kase, dilim).');
    if (basis === 'portion' || portionGrams.trim()) {
      if (!Number.isFinite(g) || g <= 0 || g > 5000) err.portionGrams = t('1 ile 5.000 g arasında bir gramaj girin.');
    }
    const blank: Record<MainField, string> = { kcal, protein, carb, fat };
    for (const key of unread) if (!blank[key].trim()) err[key] = t('Etikette okunamadı; paketten yazın.');
    if (!err.kcal && (!Number.isFinite(k) || k < 0)) err.kcal = t('Enerji değerini sayı olarak girin.');
    if (!Number.isFinite(p) || p < 0) err.protein = t('Geçerli bir sayı girin.');
    if (!Number.isFinite(c) || c < 0) err.carb = t('Geçerli bir sayı girin.');
    if (!Number.isFinite(f) || f < 0) err.fat = t('Geçerli bir sayı girin.');

    if (Object.keys(err).length === 0) {
      const factor = basis === 'portion' ? 100 / g : 1;
      const per100 = { kcal: k * factor, protein: p * factor, carb: c * factor, fat: f * factor };
      if (per100.kcal > 900) err.kcal = t('100 g en çok 900 kcal olabilir. Gramajı ve değeri kontrol edin.');
      if (per100.protein + per100.carb + per100.fat > 100.5)
        err.total = t('Protein, karbonhidrat ve yağ toplamı porsiyon gramajından fazla olamaz.');
      if (Object.keys(err).length === 0) {
        setSaving(true);
        const measureGrams = Number.isFinite(g) && g > 0 ? g : 100;
        const label = portionLabel.trim();
        // Yemeğin öteki ölçüleri formda görünmez; düzenleyince silinmesin
        const measures = [{ ...(label === firstMeasure?.label ? firstMeasure : {}), label, grams: measureGrams }, ...(initial?.measures.slice(1) ?? [])];
        const ok = await save(async () => {
          const food = await db.transaction('rw', db.foods, async () => {
            const saved = await saveCustomFood({
              id: initial?.id ?? `ozel-${newId()}`,
              name: name.trim(),
              category: initial?.category ?? 'ana_yemek',
              per100: {
                kcal: Math.round(per100.kcal * 10) / 10,
                protein: Math.round(per100.protein * 10) / 10,
                carb: Math.round(per100.carb * 10) / 10,
                fat: Math.round(per100.fat * 10) / 10,
              },
              measures,
              vegetarian: diet === 'vejetaryen' || diet === 'vegan',
              ...(diet ? { diet, pork: diet === 'et' && pork } : {}),
              ...(labelMicros ? { micros: labelMicros } : {}),
              ...(allergens ? { allergens } : {}),
              // Alerjenlere dokunulmadıysa "bilgi eksik" işareti kalır
              ...(initial?.allergensPartial && allergens === initial.allergens ? { allergensPartial: true } : {}),
            });
            if (!barcode) return saved;
            await db.foods.update(saved.id, { barcode });
            return { ...saved, barcode };
          });
          onSaved(food);
        });
        if (!ok) {
          setSaving(false);
          // Ekranın altındaki bildirim bu sayfanın arkasında kalır
          setErrors({ save: t('Kaydedilemedi. Yeniden deneyin.') });
        }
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

  const unitWord = basis === 'portion' ? `1 ${portionLabel || t('porsiyon')}` : '100 g';

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="cf-name">{t('Yemeğin adı')}</label>
        <input
          id="cf-name"
          name="food-name"
          maxLength={200}
          type="text"
          autoComplete="off"
          value={name}
          placeholder={t('ör. Annemin mercimekli bulguru…')}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'cf-name-err' : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        <FieldError id="cf-name-err">{errors.name}</FieldError>
      </div>

      {labelReading && <LabelReader onResult={fillFromLabel} />}
      <LabelPaste onResult={fillFromLabel} />

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="field">
          <label htmlFor="cf-plabel">{t('Ölçü adı')}</label>
          <input
            id="cf-plabel"
            name="portion-label"
            maxLength={60}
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
          label={t('Ölçü gramajı')}
          unit="g"
          value={portionGrams}
          onChange={setPortionGrams}
          error={errors.portionGrams}
          placeholder={t('ör. 250…')}
        />
      </div>

      <fieldset>
        <legend>{t('Değerler neye göre?')}</legend>
        <div className="segmented">
          <label>
            <input type="radio" name="basis" checked={basis === 'portion'} onChange={() => setBasis('portion')} />{t('1 ölçü için')}</label>
          <label>
            <input type="radio" name="basis" checked={basis === 'per100'} onChange={() => setBasis('per100')} />{t('100 g için')}</label>
        </div>
      </fieldset>

      <NumberField name="kcal" label={t('Enerji ({0})', unitWord)} unit="kcal" value={kcal} onChange={setKcal} error={errors.kcal} />
      <div className="grid-3" style={{ marginTop: 4 }}>
        <NumberField name="protein" label={t('Protein')} unit="g" value={protein} onChange={setProtein} error={errors.protein} />
        <NumberField name="carb" label={t('Karb.')} unit="g" value={carb} onChange={setCarb} error={errors.carb} />
        <NumberField name="fat" label={t('Yağ')} unit="g" value={fat} onChange={setFat} error={errors.fat} />
      </div>
      {unread.length === 0 && <p className="hint" style={{ marginTop: 6 }}>{t('Boş bırakılan 0 sayılır.')}</p>}
      <FieldError id="cf-total-err">{errors.total}</FieldError>

      <div className="field" style={{ marginTop: 16 }}>
        <label htmlFor="cf-diet">{t('İçinde ne var? (isteğe bağlı)')}</label>
        <select id="cf-diet" name="diet" value={diet} onChange={(e) => setDiet(e.target.value as FoodDiet | '')}>
          <option value="">{t('Belirtmek istemiyorum')}</option>
          <option value="et">{t('Et, tavuk veya et suyu var')}</option>
          <option value="deniz">{t('Balık veya deniz ürünü var, et yok')}</option>
          <option value="vejetaryen">{t('Süt, yumurta veya bal var; et ve balık yok')}</option>
          <option value="vegan">{t('Hayvansal ürün yok (vegan)')}</option>
        </select>
      </div>
      {diet === 'et' && (
        <label className="choice" style={{ marginTop: 8 }}>
          <input type="checkbox" name="pork" checked={pork} onChange={(e) => setPork(e.target.checked)} />
          <span className="text">
            <strong>{t('Domuz eti içerir')}</strong>
          </span>
        </label>
      )}

      <details className="explain" open={!!allergens?.length}>
        <summary>{t('Alerjenler (isteğe bağlı)')}</summary>
        <div className="chips" role="group" aria-label={t('Alerjenler')}>
          {(Object.keys(ALLERGEN_LABELS) as AllergenId[]).map((a) => (
            <button key={a} type="button" className="chip" aria-pressed={!!allergens?.includes(a)} onClick={() => toggleAllergen(a)}>
              {ALLERGEN_LABELS[a]}
            </button>
          ))}
          <button type="button" className="chip" aria-pressed={allergens?.length === 0} onClick={() => setAllergens((l) => (l?.length === 0 ? undefined : []))}>
            {t('Hiçbiri yok')}
          </button>
        </div>
        <p className="hint" style={{ marginTop: 8 }}>{t('Seçmezseniz “alerjen bilgisi yok” yazar.')}</p>
      </details>

      <FieldError id="cf-save-err">{errors.save}</FieldError>
      <button type="submit" className="btn btn-primary btn-block btn-big" style={{ marginTop: 18 }} disabled={saving}>
        {saving ? t('Kaydediliyor…') : t('Yemeği kaydet')}
      </button>
    </form>
  );
}
