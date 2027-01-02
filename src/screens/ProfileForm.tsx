import { t } from '../lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { db, setSetting } from '../lib/db';
import { saveProfile, saveWeight } from '../lib/repo';
import { ACTIVITY_LEVELS, blockReasons, computeTargets, DEFAULT_WATER_ML, looksWrong, SEX_LABELS } from '../lib/nutrition';
import { fmt2, fmtKcal, fmtKg, getUnits, heightFields, heightFromFields, kgFromUnit, kgInUnit, parseDecimal, toInputNumber, type Units } from '../lib/format';
import { navigate } from '../lib/router';
import { requestPersistence } from '../lib/storage';
import type { Activity, Goal, Pace, Profile, Sex } from '../lib/types';
import { KG_RANGE, okKg } from '../lib/weight';
import { useLeaveGuard } from '../hooks/useLeaveGuard';
import { useSave } from '../hooks/useSave';
import { NumberField, UnitPicker } from '../components/Fields';
import { Sheet } from '../components/Sheet';
import { TargetSummary } from '../components/TargetSummary';
import { useToast } from '../components/Toast';
import { IconInfo } from '../components/Icons';

interface Errors {
  age?: string;
  height?: string;
  weight?: string;
  manualKcal?: string;
  manualMacro?: string;
}

/** İlk kurulumda form üç kısa adıma bölünür; Ayarlar'dan düzenlerken tek sayfadır. */
const STEPS = 3;

const paceText = (kg: Pace, u: Units) => (u === 'us' ? fmtKg(kg, u) : `${fmt2(kg)} kg`);

export function ProfileForm({ profile, first, today }: { profile: Profile | null; first: boolean; today: string }) {
  const toast = useToast();
  const save = useSave();
  const [name, setName] = useState(profile?.name ?? '');
  const [age, setAge] = useState(profile ? String(profile.age) : '');
  const [units, setUnits] = useState(getUnits);
  const us = units === 'us';
  // Değer hep metrik tutulur, alanda seçili birim görünür; birim değişince ya da dokunmadan kaydedilince boy ve kilo kaymaz
  const [heightN, setHeightN] = useState(profile?.heightCm ?? NaN);
  const [height, setHeight] = useState<[string, string]>(profile ? heightFields(profile.heightCm) : ['', '']);
  const [weightN, setWeightN] = useState(profile?.weightKg ?? NaN);
  const [weight, setWeight] = useState(profile ? toInputNumber(kgInUnit(profile.weightKg)) : '');
  const [sex, setSex] = useState<Sex>(profile?.sex ?? 'unspecified');
  const [activity, setActivity] = useState<Activity>(profile?.activity ?? 'light');
  const [goal, setGoal] = useState<Goal>(profile?.goal ?? 'maintain');
  const [pace, setPace] = useState<Pace>(profile?.pace ?? 0.5);
  const [preg, setPreg] = useState(profile?.eligibility.pregnantOrBreastfeeding ?? false);
  const [ed, setEd] = useState(profile?.eligibility.eatingDisorderHistory ?? false);
  const [med, setMed] = useState(profile?.eligibility.medicalDiet ?? false);
  const [mode, setMode] = useState<'auto' | 'manual'>(profile?.targetsMode ?? 'auto');
  const [mKcal, setMKcal] = useState(profile?.manual ? String(profile.manual.kcal) : '');
  const [mP, setMP] = useState(profile?.manual?.protein !== undefined ? String(profile.manual.protein) : '');
  const [mC, setMC] = useState(profile?.manual?.carb !== undefined ? String(profile.manual.carb) : '');
  const [mF, setMF] = useState(profile?.manual?.fat !== undefined ? String(profile.manual.fat) : '');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  /** Risk yeni bildirildi ve planda uygulamanın önerdiği öğünler var: silinsin mi diye sorulur */
  const [oldPlans, setOldPlans] = useState<string[] | null>(null);
  const [step, setStep] = useState(1);
  const stepRef = useRef<HTMLParagraphElement>(null);
  const show = (n: number) => !first || step === n;

  function goTo(n: number) {
    // Hepsi aynı anda olmalı: sonraki kareye bırakılan odak sayfayı kaydırıp hızlı dokunuşu boşa düşürüyordu
    flushSync(() => setStep(n));
    window.scrollTo(0, 0);
    stepRef.current?.focus({ preventScroll: true });
  }

  function editHeight(next: [string, string]) {
    setHeight(next);
    setHeightN(heightFromFields(next, units));
  }
  function editWeight(next: string) {
    setWeight(next);
    setWeightN(kgFromUnit(parseDecimal(next), units));
  }
  function changeUnits(next: Units) {
    setUnits(next);
    setHeight(Number.isFinite(heightN) ? heightFields(heightN, next) : ['', '']);
    setWeight(toInputNumber(kgInUnit(weightN, next)));
  }

  const ageN = parseDecimal(age);
  const basicsValid = Number.isInteger(ageN) && ageN >= 1 && ageN <= 120 && heightN >= 100 && heightN <= 250 && okKg(weightN);
  const eligibility = { pregnantOrBreastfeeding: preg, eatingDisorderHistory: ed, medicalDiet: med };
  const blocked = blockReasons({ age: Number.isFinite(ageN) ? ageN : 99, eligibility });

  const answers = JSON.stringify([name, age, heightN, weightN, sex, activity, goal, pace, preg, ed, med, mode, mKcal, mP, mC, mF]);
  const [initialAnswers] = useState(answers);
  const leave = useLeaveGuard(answers !== initialAnswers && !saving, t('Profildeki değişiklikler kaydedilmez.'));

  // Uygunluk engeli varsa kilo verme seçeneği kapanır
  useEffect(() => {
    if (blocked.length && goal === 'lose') setGoal('maintain');
  }, [blocked.length, goal]);

  const draft = useMemo<Profile | null>(() => {
    if (!basicsValid) return null;
    const optional = (s: string) => (s.trim() === '' ? undefined : parseDecimal(s));
    return {
      // Formda olmayan alanlar (beslenme biçimi, domuz eti, alerjenler, su) kayıttan gelir; satır tümden yazıldığı için burada kaybolmasınlar
      ...profile,
      id: 'me',
      name: name.trim() || undefined,
      age: ageN,
      sex,
      heightCm: heightN,
      weightKg: weightN,
      activity,
      goal,
      pace,
      eligibility,
      targetsMode: mode,
      manual:
        mode === 'manual' && parseDecimal(mKcal) > 0
          ? { kcal: Math.round(parseDecimal(mKcal)), protein: optional(mP), carb: optional(mC), fat: optional(mF) }
          : profile?.manual,
      water: profile?.water ?? { goalMl: DEFAULT_WATER_ML, source: 'self' },
      vegetarian: profile?.vegetarian ?? false,
      allergens: profile?.allergens ?? [],
      pantry: profile?.pantry ?? [],
      createdAt: profile?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };
  }, [basicsValid, name, ageN, sex, heightN, weightN, activity, goal, pace, preg, ed, med, mode, mKcal, mP, mC, mF, profile]);

  const preview = draft ? computeTargets(draft) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const err: Errors = {};
    const lastStep = !first || step === STEPS;
    if (!Number.isInteger(ageN) || ageN < 1 || ageN > 120) err.age = t('Yaşınızı tam sayı olarak girin (ör. 34).');
    if (!(heightN >= 100 && heightN <= 250)) err.height = t('Boyunuzu girin ({0}).', us ? '3 ft 4 in – 8 ft 2 in' : '100–250 cm');
    if (!okKg(weightN)) err.weight = t('Kilonuzu girin ({0}).', KG_RANGE[units]);
    if (lastStep && mode === 'manual') {
      const k = parseDecimal(mKcal);
      if (!(k >= 500 && k <= 6000)) err.manualKcal = t('Uzmanınızın verdiği enerji hedefini girin (500–6.000 kcal).');
      for (const s of [mP, mC, mF]) {
        if (s.trim() !== '' && !(parseDecimal(s) >= 0 && parseDecimal(s) <= 1000)) err.manualMacro = t('Makro hedefleri gram olarak girin ya da boş bırakın.');
      }
    }
    setErrors(err);
    if (Object.keys(err).length || !draft) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!lastStep) return goTo(step + 1);
    if (blocked.length > 0 && (!profile || blockReasons(profile).length === 0)) {
      // Kendi eklediği öğünün şablonu yoktur, ona dokunulmaz
      const ids = await db.plans.where('date').aboveOrEqual(today).filter((p) => !!p.templateId).primaryKeys().catch(() => []);
      if (ids.length) return setOldPlans(ids as string[]);
    }
    await write(draft, []);
  }

  async function write({ id: _id, updatedAt: _u, ...rest }: Profile, planIds: string[]) {
    setOldPlans(null);
    setSaving(true);
    const ok = await save(async () => {
      const saved = await saveProfile(rest);
      // İlk kurulumda başlangıç kilosunu kilo geçmişine de yaz
      if ((await db.weights.count()) === 0) await saveWeight(today, saved.weightKg);
      await setSetting('onboarded', true);
      await db.plans.bulkDelete(planIds);
    });
    setSaving(false);
    if (!ok) return;
    void requestPersistence();
    const r = computeTargets({ ...rest, id: 'me', updatedAt: 0 });
    toast.show(r.targets ? t('Profil kaydedildi. Günlük hedef: {0}.', fmtKcal(r.targets.kcal)) : t('Profil kaydedildi.'));
    navigate(first ? '/' : '/ayarlar');
  }

  return (
    <>
    <form onSubmit={submit} noValidate>
      {first && (
        <>
          <p className="muted" ref={stepRef} tabIndex={-1} style={{ fontWeight: 700 }}>
            {t('Adım {0} / {1}', step, STEPS)}
          </p>
          <div className="steps-bar" aria-hidden="true">
            {Array.from({ length: STEPS }, (_, i) => (
              <span key={i} className={i < step ? 'on' : undefined} />
            ))}
          </div>
        </>
      )}
      {show(1) && (
      <section className="section" aria-labelledby="pf-basic">
        <h2 id="pf-basic" className="visually-hidden">{t('Temel bilgiler')}</h2>
        {!first && <div className="field" style={{ marginTop: 12 }}>
          <label htmlFor="pf-name">{t('Adınız (isteğe bağlı)')}</label>
          <input id="pf-name" name="given-name" type="text" autoComplete="given-name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('ör. Ayşe…')} />
        </div>}
        <UnitPicker value={units} onChange={changeUnits} />
        <div className={us ? 'grid-2' : 'grid-3'} style={{ marginTop: first ? 4 : 18 }}>
          <NumberField name="age" label={t('Yaş')} value={age} onChange={setAge} inputMode="numeric" error={errors.age} />
          {us && <NumberField name="weight" label={t('Kilo')} unit="lb" value={weight} onChange={editWeight} error={errors.weight} />}
          <NumberField name="height" label={t('Boy')} unit={us ? 'ft' : 'cm'} value={height[0]} onChange={(v) => editHeight([v, height[1]])} inputMode="numeric" error={errors.height} />
          {us && <NumberField name="height-in" label={t('İnç')} unit="in" value={height[1]} onChange={(v) => editHeight([height[0], v])} />}
          {!us && <NumberField name="weight" label={t('Kilo')} unit="kg" value={weight} onChange={editWeight} error={errors.weight} />}
        </div>
        {basicsValid && looksWrong(weightN, heightN) && (
          <p className="note info" role="status" style={{ marginTop: 12 }}>
            <IconInfo />
            <span>{t('Boy ve kiloyu kontrol edin.')}</span>
          </p>
        )}
        <fieldset>
          <legend>{t('Hesaplamada kullanılacak cinsiyet')}</legend>
          <div className="segmented">
            {(['female', 'male', 'unspecified'] as Sex[]).map((s) => (
              <label key={s}>
                <input type="radio" name="sex" checked={sex === s} onChange={() => setSex(s)} />
                {s === 'unspecified' ? t('Belirtmem') : SEX_LABELS[s]}
              </label>
            ))}
          </div>
          <p className="hint" style={{ marginTop: 6 }}>{t('Belirtmezseniz ortalama değer kullanılır.')}</p>
        </fieldset>
      </section>
      )}

      {show(2) && (
      <section className="section" aria-labelledby="pf-elig">
        <h2 id="pf-elig">{t('Uygunluk')}</h2>
        <p className="hint" style={{ marginTop: 6 }}>{t('Size uyan varsa işaretleyin.')}</p>
        <div className="choices" style={{ marginTop: 10 }}>
          <label className="choice">
            <input type="checkbox" name="pregnant" checked={preg} onChange={(e) => setPreg(e.target.checked)} />
            <span className="text">
              <strong>{t('Hamileyim ya da emziriyorum')}</strong>
            </span>
          </label>
          <label className="choice">
            <input type="checkbox" name="eating-disorder" checked={ed} onChange={(e) => setEd(e.target.checked)} />
            <span className="text">
              <strong>{t('Yeme bozukluğu öyküm var')}</strong>
              <span>{t('Anoreksiya, bulimiya, tıkınırcasına yeme gibi')}</span>
            </span>
          </label>
          <label className="choice">
            <input type="checkbox" name="medical-diet" checked={med} onChange={(e) => setMed(e.target.checked)} />
            <span className="text">
              <strong>{t('Özel tıbbi beslenme gereksinimim var')}</strong>
              <span>{t('Böbrek hastalığı, diyabet tedavisi gibi')}</span>
            </span>
          </label>
        </div>
        {Number.isFinite(ageN) && ageN < 18 && (
          <p className="note info" style={{ marginTop: 10 }}>
            <IconInfo />
            <span>{t('18 yaşından küçükler için otomatik hedef ve kalori açığı hesaplanmaz.')}</span>
          </p>
        )}
      </section>
      )}

      {show(2) && (
      <section className="section" aria-labelledby="pf-act">
        <h2 id="pf-act">{t('Aktivite düzeyi')}</h2>
        <div className="choices" style={{ marginTop: 10 }} role="radiogroup" aria-labelledby="pf-act">
          {(Object.keys(ACTIVITY_LEVELS) as Activity[]).map((a) => (
            <label className="choice" key={a}>
              <input type="radio" name="activity" checked={activity === a} onChange={() => setActivity(a)} />
              <span className="text">
                <strong>{ACTIVITY_LEVELS[a].label}</strong>
                <span>{ACTIVITY_LEVELS[a].description}</span>
              </span>
            </label>
          ))}
        </div>
      </section>
      )}

      {show(3) && (
      <section className="section" aria-labelledby="pf-goal">
        <h2 id="pf-goal">{t('Hedef')}</h2>
        <fieldset style={{ marginTop: 10 }}>
          <legend className="visually-hidden">{t('Kilo hedefi')}</legend>
          <div className="segmented">
            <label>
              <input type="radio" name="goal" checked={goal === 'maintain'} onChange={() => setGoal('maintain')} />{t('Kilomu korumak')}</label>
            <label>
              <input type="radio" name="goal" checked={goal === 'lose'} disabled={blocked.length > 0} onChange={() => setGoal('lose')} />{t('Kilo vermek')}</label>
          </div>
        </fieldset>
        {blocked.length > 0 && <p className="hint" style={{ marginTop: 6 }}>{t('Uygunluk yanıtlarınıza göre kilo verme hedefi kapalı.')}</p>}
        {goal === 'lose' && (
          <fieldset>
            <legend>{t('Haftalık hız')}</legend>
            <div className="choices">
              <label className="choice">
                <input type="radio" name="pace" checked={pace === 0.25} onChange={() => setPace(0.25)} />
                <span className="text">
                  <strong>{t('Yavaş: haftada yaklaşık {0}', paceText(0.25, units))}</strong>
                  <span>{t('Günde yaklaşık 275 kcal açık')}</span>
                </span>
              </label>
              <label className="choice">
                <input type="radio" name="pace" checked={pace === 0.5} onChange={() => setPace(0.5)} />
                <span className="text">
                  <strong>{t('Orta: haftada yaklaşık {0}', paceText(0.5, units))}</strong>
                  <span>{t('Günde en çok 550 kcal açık')}</span>
                </span>
              </label>
            </div>
          </fieldset>
        )}

        <fieldset>
          <legend>{t('Hedefler nereden gelsin?')}</legend>
          <div className="choices">
            <label className="choice">
              <input type="radio" name="targets-mode" checked={mode === 'auto'} onChange={() => setMode('auto')} />
              <span className="text">
                <strong>{t('Uygulama yaklaşık hesaplasın')}</strong>
              </span>
            </label>
            <label className="choice">
              <input type="radio" name="targets-mode" checked={mode === 'manual'} onChange={() => setMode('manual')} />
              <span className="text">
                <strong>{t('Uzmanımın verdiği hedefleri gireceğim')}</strong>
              </span>
            </label>
          </div>
        </fieldset>

        {mode === 'manual' && (
          <div className="panel" style={{ marginTop: 12 }}>
            <NumberField name="manual-kcal" label={t('Günlük enerji')} unit="kcal" value={mKcal} onChange={setMKcal} inputMode="numeric" error={errors.manualKcal} />
            <div className="grid-3" style={{ marginTop: 4 }}>
              <NumberField name="manual-protein" label={t('Protein')} unit="g" value={mP} onChange={setMP} inputMode="numeric" />
              <NumberField name="manual-carb" label={t('Karb.')} unit="g" value={mC} onChange={setMC} inputMode="numeric" />
              <NumberField name="manual-fat" label={t('Yağ')} unit="g" value={mF} onChange={setMF} inputMode="numeric" />
            </div>
            <p className="hint" style={{ marginTop: 6 }}>{t('Protein, karbonhidrat ve yağın üçünü de girin ya da boş bırakın.')}</p>
            {errors.manualMacro && <p className="error-text">{errors.manualMacro}</p>}
          </div>
        )}
      </section>
      )}

      {show(3) && (
      <section className="section" aria-labelledby="pf-prev">
        <h2 id="pf-prev" style={{ marginBottom: 10 }}>{t('Sonuç')}</h2>
        {preview ? (
          <TargetSummary result={preview} />
        ) : (
          <p className="muted">{t('Yaş, boy ve kilonuzu girin.')}</p>
        )}
      </section>
      )}

      {/* key: "Devam"a çift dokunmak sonraki adımı okunmadan geçmesin (lib/tapGuard.ts) */}
      <button key={step} type="submit" className="btn btn-primary btn-big btn-block" style={{ marginTop: 22 }} disabled={saving}>
        {saving ? t('Kaydediliyor…') : first && step < STEPS ? t('Devam') : t('Profili kaydet')}
      </button>
      {first && step > 1 && (
        <button type="button" className="btn btn-quiet btn-block" style={{ marginTop: 6 }} onClick={() => goTo(step - 1)}>
          {t('Önceki adım')}
        </button>
      )}
    </form>
    {leave.sheet}
    <Sheet
      open={!!oldPlans}
      title={t('Önerilen plan silinsin mi?')}
      onClose={() => setOldPlans(null)}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={() => void write(draft!, [])}>{t('Kalsın')}</button>
          <button type="button" className="btn btn-danger" onClick={() => void write(draft!, oldPlans!)}>{t('Planı sil')}</button>
        </>
      }
    >
      <p>{t('Planınızdaki {0} öğün eski hedefinize göre önerilmişti.', oldPlans?.length ?? 0)}</p>
    </Sheet>
    </>
  );
}
