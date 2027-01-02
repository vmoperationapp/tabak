import { t } from '../lib/i18n';
import { useState } from 'react';
import { ALLERGEN_LABELS } from '../data/catalog';
import type { AllergenId, Food, FoodDiet, Micros } from '../lib/types';
import type { LabelResult, MainField } from '../lib/labelParser';
import { amountPer100, amountText, amountValue, per100Amount, switchAmount, type Amount, type Basis } from '../lib/basis';
import { parseDecimal, toInputNumber } from '../lib/format';
import { db } from '../lib/db';
import { newId } from '../lib/ids';
import { saveCustomFood } from '../lib/repo';
import { useSetting } from '../hooks/useData';
import { useSave } from '../hooks/useSave';
import { Sheet } from './Sheet';
import { SheetGuard } from './SheetGuard';
import { FieldError, NumberField } from './Fields';
import { LabelPaste, LabelReader } from './LabelReader';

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
  const [amounts, setAmounts] = useState<Record<MainField, Amount>>(() => {
    const at = (key: MainField): Amount => (initial ? per100Amount(initial.per100[key]) : { text: '', basis });
    return { kcal: at('kcal'), protein: at('protein'), carb: at('carb'), fat: at('fat') };
  });
  const [diet, setDiet] = useState<FoodDiet | ''>(initial?.diet ?? (initial?.vegetarian ? 'vejetaryen' : ''));
  /** undefined: kayıtta bilinmiyor; dokunulmadıkça öyle kalır */
  const [pork, setPork] = useState(initial ? initial.pork : false);
  /** undefined: kullanıcı belirtmedi, "bilinmiyor" kalır */
  const [allergens, setAllergens] = useState<AllergenId[] | undefined>(initial?.allergens);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const save = useSave();
  const labelReading = useSetting('labelReadingEnabled', false);
  /** Etiketten okunamayan ana değerler: boş bırakılırsa 0 sayılmaz, istenir */
  const [unread, setUnread] = useState<MainField[]>([]);
  const [labelMicros, setLabelMicros] = useState<Micros>();

  const answers = JSON.stringify([name, portionLabel, portionGrams, Object.values(amounts).map((a) => a.text), diet, !!pork, allergens]);
  const [initialAnswers] = useState(answers);

  /** Dokunulmayan ölçü gramı, alanda yuvarlanmış görünse de kayıttaki gibi kalır */
  const grams = firstMeasure && portionGrams === toInputNumber(firstMeasure.grams) ? firstMeasure.grams : parseDecimal(portionGrams);
  const show = (key: MainField) => amountText(amounts[key], basis, grams);
  const write = (key: MainField) => (text: string) => setAmounts((a) => ({ ...a, [key]: { text, basis } }));

  function switchTo(next: Basis) {
    setBasis(next);
    setAmounts((a) => ({ kcal: switchAmount(a.kcal, next, grams), protein: switchAmount(a.protein, next, grams), carb: switchAmount(a.carb, next, grams), fat: switchAmount(a.fat, next, grams) }));
  }

  function fillFromLabel(r: LabelResult) {
    const v = r.per100;
    setBasis('per100');
    setAmounts({ kcal: per100Amount(v.kcal), protein: per100Amount(v.protein), carb: per100Amount(v.carb), fat: per100Amount(v.fat) });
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
    const g = grams;
    const blank = (key: MainField) => !amounts[key].text.trim();
    const bad = (key: MainField) => !(blank(key) && key !== 'kcal') && !(amountValue(amounts[key]) >= 0);
    /** 100 g için; değişmeyen değer kayıttaki gibi kalır */
    const read = (key: MainField): number => {
      const n = blank(key) ? 0 : amountPer100(amounts[key], g);
      const old = initial?.per100[key];
      return old !== undefined && Math.abs(n - old) < 1e-9 ? old : Math.round(n * 10) / 10;
    };

    if (!name.trim()) err.name = t('Yemeğin adını yazın.');
    if (!portionLabel.trim()) err.portionLabel = t('Ölçü adını yazın (ör. kase, dilim).');
    if (basis === 'portion' || portionGrams.trim()) {
      if (!Number.isFinite(g) || g <= 0 || g > 5000) err.portionGrams = t('1 ile 5.000 g arasında bir gramaj girin.');
    }
    for (const key of unread) if (blank(key)) err[key] = t('Etikette okunamadı; paketten yazın.');
    if (!err.kcal && bad('kcal')) err.kcal = t('Enerji değerini sayı olarak girin.');
    for (const key of ['protein', 'carb', 'fat'] as const) if (!err[key] && bad(key)) err[key] = t('Geçerli bir sayı girin.');

    if (Object.keys(err).length === 0) {
      const per100 = { kcal: read('kcal'), protein: read('protein'), carb: read('carb'), fat: read('fat') };
      if (per100.kcal > 900) err.kcal = t('100 g en çok 900 kcal olabilir. Gramajı ve değeri kontrol edin.');
      if (per100.protein + per100.carb + per100.fat > 100.5)
        err.total = t('Protein, karbonhidrat ve yağ toplamı porsiyon gramajından fazla olamaz.');
      if (Object.keys(err).length === 0) {
        setSaving(true);
        const measureGrams = Number.isFinite(g) && g > 0 ? g : 100;
        const label = portionLabel.trim();
        // Yemeğin öteki ölçüleri formda görünmez; düzenleyince silinmesin. Ölçüsü bilinmeyen üründe de gram yazılmadıkça ölçü uydurulmaz
        const measures = initial && !firstMeasure && !portionGrams.trim() ? [] : [{ ...(label === firstMeasure?.label ? firstMeasure : {}), label, grams: measureGrams }, ...(initial?.measures.slice(1) ?? [])];
        const knownPork = diet === 'et' ? pork : diet ? false : initial?.diet ? undefined : initial?.pork;
        const ok = await save(async () => {
          const food = await db.transaction('rw', db.foods, async () => {
            const saved = await saveCustomFood({
              id: initial?.id ?? `ozel-${newId()}`,
              name: name.trim(),
              category: initial?.category ?? 'ana_yemek',
              per100,
              measures,
              vegetarian: diet === 'vejetaryen' || diet === 'vegan',
              ...(diet ? { diet } : {}),
              ...(knownPork !== undefined ? { pork: knownPork } : {}),
              ...(initial?.note ? { note: initial.note } : {}),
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
    <>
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
            <input type="radio" name="basis" checked={basis === 'portion'} onChange={() => switchTo('portion')} />{t('1 ölçü için')}</label>
          <label>
            <input type="radio" name="basis" checked={basis === 'per100'} onChange={() => switchTo('per100')} />{t('100 g için')}</label>
        </div>
      </fieldset>

      <NumberField name="kcal" label={t('Enerji ({0})', unitWord)} unit="kcal" value={show('kcal')} onChange={write('kcal')} error={errors.kcal} />
      <div className="grid-3" style={{ marginTop: 4 }}>
        <NumberField name="protein" label={t('Protein')} unit="g" value={show('protein')} onChange={write('protein')} error={errors.protein} />
        <NumberField name="carb" label={t('Karb.')} unit="g" value={show('carb')} onChange={write('carb')} error={errors.carb} />
        <NumberField name="fat" label={t('Yağ')} unit="g" value={show('fat')} onChange={write('fat')} error={errors.fat} />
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
          <input type="checkbox" name="pork" checked={!!pork} onChange={(e) => setPork(e.target.checked)} />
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
    <SheetGuard dirty={answers !== initialAnswers && !saving} />
    </>
  );
}
