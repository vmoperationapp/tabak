import { lang, setLang, t, type Lang } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { RESTORED_AT } from '../lib/backup';
import { db } from '../lib/db';
import { useProfile, useTargets, useCustomFoods, useSetting } from '../hooks/useData';
import { useLeaveGuard } from '../hooks/useLeaveGuard';
import { useSave } from '../hooks/useSave';
import { keepFocus } from '../lib/focus';
import { CLOUD_SETTING } from '../lib/cloudPhoto';
import { href, navigate } from '../lib/router';
import { searchFoods } from '../lib/search';
import { fmt1, fmtDateTime, fmtKcal, fmtMl, parseDecimal } from '../lib/format';
import { saveProfile, deleteCustomFood } from '../lib/repo';
import { ALLERGEN_LABELS } from '../data/catalog';
import { DEFAULT_WATER_ML } from '../lib/nutrition';
import { itemNutrients, makeItem } from '../lib/portions';
import type { AllergenId, DietChoice, Food, Profile, WaterSettings } from '../lib/types';
import { DIET_LABELS, dietOf } from '../lib/foodFit';
import { IconAlert, IconBell, IconBook, IconCamera, IconChart, IconChevronRight, IconDownload, IconDrop, IconEdit, IconInfo, IconLeaf, IconLock, IconPlus, IconSearch, IconTrash, IconUpload, IconUser } from '../components/Icons';
import { BackHead } from '../components/BackHead';
import { Dish } from '../components/Dish';
import { NumberField } from '../components/Fields';
import { ConfirmSheet } from '../components/Sheet';
import { CustomFoodSheet } from '../components/CustomFoodSheet';
import { useToast } from '../components/Toast';
import { ProfileForm } from './ProfileForm';
import { VisionSettings } from './VisionSettings';
import { isStandalone } from '../lib/storage';
import { onOldSite } from '../lib/site';
import { getThemeChoice, setThemeChoice, type ThemeChoice } from '../lib/theme';

// Yedekleme (zod doğrulaması) ayrı parçada; yalnız bu ekran açılınca yüklenir
const RemindersScreen = lazy(() => import('./Reminders').then((m) => ({ default: m.RemindersScreen })));
const ErrorLogScreen = lazy(() => import('./ErrorLog').then((m) => ({ default: m.ErrorLogScreen })));
const PrivacyScreen = lazy(() => import('./Privacy').then((m) => ({ default: m.PrivacyScreen })));
const BackupScreen = lazy(() => import('./Backup').then((m) => ({ default: m.BackupScreen })));
const TargetMethod = lazy(() => import('./Info').then((m) => ({ default: m.TargetMethod })));
const AiInfo = lazy(() => import('./Info').then((m) => ({ default: m.AiInfo })));
const DataSources = lazy(() => import('./Info').then((m) => ({ default: m.DataSources })));

const INFO = '/ayarlar/bilgi';

export function SettingsScreen({ sub, query, today }: { sub?: string; query: URLSearchParams; today: string }) {
  const profile = useProfile();
  if (profile === undefined) return <p className="muted">{t('Yükleniyor…')}</p>;

  switch (sub) {
    case 'profil':
      return (
        <SubPage title={profile ? t('Profil ve hedefler') : t('Profil oluştur')} back={query.get('ilk') ? '/' : '/ayarlar'}>
          {/* key: Kilo ekranı profildeki kiloyu düzenleme anına dokunmadan yeniler; form eski kiloyla açık kalıp onu geri yazmasın */}
          <ProfileForm key={`${profile?.updatedAt}/${profile?.weightKg}`} profile={profile} first={!!query.get('ilk')} today={today} />
        </SubPage>
      );
    case 'su':
      return (
        <SubPage title={t('Su hedefi')}>
          <NeedsProfile profile={profile}>{(p) => <WaterSettingsForm key={p.updatedAt} profile={p} />}</NeedsProfile>
        </SubPage>
      );
    case 'tercihler':
      return (
        <SubPage title={t('Tercihler ve alerjenler')}>
          {/* key: kayıt değişince form yeni değerlerle açılır; eski değer yeniden kaydedilip yenisini silmesin */}
          <NeedsProfile profile={profile}>{(p) => <PreferencesForm key={p.updatedAt} profile={p} />}</NeedsProfile>
        </SubPage>
      );
    case 'yemekler':
      return (
        <SubPage title={t('Özel yemeklerim')}>
          <CustomFoods />
        </SubPage>
      );
    case 'yedek':
      return (
        <SubPage title={t('Yedekleme ve silme')} back={query.get('geri') ? '/' : '/ayarlar'}>
          <BackupScreen restore={!!query.get('geri')} />
        </SubPage>
      );
    case 'hatirlatici':
      return (
        <SubPage title={t('Hatırlatıcılar')}>
          <RemindersScreen today={today} />
        </SubPage>
      );
    case 'hatalar':
      return (
        <SubPage title={t('Hata kayıtları')} back={INFO}>
          <ErrorLogScreen />
        </SubPage>
      );
    case 'gorsel':
      return (
        <SubPage title={t('Yapay zekâ')}>
          <VisionSettings />
        </SubPage>
      );
    case 'gizlilik':
      return (
        <SubPage title={t('Gizlilik')} back={INFO}>
          <PrivacyScreen />
        </SubPage>
      );
    case 'bilgi':
      return (
        <SubPage title={t('Bilgi ve yasal')}>
          <InfoHome />
        </SubPage>
      );
    case 'hakkinda':
      return (
        <SubPage title={t('Hedefler nasıl hesaplanır')} back={INFO}>
          <TargetMethod />
        </SubPage>
      );
    case 'yapay-zeka':
      return (
        <SubPage title={t('Yapay zekâ nasıl çalışır')} back={INFO}>
          <AiInfo />
        </SubPage>
      );
    case 'kaynaklar':
      return (
        <SubPage title={t('Veri kaynakları ve lisanslar')} back={INFO}>
          <DataSources />
        </SubPage>
      );
    case undefined:
      return <SettingsHome profile={profile} />;
    default:
      return (
        <SubPage title={t('Bulunamadı')}>
          <p>{t('Bu ayar sayfası yok.')}</p>
        </SubPage>
      );
  }
}

function SubPage({ title, back = '/ayarlar', children }: { title: string; back?: string; children: React.ReactNode }) {
  return (
    <>
      <BackHead to={back} toLabel={back === '/' ? t('Bugün') : back === INFO ? t('Bilgi ve yasal') : t('Ayarlar')} title={title} />
      <Suspense fallback={<p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>}>{children}</Suspense>
    </>
  );
}

function NeedsProfile({ profile, children }: { profile: Profile | null; children: (p: Profile) => React.ReactNode }) {
  if (!profile)
    return (
      <div className="empty">
        <strong>{t('Önce profil oluşturun.')}</strong>
        <a className="btn btn-primary" href={href('/ayarlar/profil')}>{t('Profil oluştur')}</a>
      </div>
    );
  return <>{children(profile)}</>;
}

function Row({ to, title, sub, Icon }: { to: string; title: string; sub?: string; Icon: typeof IconUser }) {
  return (
    <li>
      <a className="list-row" href={href(to)}>
        <span className="row-icon">
          <Icon />
        </span>
        <span className="grow">
          <span className="title" style={{ display: 'block' }}>
            {title}
          </span>
          {sub && <span className="sub">{sub}</span>}
        </span>
        <IconChevronRight className="chev" />
      </a>
    </li>
  );
}

const BACKUP_DAYS = 30;
/** Hiç yedeği olmayana ancak kaybedecek kaydı birikince hatırlatılır */
const BACKUP_MEALS = 20;

function backupText(last: number | null | undefined, restored: number | undefined, meals: number): string | undefined {
  if (last === undefined || restored === undefined) return undefined;
  const safe = Math.max(last ?? 0, restored);
  if (safe ? Date.now() - safe > BACKUP_DAYS * 864e5 : meals > BACKUP_MEALS) return t('Yedek alma zamanı');
  return last === null ? t('Henüz yedek alınmadı') : t('Son yedek: {0}', fmtDateTime(last));
}

function SettingsHome({ profile }: { profile: Profile | null }) {
  const targets = useTargets(profile);
  const foods = useCustomFoods();
  const lastBackup = useSetting<number | null>('lastBackupAt', null);
  const restoredAt = useSetting(RESTORED_AT, 0);
  const local = useSetting('visionEnabled', false);
  const vision = useSetting(CLOUD_SETTING, false) || local;
  const labelReading = useSetting('labelReadingEnabled', false);
  const meals = useLiveQuery(() => db.meals.count(), [], 0) ?? 0;
  const installed = isStandalone();

  const targetText = !profile
    ? ''
    : targets?.targets
      ? t('{0} hedef {1}', targets.mode === 'manual' ? t('Elle girilen') : t('Tahmini'), fmtKcal(targets.targets.kcal))
      : t('Otomatik hedef yok');

  return (
    <>
      <header className="screen-head">
        <h1>{t('Ayarlar')}</h1>
      </header>
      <a className="profile-card on-forest" href={href('/ayarlar/profil')}>
        <span className="row-icon">
          <IconUser />
        </span>
        <span className="grow">
          <span className="name">{profile ? t('Profil ve hedefler') : t('Profil oluştur')}</span>
          {targetText && <span className="sub">{targetText}</span>}
        </span>
        <IconChevronRight className="chev" />
      </a>

      <h2 className="group-h">{t('Beslenme')}</h2>
      <ul className="list">
        <Row
          Icon={IconDrop}
          to="/ayarlar/su"
          title={t('Su hedefi')}
          sub={profile ? `${profile.water.source === 'doctor' ? `${t('Hekim ')}${profile.water.doctorKind === 'max' ? t('sınırı') : t('hedefi')} ` : ''}${fmtMl(profile.water.goalMl)}` : fmtMl(DEFAULT_WATER_ML)}
        />
        <Row
          Icon={IconLeaf}
          to="/ayarlar/tercihler"
          title={t('Tercihler ve alerjenler')}
          sub={
            profile
              ? [dietOf(profile) ? DIET_LABELS[dietOf(profile)!][0] : '', profile.noPork ? t('Domuz eti yok') : '', profile.allergens.map((a) => ALLERGEN_LABELS[a]).join(', '), profile.pantry.length ? t('{0} malzeme evde', profile.pantry.length) : '']
                  .filter(Boolean)
                  .join('; ') || t('Belirtilmedi')
              : undefined
          }
        />
        <Row Icon={IconBook} to="/ayarlar/yemekler" title={t('Özel yemeklerim')} sub={foods.length ? t('{0} yemek', foods.length) : undefined} />
      </ul>

      <h2 className="group-h">{t('Uygulama')}</h2>
      <ul className="list">
        <Row Icon={IconBell} to="/ayarlar/hatirlatici" title={t('Hatırlatıcılar')} />
        <Row Icon={IconCamera} to="/ayarlar/gorsel" title={t('Yapay zekâ')} sub={[vision && t('Yemek bulma açık'), labelReading && t('Etiket okuma açık')].filter(Boolean).join(', ') || t('Kapalı')} />
      </ul>

      <LanguagePicker />
      <ThemePicker />

      <h2 className="group-h">{t('Verileriniz')}</h2>
      <ul className="list">
        <Row Icon={IconDownload} to="/ayarlar/yedek" title={t('Yedekleme ve silme')} sub={backupText(lastBackup, restoredAt, meals)} />
        <Row Icon={IconUpload} to="/tasi" title={onOldSite ? t('Yemilo’ya taşı') : t('Tabak’taki kayıtlarımı getir')} sub={onOldSite ? 'ziftbase.com/yemilo' : t('Uygulamayı eski adıyla kullandıysanız')} />
      </ul>

      {!installed && !onOldSite && <InstallHelp hasMeals={meals > 0} />}

      <ul className="list" style={{ marginTop: 28 }}>
        <Row Icon={IconInfo} to={INFO} title={t('Bilgi ve yasal')} />
      </ul>
    </>
  );
}

function InfoHome() {
  const errors = useLiveQuery(() => db.errors.count(), [], 0) ?? 0;
  return (
    <>
      <ul className="list">
        <Row Icon={IconLock} to="/ayarlar/gizlilik" title={t('Gizlilik')} />
        <Row Icon={IconChart} to="/ayarlar/hakkinda" title={t('Hedefler nasıl hesaplanır')} />
        <Row Icon={IconCamera} to="/ayarlar/yapay-zeka" title={t('Yapay zekâ nasıl çalışır')} />
        <Row Icon={IconBook} to="/ayarlar/kaynaklar" title={t('Veri kaynakları ve lisanslar')} />
        <Row Icon={IconAlert} to="/ayarlar/hatalar" title={t('Hata kayıtları')} sub={errors > 0 ? t('{0} kayıt', errors) : undefined} />
      </ul>
      <p className="muted small" style={{ marginTop: 18 }}>
        {t('Yemilo sürüm {0}', __APP_VERSION__)}, <a href="https://ziftbase.com/" target="_blank" rel="noreferrer noopener">ziftbase.com</a>
      </p>
    </>
  );
}

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: t('Cihaz ayarı') },
  { id: 'light', label: t('Açık tema') },
  { id: 'dark', label: t('Koyu tema') },
];

const LANGS: { id: Lang; label: string }[] = [
  { id: 'tr', label: 'Türkçe' },
  { id: 'en', label: 'English' },
];

function LanguagePicker() {
  return (
    <fieldset>
      <legend>{t('Dil')}</legend>
      <div className="segmented">
        {LANGS.map((l) => (
          <label key={l.id} lang={l.id}>
            <input type="radio" name="language" checked={lang === l.id} onChange={() => setLang(l.id)} />
            {l.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ThemePicker() {
  const [choice, setChoice] = useState(getThemeChoice);
  return (
    <fieldset>
      <legend>{t('Tema')}</legend>
      <div className="segmented">
        {THEMES.map((t) => (
          <label key={t.id}>
            <input
              type="radio"
              name="theme"
              checked={choice === t.id}
              onChange={() => {
                setThemeChoice(t.id);
                setChoice(t.id);
              }}
            />
            {t.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
  });
}

/** iPad masaüstü kipinde kendini Mac diye tanıtır */
const IOS = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

function InstallHelp({ hasMeals }: { hasMeals: boolean }) {
  const [canPrompt, setCanPrompt] = useState(!!deferredPrompt);
  useEffect(() => {
    const on = () => setCanPrompt(true);
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  return (
    <section className="section" aria-labelledby="install-h">
      <h2 id="install-h" style={{ marginBottom: 10 }}>{t('Ana ekrana ekleyin')}</h2>
      <div className="panel prose">
        {canPrompt ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              await deferredPrompt?.prompt();
              deferredPrompt = null;
              setCanPrompt(false);
            }}
          >{t('Uygulamayı yükle')}</button>
        ) : (
          <p>{IOS ? t('Safari’de Paylaş’a (görünmüyorsa ⋯ içinde), sonra “Ana Ekrana Ekle”ye dokunun.') : t('Tarayıcının ⋮ menüsünden “Ana ekrana ekle”yi seçin.')}</p>
        )}
        {/* iPhone ana ekrandaki uygulamaya ayrı kayıt alanı verir */}
        {IOS && hasMeals && <p>{t('Oradaki uygulama boş açılır: önce yedek alın, sonra orada yükleyin.')}</p>}
      </div>
    </section>
  );
}

function WaterSettingsForm({ profile }: { profile: Profile }) {
  const toast = useToast();
  const save = useSave();
  const [goal, setGoal] = useState(String(profile.water.goalMl));
  const [source, setSource] = useState<WaterSettings['source']>(profile.water.source);
  const [kind, setKind] = useState<'min' | 'max'>(profile.water.doctorKind ?? 'min');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const answers = JSON.stringify([goal, source, source === 'doctor' && kind]);
  const [initialAnswers] = useState(answers);
  const leave = useLeaveGuard(answers !== initialAnswers && !saving, t('Su hedefindeki değişiklikler kaydedilmez.'));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = parseDecimal(goal);
    if (!(v >= 250 && v <= 8000)) {
      // "2" ya da "1,5" yazan litre düşünmüştür
      setError(v >= 0.25 && v <= 8 ? t('Miktarı ml yazın: {0} litre = {1}.', fmt1(v), fmtMl(v * 1000)) : t('250 ile 8.000 ml arasında bir değer girin.'));
      return;
    }
    const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = profile;
    setSaving(true);
    const ok = await save(() => saveProfile({ ...rest, createdAt: profile.createdAt, water: { goalMl: Math.round(v), source, doctorKind: source === 'doctor' ? kind : undefined } }));
    setSaving(false);
    if (!ok) return;
    toast.show(t('Su hedefi kaydedildi.'));
    navigate('/ayarlar');
  }

  return (
    <>
    <form onSubmit={submit} noValidate>
      <fieldset style={{ marginTop: 0 }}>
        <legend>{t('Hedefin kaynağı')}</legend>
        <div className="choices">
          <label className="choice">
            <input type="radio" name="water-source" checked={source === 'self'} onChange={() => setSource('self')} />
            <span className="text">
              <strong>{t('Kendi belirlediğim hedef')}</strong>
            </span>
          </label>
          <label className="choice">
            <input type="radio" name="water-source" checked={source === 'doctor'} onChange={() => setSource('doctor')} />
            <span className="text">
              <strong>{t('Hekimimin belirlediği sıvı hedefi')}</strong>
              <span>{t('Ör. kalp veya böbrek hastalığında verilen sınır')}</span>
            </span>
          </label>
        </div>
      </fieldset>
      {source === 'doctor' && (
        <fieldset>
          <legend>{t('Bu değer bir alt sınır mı, üst sınır mı?')}</legend>
          <div className="segmented">
            <label>
              <input type="radio" name="water-kind" checked={kind === 'min'} onChange={() => setKind('min')} />{t('En az')}</label>
            <label>
              <input type="radio" name="water-kind" checked={kind === 'max'} onChange={() => setKind('max')} />{t('En fazla')}</label>
          </div>
        </fieldset>
      )}
      <NumberField name="water-goal" label={t('Günlük miktar')} unit="ml" value={goal} onChange={(v) => { setGoal(v); setError(undefined); }} inputMode="numeric" error={error} />
      {source === 'self' && (
        <p className="note" style={{ marginTop: 12 }}>
          <IconInfo />
          <span>{t('Genel değer, yiyecekler dahil günde 2–2,5 litredir (EFSA). Hastalığınız varsa hekiminize danışın.')}</span>
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block btn-big" style={{ marginTop: 18 }} disabled={saving}>{t('Su hedefini kaydet')}</button>
    </form>
    {leave.sheet}
    </>
  );
}

function PreferencesForm({ profile }: { profile: Profile }) {
  const toast = useToast();
  const [diet, setDiet] = useState<DietChoice | undefined>(dietOf(profile));
  const [noPork, setNoPork] = useState(profile.noPork ?? false);
  const [allergens, setAllergens] = useState<AllergenId[]>(profile.allergens);
  const [pantry, setPantry] = useState<string[]>(profile.pantry);
  const [item, setItem] = useState('');
  const write = useSave();
  const [saving, setSaving] = useState(false);
  const answers = JSON.stringify([diet, noPork, [...allergens].sort(), pantry, item.trim()]);
  const [initialAnswers] = useState(answers);
  const leave = useLeaveGuard(answers !== initialAnswers && !saving, t('Tercihlerdeki değişiklikler kaydedilmez.'));

  function addPantry() {
    const parts = item
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length >= 2 && s.length <= 40);
    if (!parts.length) return;
    setPantry((l) => [...new Set([...l, ...parts])].slice(0, 60));
    setItem('');
  }

  async function save() {
    const { id: _i, createdAt: _c, updatedAt: _u, diet: _d, ...rest } = profile;
    setSaving(true);
    const ok = await write(() => saveProfile({ ...rest, createdAt: profile.createdAt, vegetarian: diet === 'vejetaryen' || diet === 'vegan', ...(diet ? { diet } : {}), noPork, allergens, pantry }));
    setSaving(false);
    if (!ok) return;
    toast.show(t('Tercihler kaydedildi.'));
    navigate('/ayarlar');
  }

  return (
    <>
      <fieldset style={{ marginTop: 0 }}>
        <legend>{t('Beslenme biçimi')}</legend>
        <div className="choices">
          {([undefined, 'balik', 'vejetaryen', 'vegan'] as const).map((d) => (
            <label className="choice" key={d ?? 'hepsi'}>
              <input type="radio" name="diet" checked={diet === d} onChange={() => setDiet(d)} />
              <span className="text">
                <strong>{d ? DIET_LABELS[d][0] : t('Her şeyi yerim')}</strong>
                {d && <span>{DIET_LABELS[d][1]}</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="choice" style={{ marginTop: 10 }}>
        <input type="checkbox" name="no-pork" checked={noPork} onChange={(e) => setNoPork(e.target.checked)} />
        <span className="text">
          <strong>{t('Domuz eti yemem')}</strong>
          <span>{t('İçerebilecek yemekler önerilmez. Helal kesim bilgisi yoktur.')}</span>
        </span>
      </label>

      <fieldset>
        <legend>{t('Alerjen ya da kaçındığım besinler')}</legend>
        <div className="choices">
          {(Object.keys(ALLERGEN_LABELS) as AllergenId[]).map((a) => (
            <label className="choice" key={a}>
              <input
                type="checkbox"
                name={`allergen-${a}`}
                checked={allergens.includes(a)}
                onChange={(e) => setAllergens((l) => (e.target.checked ? [...l, a] : l.filter((x) => x !== a)))}
              />
              <span className="text">
                <strong>{ALLERGEN_LABELS[a]}</strong>
              </span>
            </label>
          ))}
        </div>
        <p className="note warn" style={{ marginTop: 10 }}>
          <IconInfo />
          <span>{t('Uyarılar tipik tariflere göredir, kabuklu deniz ürünlerini kapsamaz. Alerjiniz varsa içeriği kontrol edin.')}</span>
        </p>
      </fieldset>

      <section className="section" aria-labelledby="pantry-h">
        <h2 id="pantry-h">{t('Evdeki malzemeler')}</h2>
        <p className="hint" style={{ marginTop: 4 }}>{t('Bunları kullanan yemekler öne çıkar.')}</p>
        <form
          className="inline-form"
          style={{ marginTop: 10 }}
          onSubmit={(e) => {
            e.preventDefault();
            addPantry();
          }}
        >
          <div className="field">
            <label htmlFor="pantry-input">{t('Malzeme')}</label>
            <input id="pantry-input" name="pantry" type="text" autoComplete="off" value={item} onChange={(e) => setItem(e.target.value)} placeholder={t('ör. yumurta, mercimek…')} />
          </div>
          <button type="submit" className="btn btn-secondary">
            <IconPlus />{' '}{t('Ekle')}</button>
        </form>
        {pantry.length > 0 && (
          <ul className="chips" style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }} aria-label={t('Evdeki malzemeler')}>
            {pantry.map((p) => (
              <li key={p}>
                <button type="button" className="chip" aria-label={t('{0} malzemesini çıkar', p)} onClick={(e) => { keepFocus(e.currentTarget); setPantry((l) => l.filter((x) => x !== p)); }}>
                  {p}
                  <IconTrash />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="btn btn-primary btn-block btn-big" style={{ marginTop: 22 }} onClick={save} disabled={saving}>{t('Tercihleri kaydet')}</button>
      {leave.sheet}
    </>
  );
}

/** Bu sayıdan uzun listede arama alanı çıkar */
const SEARCH_FROM = 20;

function CustomFoods() {
  const foods = useCustomFoods();
  const toast = useToast();
  const save = useSave();
  const [editing, setEditing] = useState<Food | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Food | null>(null);
  const opener = useRef<Element>(null);
  const [q, setQ] = useState('');
  const searchable = foods.length > SEARCH_FROM;
  const shown = searchable && q.trim() ? searchFoods(q, foods, foods.length) : [...foods].sort((a, b) => a.name.localeCompare(b.name, 'tr'));

  return (
    <>
      <button type="button" className="btn btn-primary btn-block" style={{ margin: '0 0 14px' }} onClick={() => setAdding(true)}>
        <IconPlus />{' '}{t('Özel yemek ekle')}</button>
      {foods.length === 0 ? (
        <div className="empty">
          <strong>{t('Henüz özel yemeğiniz yok.')}</strong>
        </div>
      ) : (
        <>
        {searchable && (
          <div className="field search-field">
            <label htmlFor="own-search" className="visually-hidden">{t('Özel yemek ara')}</label>
            <div className="input-unit">
              <input id="own-search" name="own-search" type="search" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={t('Özel yemek ara')} value={q} onChange={(e) => setQ(e.target.value)} />
              <span className="unit" aria-hidden="true">
                <IconSearch width={21} height={21} />
              </span>
            </div>
          </div>
        )}
        {shown.length === 0 && <p role="status" style={{ marginTop: 12 }}>{t('“{0}” listede yok.', q.trim())}</p>}
        <ul className="list" style={{ marginTop: searchable ? 14 : 0 }}>
          {shown.map((f) => (
              <li key={f.id}>
                <div className="list-row">
                  <Dish id={f.id} name={f.name} d={48} />
                  <span className="grow">
                    <span className="title" style={{ display: 'block' }}>
                      {f.name}
                    </span>
                    <span className="sub">
                      {f.measures[0] ? `1 ${f.measures[0].label}` : '100 g'} = {fmtKcal(f.measures[0] ? itemNutrients(makeItem(f, 0, 1)).kcal : f.per100.kcal)}
                    </span>
                  </span>
                  <span className="icon-actions">
                    <button type="button" className="icon-btn" aria-label={t('{0} yemeğini düzenle', f.name)} onClick={() => (f.recipe ? navigate(`/tarif/${f.id}/duzenle`) : setEditing(f))}>
                      <IconEdit />
                    </button>
                    <button type="button" className="icon-btn" aria-label={t('{0} yemeğini sil', f.name)} onClick={(e) => { opener.current = e.currentTarget; setDeleting(f); }}>
                      <IconTrash />
                    </button>
                  </span>
                </div>
              </li>
            ))}
        </ul>
        </>
      )}
      <CustomFoodSheet
        open={adding || !!editing}
        initial={editing ?? undefined}
        onClose={() => {
          setAdding(false);
          setEditing(null);
        }}
        onSaved={(f) => {
          setAdding(false);
          setEditing(null);
          toast.show(t('{0} kaydedildi.', f.name));
        }}
      />
      <ConfirmSheet
        open={!!deleting}
        title={t('Özel yemek silinsin mi?')}
        confirmLabel={t('Yemeği sil')}
        danger
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const f = deleting;
          keepFocus(opener.current);
          setDeleting(null);
          if (await save(() => deleteCustomFood(f.id))) toast.show(t('{0} silindi.', f.name));
        }}
      >
        <p>{t('“{0}” aramada artık çıkmaz. Önceki öğünleriniz değişmez.', deleting?.name ?? '')}</p>
      </ConfirmSheet>
    </>
  );
}
