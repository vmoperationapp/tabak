import { useEffect, useMemo, useState } from 'react';
import { db, setSetting } from '../lib/db';
import { saveProfile, saveWeight } from '../lib/repo';
import { ACTIVITY_LEVELS, blockReasons, computeTargets, DEFAULT_WATER_ML, SEX_LABELS } from '../lib/nutrition';
import { fmtKcal, parseDecimal, toInputNumber } from '../lib/format';
import { navigate } from '../lib/router';
import { requestPersistence } from '../lib/storage';
import type { Activity, Goal, Pace, Profile, Sex } from '../lib/types';
import { NumberField } from '../components/Fields';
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

export function ProfileForm({ profile, first, today }: { profile: Profile | null; first: boolean; today: string }) {
  const toast = useToast();
  const [name, setName] = useState(profile?.name ?? '');
  const [age, setAge] = useState(profile ? String(profile.age) : '');
  const [height, setHeight] = useState(profile ? toInputNumber(profile.heightCm) : '');
  const [weight, setWeight] = useState(profile ? toInputNumber(profile.weightKg) : '');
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

  const ageN = parseDecimal(age);
  const heightN = parseDecimal(height);
  const weightN = parseDecimal(weight);
  const basicsValid = Number.isInteger(ageN) && ageN >= 1 && ageN <= 120 && heightN >= 100 && heightN <= 250 && weightN >= 25 && weightN <= 350;
  const eligibility = { pregnantOrBreastfeeding: preg, eatingDisorderHistory: ed, medicalDiet: med };
  const blocked = blockReasons({ age: Number.isFinite(ageN) ? ageN : 99, eligibility });

  // Uygunluk engeli varsa kilo verme seçeneği kapanır
  useEffect(() => {
    if (blocked.length && goal === 'lose') setGoal('maintain');
  }, [blocked.length, goal]);

  const draft = useMemo<Profile | null>(() => {
    if (!basicsValid) return null;
    const optional = (s: string) => (s.trim() === '' ? undefined : parseDecimal(s));
    return {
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
    if (!Number.isInteger(ageN) || ageN < 1 || ageN > 120) err.age = 'Yaşınızı tam sayı olarak girin (ör. 34).';
    if (!(heightN >= 100 && heightN <= 250)) err.height = 'Boyunuzu santimetre olarak girin (100–250).';
    if (!(weightN >= 25 && weightN <= 350)) err.weight = 'Kilonuzu kilogram olarak girin (ör. 68,5).';
    if (mode === 'manual') {
      const k = parseDecimal(mKcal);
      if (!(k >= 500 && k <= 6000)) err.manualKcal = 'Uzmanınızın verdiği enerji hedefini girin (500–6.000 kcal).';
      for (const s of [mP, mC, mF]) {
        if (s.trim() !== '' && !(parseDecimal(s) >= 0 && parseDecimal(s) <= 1000)) err.manualMacro = 'Makro hedefleri gram olarak girin ya da boş bırakın.';
      }
    }
    setErrors(err);
    if (Object.keys(err).length || !draft) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setSaving(true);
    const { id: _id, updatedAt: _u, ...rest } = draft;
    const saved = await saveProfile(rest);
    // İlk kurulumda başlangıç kilosunu kilo geçmişine de yaz
    if ((await db.weights.count()) === 0) await saveWeight(today, saved.weightKg);
    await setSetting('onboarded', true);
    void requestPersistence();
    setSaving(false);
    const r = computeTargets(saved);
    toast.show(r.targets ? `Profil kaydedildi. Günlük hedef: ${fmtKcal(r.targets.kcal)}.` : 'Profil kaydedildi.');
    navigate(first ? '/' : '/ayarlar');
  }

  return (
    <form onSubmit={submit} noValidate>
      <p className="muted">Bilgileriniz yalnızca bu cihazda saklanır ve hedef hesaplamak için kullanılır.</p>

      <section className="section" aria-labelledby="pf-basic">
        <h2 id="pf-basic">Temel bilgiler</h2>
        <div className="field" style={{ marginTop: 12 }}>
          <label htmlFor="pf-name">Adınız (isteğe bağlı)</label>
          <input id="pf-name" name="given-name" type="text" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="ör. Ayşe…" />
        </div>
        <div className="grid-3" style={{ marginTop: 4 }}>
          <NumberField name="age" label="Yaş" value={age} onChange={setAge} inputMode="numeric" error={errors.age} />
          <NumberField name="height" label="Boy" unit="cm" value={height} onChange={setHeight} inputMode="numeric" error={errors.height} />
          <NumberField name="weight" label="Kilo" unit="kg" value={weight} onChange={setWeight} error={errors.weight} />
        </div>
        <fieldset>
          <legend>Hesaplamada kullanılacak cinsiyet</legend>
          <div className="segmented">
            {(['female', 'male', 'unspecified'] as Sex[]).map((s) => (
              <label key={s}>
                <input type="radio" name="sex" checked={sex === s} onChange={() => setSex(s)} />
                {s === 'unspecified' ? 'Belirtmeyeceğim' : SEX_LABELS[s]}
              </label>
            ))}
          </div>
          <p className="hint" style={{ marginTop: 6 }}>
            Enerji denklemi biyolojik cinsiyete göre farklı bir sabit kullanır. Belirtmezseniz iki değerin ortalaması alınır.
          </p>
        </fieldset>
      </section>

      <section className="section" aria-labelledby="pf-elig">
        <h2 id="pf-elig">Uygunluk</h2>
        <p className="hint" style={{ marginTop: 6 }}>
          Size uyan varsa işaretleyin. Bu yanıtlar yalnızca otomatik zayıflama hedefi üretilip üretilmeyeceğini belirler; ayrıntı ya da
          tahlil istemiyoruz.
        </p>
        <div className="choices" style={{ marginTop: 10 }}>
          <label className="choice">
            <input type="checkbox" name="pregnant" checked={preg} onChange={(e) => setPreg(e.target.checked)} />
            <span className="text">
              <strong>Hamileyim ya da emziriyorum</strong>
            </span>
          </label>
          <label className="choice">
            <input type="checkbox" name="eating-disorder" checked={ed} onChange={(e) => setEd(e.target.checked)} />
            <span className="text">
              <strong>Yeme bozukluğu öyküm var</strong>
              <span>Anoreksiya, bulimiya, tıkınırcasına yeme gibi</span>
            </span>
          </label>
          <label className="choice">
            <input type="checkbox" name="medical-diet" checked={med} onChange={(e) => setMed(e.target.checked)} />
            <span className="text">
              <strong>Özel tıbbi beslenme gereksinimim var</strong>
              <span>Hekim veya diyetisyenin belirlediği bir plan (ör. böbrek hastalığı, diyabet tedavisi)</span>
            </span>
          </label>
        </div>
        {Number.isFinite(ageN) && ageN < 18 && (
          <p className="note info" style={{ marginTop: 10 }}>
            <IconInfo />
            <span>18 yaşından küçükler için otomatik hedef ve kalori açığı hesaplanmaz.</span>
          </p>
        )}
      </section>

      <section className="section" aria-labelledby="pf-act">
        <h2 id="pf-act">Aktivite düzeyi</h2>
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

      <section className="section" aria-labelledby="pf-goal">
        <h2 id="pf-goal">Hedef</h2>
        <fieldset style={{ marginTop: 10 }}>
          <legend className="visually-hidden">Kilo hedefi</legend>
          <div className="segmented">
            <label>
              <input type="radio" name="goal" checked={goal === 'maintain'} onChange={() => setGoal('maintain')} />
              Kilomu korumak
            </label>
            <label>
              <input type="radio" name="goal" checked={goal === 'lose'} disabled={blocked.length > 0} onChange={() => setGoal('lose')} />
              Kilo vermek
            </label>
          </div>
        </fieldset>
        {blocked.length > 0 && <p className="hint" style={{ marginTop: 6 }}>Uygunluk yanıtlarınız nedeniyle kilo verme hedefi kapalı.</p>}
        {goal === 'lose' && (
          <fieldset>
            <legend>Haftalık hız</legend>
            <div className="choices">
              <label className="choice">
                <input type="radio" name="pace" checked={pace === 0.25} onChange={() => setPace(0.25)} />
                <span className="text">
                  <strong>Yavaş: haftada yaklaşık 0,25 kg</strong>
                  <span>Günde yaklaşık 275 kcal açık</span>
                </span>
              </label>
              <label className="choice">
                <input type="radio" name="pace" checked={pace === 0.5} onChange={() => setPace(0.5)} />
                <span className="text">
                  <strong>Orta: haftada yaklaşık 0,5 kg</strong>
                  <span>Günde yaklaşık 550 kcal açık; harcamanın %25’ini geçmez</span>
                </span>
              </label>
            </div>
          </fieldset>
        )}

        <fieldset>
          <legend>Hedefler nereden gelsin?</legend>
          <div className="choices">
            <label className="choice">
              <input type="radio" name="targets-mode" checked={mode === 'auto'} onChange={() => setMode('auto')} />
              <span className="text">
                <strong>Uygulama yaklaşık hesaplasın</strong>
                <span>{blocked.length ? 'Uygunluk yanıtlarınız nedeniyle otomatik hedef üretilmez' : 'Mifflin–St Jeor denklemi ve aktivite katsayısı'}</span>
              </span>
            </label>
            <label className="choice">
              <input type="radio" name="targets-mode" checked={mode === 'manual'} onChange={() => setMode('manual')} />
              <span className="text">
                <strong>Uzmanımın verdiği hedefleri gireceğim</strong>
                <span>Hekim veya diyetisyeninizin belirlediği değerler</span>
              </span>
            </label>
          </div>
        </fieldset>

        {mode === 'manual' && (
          <div className="panel" style={{ marginTop: 12 }}>
            <NumberField name="manual-kcal" label="Günlük enerji" unit="kcal" value={mKcal} onChange={setMKcal} inputMode="numeric" error={errors.manualKcal} />
            <div className="grid-3" style={{ marginTop: 4 }}>
              <NumberField name="manual-protein" label="Protein" unit="g" value={mP} onChange={setMP} inputMode="numeric" />
              <NumberField name="manual-carb" label="Karb." unit="g" value={mC} onChange={setMC} inputMode="numeric" />
              <NumberField name="manual-fat" label="Yağ" unit="g" value={mF} onChange={setMF} inputMode="numeric" />
            </div>
            <p className="hint" style={{ marginTop: 6 }}>
              Makro hedeflerinin üçünü de girerseniz Bugün ekranında ilerleme çubukları görünür.
            </p>
            {errors.manualMacro && <p className="error-text">{errors.manualMacro}</p>}
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="pf-prev">
        <h2 id="pf-prev" style={{ marginBottom: 10 }}>
          Sonuç
        </h2>
        {preview ? (
          <TargetSummary result={preview} activity={activity} />
        ) : (
          <p className="muted">Yaş, boy ve kilonuzu girdiğinizde tahmini hedef burada görünür.</p>
        )}
      </section>

      <button type="submit" className="btn btn-primary btn-big btn-block" style={{ marginTop: 22 }} disabled={saving}>
        {saving ? 'Kaydediliyor…' : 'Profili kaydet'}
      </button>
    </form>
  );
}
