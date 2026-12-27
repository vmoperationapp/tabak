import { lang, setLang, t, type Lang } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { lazy, Suspense, useEffect, useState } from 'react';
import { db } from '../lib/db';
import { useProfile, useTargets, useCustomFoods, useSetting } from '../hooks/useData';
import { href, navigate } from '../lib/router';
import { fmtDateTime, fmtKcal, fmtMl, parseDecimal } from '../lib/format';
import { saveProfile, deleteCustomFood } from '../lib/repo';
import { ALLERGEN_LABELS } from '../data/catalog';
import { DEFAULT_WATER_ML, SOURCES } from '../lib/nutrition';
import { itemNutrients, makeItem } from '../lib/portions';
import type { AllergenId, DietChoice, Food, Profile, WaterSettings } from '../lib/types';
import { DIET_LABELS, dietOf } from '../lib/foodFit';
import { IconAlert, IconBell, IconBook, IconCamera, IconChevronRight, IconDownload, IconDrop, IconEdit, IconInfo, IconLeaf, IconLock, IconPlus, IconTrash, IconUpload, IconUser } from '../components/Icons';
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

export function SettingsScreen({ sub, query, today }: { sub?: string; query: URLSearchParams; today: string }) {
  const profile = useProfile();
  if (profile === undefined) return <p className="muted">{t('Yükleniyor…')}</p>;

  switch (sub) {
    case 'profil':
      return (
        <SubPage title={profile ? t('Profil ve hedefler') : t('Profil oluştur')} back={query.get('ilk') ? '/' : '/ayarlar'}>
          <ProfileForm key={profile?.updatedAt} profile={profile} first={!!query.get('ilk')} today={today} />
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
        <SubPage title={t('Yedekleme ve veriler')}>
          <Suspense fallback={<p className="muted">{t('Yükleniyor…')}</p>}>
            <BackupScreen />
          </Suspense>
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
        <SubPage title={t('Hata kayıtları')}>
          <ErrorLogScreen />
        </SubPage>
      );
    case 'gorsel':
      return (
        <SubPage title={t('Fotoğraftan öneri ve etiket okuma')}>
          <VisionSettings />
        </SubPage>
      );
    case 'gizlilik':
      return (
        <SubPage title={t('Gizlilik')}>
          <Suspense fallback={<p className="muted">{t('Yükleniyor…')}</p>}>
            <PrivacyScreen />
          </Suspense>
        </SubPage>
      );
    case 'hakkinda':
      return (
        <SubPage title={t('Yöntem ve kaynaklar')}>
          <About />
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
      <BackHead to={back} toLabel={back === '/' ? t('Bugün') : t('Ayarlar')} title={title} />
      {children}
    </>
  );
}

function NeedsProfile({ profile, children }: { profile: Profile | null; children: (p: Profile) => React.ReactNode }) {
  if (!profile)
    return (
      <div className="empty">
        <strong>{t('Önce profil oluşturun.')}</strong>
        <span>{t('Bu ayarlar profilinizle birlikte saklanır ve yedeklenir.')}</span>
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

function SettingsHome({ profile }: { profile: Profile | null }) {
  const targets = useTargets(profile);
  const foods = useCustomFoods();
  const lastBackup = useSetting<number | null>('lastBackupAt', null);
  const vision = useSetting('visionEnabled', false);
  const labelReading = useSetting('labelReadingEnabled', false);
  const errors = useLiveQuery(() => db.errors.count(), [], 0) ?? 0;
  const installed = isStandalone();

  const targetText = !profile
    ? t('Henüz profil yok')
    : targets?.targets
      ? t('{0} hedef {1}', targets.mode === 'manual' ? t('Elle girilen') : t('Tahmini'), fmtKcal(targets.targets.kcal))
      : t('Otomatik hedef yok; yalnız kayıt');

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
          <span className="sub">{targetText}</span>
        </span>
        <IconChevronRight className="chev" />
      </a>

      <h2 className="group-h">{t('Beslenme')}</h2>
      <ul className="list">
        <Row
          Icon={IconDrop}
          to="/ayarlar/su"
          title={t('Su hedefi')}
          sub={profile ? `${profile.water.source === 'doctor' ? `${t('Hekim ')}${profile.water.doctorKind === 'max' ? t('sınırı') : t('hedefi')} ` : ''}${fmtMl(profile.water.goalMl)}` : t('Varsayılan {0}', fmtMl(DEFAULT_WATER_ML))}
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
              : t('Öğün önerilerini kişiselleştirir')
          }
        />
        <Row Icon={IconBook} to="/ayarlar/yemekler" title={t('Özel yemeklerim')} sub={foods.length ? t('{0} yemek', foods.length) : t('Katalogda olmayan yemekleriniz')} />
      </ul>

      <h2 className="group-h">{t('Uygulama')}</h2>
      <ul className="list">
        <Row Icon={IconBell} to="/ayarlar/hatirlatici" title={t('Hatırlatıcılar')} sub={__NATIVE__ ? t('Öğün ve su saatleri') : t('Öğün ve su saatleri, takviminiz üzerinden')} />
        <Row Icon={IconCamera} to="/ayarlar/gorsel" title={t('Fotoğraftan öneri ve etiket okuma')} sub={[vision && t('Fotoğraftan öneri açık'), labelReading && t('Etiket okuma açık')].filter(Boolean).join(', ') || t('Kapalı')} />
      </ul>

      <LanguagePicker />
      <ThemePicker />

      <h2 className="group-h">{t('Verileriniz')}</h2>
      <ul className="list">
        <Row Icon={IconDownload} to="/ayarlar/yedek" title={t('Yedekleme, geri yükleme ve silme')} sub={lastBackup ? t('Son yedek: {0}', fmtDateTime(lastBackup)) : t('Henüz yedek alınmadı')} />
        <Row Icon={IconUpload} to="/tasi" title={onOldSite ? t('Yemilo’ya taşı') : t('Tabak’taki kayıtlarımı getir')} sub={onOldSite ? t('Uygulamanın yeni adresi: ziftbase.com/yemilo') : t('Uygulamayı eski adıyla kullandıysanız')} />
        <Row Icon={IconLock} to="/ayarlar/gizlilik" title={t('Gizlilik')} sub={t('Ne saklanır, dışarı ne gider')} />
        <Row Icon={IconInfo} to="/ayarlar/hakkinda" title={t('Yöntem, kaynaklar ve lisanslar')} sub={t('Hesaplar nasıl yapılıyor')} />
        {errors > 0 && <Row Icon={IconAlert} to="/ayarlar/hatalar" title={t('Hata kayıtları')} sub={t('{0} kayıt, yalnız bu cihazda', errors)} />}
      </ul>

      {!installed && !onOldSite && <InstallHelp />}
    </>
  );
}

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: t('Cihaz ayarı') },
  { id: 'light', label: t('Açık') },
  { id: 'dark', label: t('Koyu') },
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

function InstallHelp() {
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
        <p>{t('Ana ekrana eklenen uygulama tam ekran açılır, çevrimdışı çalışır ve iPhone’da verilerinizin tarayıcı tarafından silinme riskini azaltır.')}</p>
        {canPrompt && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              await deferredPrompt?.prompt();
              deferredPrompt = null;
              setCanPrompt(false);
            }}
          >{t('Uygulamayı yükle')}</button>
        )}
        <p>
          <strong>iPhone (Safari):</strong>{' '}{t('Alttaki Paylaş düğmesine dokunun, “Ana Ekrana Ekle”yi seçin.')}</p>
        <p>
          <strong>Android (Chrome):</strong>{' '}{t('Sağ üstteki ⋮ menüsünden “Uygulamayı yükle” ya da “Ana ekrana ekle”yi seçin.')}</p>
      </div>
    </section>
  );
}

function WaterSettingsForm({ profile }: { profile: Profile }) {
  const toast = useToast();
  const [goal, setGoal] = useState(String(profile.water.goalMl));
  const [source, setSource] = useState<WaterSettings['source']>(profile.water.source);
  const [kind, setKind] = useState<'min' | 'max'>(profile.water.doctorKind ?? 'min');
  const [error, setError] = useState<string>();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = parseDecimal(goal);
    if (!(v >= 250 && v <= 8000)) {
      setError(t('250 ile 8.000 ml arasında bir değer girin.'));
      return;
    }
    const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = profile;
    await saveProfile({ ...rest, createdAt: profile.createdAt, water: { goalMl: Math.round(v), source, doctorKind: source === 'doctor' ? kind : undefined } });
    toast.show(t('Su hedefi kaydedildi.'));
    navigate('/ayarlar');
  }

  return (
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
      {source === 'self' ? (
        <p className="note" style={{ marginTop: 12 }}>
          <IconInfo />
          <span>{t('Genel başvuru değeri: EFSA’ya göre yetişkinlerde yiyeceklerden gelen dahil günlük toplam su alımı kadınlarda yaklaşık 2,0 L, erkeklerde 2,5 L’dir. Hastalığınız varsa hekiminizin önerisini kullanın.')}</span>
        </p>
      ) : (
        <p className="note" style={{ marginTop: 12 }}>
          <IconInfo />
          <span>{t('Uygulama hekim hedefinizi değiştirmez ve buna dair öneri üretmez; yalnızca kayıtlarınızı bu değerle karşılaştırır.')}</span>
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block btn-big" style={{ marginTop: 18 }}>{t('Su hedefini kaydet')}</button>
    </form>
  );
}

function PreferencesForm({ profile }: { profile: Profile }) {
  const toast = useToast();
  const [diet, setDiet] = useState<DietChoice | undefined>(dietOf(profile));
  const [noPork, setNoPork] = useState(profile.noPork ?? false);
  const [allergens, setAllergens] = useState<AllergenId[]>(profile.allergens);
  const [pantry, setPantry] = useState<string[]>(profile.pantry);
  const [item, setItem] = useState('');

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
    await saveProfile({ ...rest, createdAt: profile.createdAt, vegetarian: diet === 'vejetaryen' || diet === 'vegan', ...(diet ? { diet } : {}), noPork, allergens, pantry });
    toast.show(t('Tercihler kaydedildi.'));
    navigate('/ayarlar');
  }

  return (
    <>
      <p className="muted">{t('Bu bilgiler önerilerde, haftalık planda, tariflerde ve yemek aramasındaki uyarılarda kullanılır; cihazınızdan çıkmaz.')}</p>
      <fieldset style={{ marginTop: 16 }}>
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
          <span>{t('İçeren ya da içerebilecek yemekler önerilmez, aramada işaretlenir. Etin helal kesim olup olmadığını uygulama bilemez.')}</span>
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
          <span>{t('Katalogdaki alerjen bilgisi tipik tariflere göredir; ciddi alerjiniz varsa her yemeğin içeriğini ayrıca kontrol edin.')}</span>
        </p>
      </fieldset>

      <section className="section" aria-labelledby="pantry-h">
        <h2 id="pantry-h">{t('Evdeki malzemeler')}</h2>
        <p className="hint" style={{ marginTop: 4 }}>{t('Önerilerde bu malzemeleri kullanan tabaklar öne çıkar. Virgülle birden fazla yazabilirsiniz.')}</p>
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
                <button type="button" className="chip" aria-label={t('{0} malzemesini çıkar', p)} onClick={() => setPantry((l) => l.filter((x) => x !== p))}>
                  {p}
                  <IconTrash />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="btn btn-primary btn-block btn-big" style={{ marginTop: 22 }} onClick={save}>{t('Tercihleri kaydet')}</button>
    </>
  );
}

function CustomFoods() {
  const foods = useCustomFoods();
  const toast = useToast();
  const [editing, setEditing] = useState<Food | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Food | null>(null);

  return (
    <>
      <p className="muted">{t('Katalogda olmayan yemekleriniz. Silmek, bu yemekle daha önce kaydettiğiniz öğünleri değiştirmez.')}</p>
      <button type="button" className="btn btn-primary btn-block" style={{ margin: '14px 0' }} onClick={() => setAdding(true)}>
        <IconPlus />{' '}{t('Özel yemek ekle')}</button>
      {foods.length === 0 ? (
        <div className="empty">
          <strong>{t('Henüz özel yemeğiniz yok.')}</strong>
          <span>{t('Paket etiketinden ya da tarifinizden değerleri girerek ekleyebilirsiniz.')}</span>
        </div>
      ) : (
        <ul className="list">
          {[...foods]
            .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
            .map((f) => (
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
                  <button type="button" className="icon-btn" aria-label={t('{0} yemeğini düzenle', f.name)} onClick={() => (f.recipe ? navigate(`/tarif/${f.id}/duzenle`) : setEditing(f))}>
                    <IconEdit />
                  </button>
                  <button type="button" className="icon-btn" aria-label={t('{0} yemeğini sil', f.name)} onClick={() => setDeleting(f)}>
                    <IconTrash />
                  </button>
                </div>
              </li>
            ))}
        </ul>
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
          await deleteCustomFood(f.id);
          setDeleting(null);
          toast.show(t('{0} silindi.', f.name));
        }}
      >
        <p>{t('“{0}” aramada artık çıkmaz. Önceki öğünlerinizdeki kayıtlar aynen kalır.', deleting?.name ?? '')}</p>
      </ConfirmSheet>
    </>
  );
}

/** Özet; metinlerin tamamını scripts/build-licenses.mjs üretir */
const COMPONENTS = [
  ['React, Zod, ONNX Runtime Web, zxing-wasm, barcode-detector, Workbox', 'MIT'],
  ['Dexie, Transformers.js', 'Apache-2.0'],
  [t('Görsel model SigLIP (Google)'), 'Apache-2.0'],
  [t('Etiket okuma modelleri PP-OCRv5 ve PP-OCRv6 (PaddleOCR)'), 'Apache-2.0'],
  ['Manrope, Young Serif', 'SIL OFL 1.1'],
  [t('Örnek yemek fotoğrafları (Wikimedia Commons)'), t('CC0, CC BY ve CC BY-SA; yazarları lisans dosyasında')],
  [t('USDA FoodData Central verisi'), t('kamu malı (CC0)')],
  [t('Open Food Facts verisi'), 'ODbL 1.0'],
];

function About() {
  return (
    <div className="prose">
      <section className="prose">
        <h2>{t('Hedefler nasıl hesaplanıyor?')}</h2>
        <ul>
          <li>{t('Bazal metabolizma hızı Mifflin–St Jeor denklemiyle hesaplanır: 10 × kilo + 6,25 × boy − 5 × yaş, kadınlarda −161, erkeklerde +5. Cinsiyet belirtilmezse −78 kullanılır.')}</li>
          <li>{t('Toplam harcama, bazal değer ile aktivite katsayısının (1,2–1,9) çarpımıdır.')}</li>
          <li>{t('Kilo vermede haftalık 0,25 veya 0,5 kg için 1 kg ≈ 7.700 kcal varsayımıyla günlük açık hesaplanır. Açık toplam harcamanın %25’ini geçmez; hedef kadınlarda 1.200, erkeklerde 1.500 kcal’nin altına indirilmez. Vücut kitle indeksi 18,5’in altındaysa açık uygulanmaz.')}</li>
          <li>{t('Protein kilogram başına 1,0 g (koruma) veya 1,2 g (kilo verme) alınır ve enerjinin %15–30’u ile sınırlanır; yağ enerjinin %30’u, karbonhidrat kalan kısımdır.')}</li>
          <li>{t('18 yaş altı, hamilelik veya emzirme, yeme bozukluğu öyküsü ya da özel tıbbi beslenme gereksinimi bildirildiğinde otomatik hedef ve kalori açığı üretilmez. Uzmanınızın verdiği hedefleri elle girebilirsiniz.')}</li>
        </ul>
        <p className="note">
          <IconInfo />
          <span>{t('Tüm hesaplar yaklaşıktır ve tıbbi tavsiye değildir. Denklemler ortalamaya dayanır; birkaç haftalık eğiliminize göre hedefi uzmanınızla ayarlayın.')}</span>
        </p>
      </section>

      <section className="prose">
        <h2>{t('Yemek kataloğu')}</h2>
        <p>{t('Lif, vitamin ve mineraller USDA kayıtlarından gelir; ev yemeklerinde tarifteki malzemelerden hesaplanır ve pişirmede C vitamininin %40’ının, folatın %30’unun kaybolduğu varsayılır. Karşılığı bulunamayan yemekte değer boş bırakılır, sıfır sayılmaz.')}</p>
        <p>{t('Katalogdaki değerler 100 g yenebilir kısım için yaklaşık değerlerdir. Standart ev tarifleri ile genel besin bileşim tablolarından (USDA FoodData Central, TürKomp gibi) derlenmiş tahminlerdir; laboratuvar ölçümü değildir. Ev tarifleri yağ miktarı ve porsiyona göre %20–30 farklı olabilir. Ev ölçüsü gramajları (kase, dilim, kaşık) her yemekte varsayım olarak gösterilir.')}</p>
      </section>

      <section className="prose">
        <h2>{t('Kaynaklar')}</h2>
        <ol>
          {SOURCES.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noreferrer noopener">
                {s.label}
              </a>
            </li>
          ))}
        </ol>
      </section>

      <section className="prose">
        <h2>{t('Açık kaynak bileşenler')}</h2>
        <ul>
          {COMPONENTS.map(([name, license]) => (
            <li key={name}>{`${name}: ${license}`}</li>
          ))}
        </ul>
        <p>
          <a href="./lisanslar.txt" target="_blank" rel="noopener">{t('Lisans metinlerinin tamamı')}</a>
        </p>
      </section>
      <p className="muted small">
        {t('Yemilo sürüm {0}', __APP_VERSION__)}. {t('Yemilo bir Zift Base ürünüdür:')} <a href="https://ziftbase.com/" target="_blank" rel="noreferrer noopener">ziftbase.com</a>
      </p>
    </div>
  );
}
