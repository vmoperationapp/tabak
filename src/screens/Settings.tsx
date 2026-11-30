import { lazy, Suspense, useEffect, useState } from 'react';
import { useProfile, useTargets, useCustomFoods, useSetting } from '../hooks/useData';
import { href, navigate } from '../lib/router';
import { fmtDateTime, fmtKcal, fmtMl, parseDecimal } from '../lib/format';
import { saveProfile, deleteCustomFood } from '../lib/repo';
import { ALLERGEN_LABELS } from '../data/catalog';
import { DEFAULT_WATER_ML, SOURCES } from '../lib/nutrition';
import { itemNutrients, makeItem } from '../lib/portions';
import type { AllergenId, Food, Profile, WaterSettings } from '../lib/types';
import { IconChevronLeft, IconChevronRight, IconEdit, IconInfo, IconPlus, IconTrash } from '../components/Icons';
import { NumberField } from '../components/Fields';
import { ConfirmSheet } from '../components/Sheet';
import { CustomFoodSheet } from '../components/CustomFoodSheet';
import { useToast } from '../components/Toast';
import { ProfileForm } from './ProfileForm';
import { VisionSettings } from './VisionSettings';
import { isStandalone } from '../lib/storage';

// Yedekleme (zod doğrulaması) ayrı parçada; yalnız bu ekran açılınca yüklenir
const BackupScreen = lazy(() => import('./Backup').then((m) => ({ default: m.BackupScreen })));

export function SettingsScreen({ sub, query, today }: { sub?: string; query: URLSearchParams; today: string }) {
  const profile = useProfile();
  if (profile === undefined) return <p className="muted">Yükleniyor…</p>;

  switch (sub) {
    case 'profil':
      return (
        <SubPage title={profile ? 'Profil ve hedefler' : 'Profil oluştur'} back={query.get('ilk') ? '/' : '/ayarlar'}>
          <ProfileForm profile={profile} first={!!query.get('ilk')} today={today} />
        </SubPage>
      );
    case 'su':
      return (
        <SubPage title="Su hedefi">
          <NeedsProfile profile={profile}>{(p) => <WaterSettingsForm profile={p} />}</NeedsProfile>
        </SubPage>
      );
    case 'tercihler':
      return (
        <SubPage title="Tercihler ve alerjenler">
          <NeedsProfile profile={profile}>{(p) => <PreferencesForm profile={p} />}</NeedsProfile>
        </SubPage>
      );
    case 'yemekler':
      return (
        <SubPage title="Özel yemeklerim">
          <CustomFoods />
        </SubPage>
      );
    case 'yedek':
      return (
        <SubPage title="Yedekleme ve veriler">
          <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
            <BackupScreen />
          </Suspense>
        </SubPage>
      );
    case 'gorsel':
      return (
        <SubPage title="Fotoğraftan öneri">
          <VisionSettings />
        </SubPage>
      );
    case 'hakkinda':
      return (
        <SubPage title="Yöntem ve kaynaklar">
          <About />
        </SubPage>
      );
    case undefined:
      return <SettingsHome profile={profile} />;
    default:
      return (
        <SubPage title="Bulunamadı">
          <p>Bu ayar sayfası yok.</p>
        </SubPage>
      );
  }
}

function SubPage({ title, back = '/ayarlar', children }: { title: string; back?: string; children: React.ReactNode }) {
  return (
    <>
      <header className="screen-head">
        <a className="back-link" href={href(back)}>
          <IconChevronLeft width={22} height={22} />
          <span className="visually-hidden">Geri: </span>
          {back === '/' ? 'Bugün' : 'Ayarlar'}
        </a>
      </header>
      <h1 style={{ marginBottom: 14 }}>{title}</h1>
      {children}
    </>
  );
}

function NeedsProfile({ profile, children }: { profile: Profile | null; children: (p: Profile) => React.ReactNode }) {
  if (!profile)
    return (
      <div className="empty">
        <strong>Önce profil oluşturun.</strong>
        <span>Bu ayarlar profilinizle birlikte saklanır ve yedeklenir.</span>
        <a className="btn btn-primary" href={href('/ayarlar/profil')}>
          Profil oluştur
        </a>
      </div>
    );
  return <>{children(profile)}</>;
}

function Row({ to, title, sub }: { to: string; title: string; sub?: string }) {
  return (
    <li>
      <a className="list-row" href={href(to)}>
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
  const installed = isStandalone();

  const targetText = !profile
    ? 'Henüz profil yok'
    : targets?.targets
      ? `${targets.mode === 'manual' ? 'Elle girilen' : 'Tahmini'} hedef ${fmtKcal(targets.targets.kcal)}`
      : 'Otomatik hedef yok; yalnız kayıt';

  return (
    <>
      <header className="screen-head">
        <h1>Ayarlar</h1>
      </header>
      <ul className="list">
        <Row to="/ayarlar/profil" title={profile ? 'Profil ve hedefler' : 'Profil oluştur'} sub={targetText} />
        <Row
          to="/ayarlar/su"
          title="Su hedefi"
          sub={profile ? `${profile.water.source === 'doctor' ? 'Hekim ' : ''}${profile.water.doctorKind === 'max' ? 'sınırı' : 'hedefi'} ${fmtMl(profile.water.goalMl)}` : `Varsayılan ${fmtMl(DEFAULT_WATER_ML)}`}
        />
        <Row
          to="/ayarlar/tercihler"
          title="Tercihler ve alerjenler"
          sub={
            profile
              ? [profile.vegetarian ? 'Vejetaryen' : '', profile.allergens.map((a) => ALLERGEN_LABELS[a]).join(', '), profile.pantry.length ? `${profile.pantry.length} malzeme evde` : '']
                  .filter(Boolean)
                  .join('; ') || 'Belirtilmedi'
              : 'Öğün önerilerini kişiselleştirir'
          }
        />
        <Row to="/ayarlar/yemekler" title="Özel yemeklerim" sub={foods.length ? `${foods.length} yemek` : 'Katalogda olmayan yemekleriniz'} />
        <Row to="/ayarlar/gorsel" title="Fotoğraftan öneri (deneysel)" sub={vision ? 'Açık' : 'Kapalı'} />
      </ul>

      <h2 style={{ margin: '28px 0 10px' }}>Verileriniz</h2>
      <ul className="list">
        <Row to="/ayarlar/yedek" title="Yedekleme, geri yükleme ve silme" sub={lastBackup ? `Son yedek: ${fmtDateTime(lastBackup)}` : 'Henüz yedek alınmadı'} />
        <Row to="/ayarlar/hakkinda" title="Yöntem, kaynaklar ve gizlilik" sub="Hesaplar nasıl yapılıyor, veriler nerede" />
      </ul>

      {!installed && <InstallHelp />}
    </>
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
      <h2 id="install-h" style={{ marginBottom: 10 }}>
        Ana ekrana ekleyin
      </h2>
      <div className="panel prose">
        <p>Ana ekrana eklenen uygulama tam ekran açılır, çevrimdışı çalışır ve iPhone’da verilerinizin tarayıcı tarafından silinme riskini azaltır.</p>
        {canPrompt && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              await deferredPrompt?.prompt();
              deferredPrompt = null;
              setCanPrompt(false);
            }}
          >
            Uygulamayı yükle
          </button>
        )}
        <p>
          <strong>iPhone (Safari):</strong> Alttaki Paylaş düğmesine dokunun, “Ana Ekrana Ekle”yi seçin.
        </p>
        <p>
          <strong>Android (Chrome):</strong> Sağ üstteki ⋮ menüsünden “Uygulamayı yükle” ya da “Ana ekrana ekle”yi seçin.
        </p>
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
      setError('250 ile 8.000 ml arasında bir değer girin.');
      return;
    }
    const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = profile;
    await saveProfile({ ...rest, createdAt: profile.createdAt, water: { goalMl: Math.round(v), source, doctorKind: source === 'doctor' ? kind : undefined } });
    toast.show('Su hedefi kaydedildi.');
    navigate('/ayarlar');
  }

  return (
    <form onSubmit={submit} noValidate>
      <fieldset style={{ marginTop: 0 }}>
        <legend>Hedefin kaynağı</legend>
        <div className="choices">
          <label className="choice">
            <input type="radio" name="water-source" checked={source === 'self'} onChange={() => setSource('self')} />
            <span className="text">
              <strong>Kendi belirlediğim hedef</strong>
            </span>
          </label>
          <label className="choice">
            <input type="radio" name="water-source" checked={source === 'doctor'} onChange={() => setSource('doctor')} />
            <span className="text">
              <strong>Hekimimin belirlediği sıvı hedefi</strong>
              <span>Ör. kalp veya böbrek hastalığında verilen sınır</span>
            </span>
          </label>
        </div>
      </fieldset>
      {source === 'doctor' && (
        <fieldset>
          <legend>Bu değer bir alt sınır mı, üst sınır mı?</legend>
          <div className="segmented">
            <label>
              <input type="radio" name="water-kind" checked={kind === 'min'} onChange={() => setKind('min')} />
              En az
            </label>
            <label>
              <input type="radio" name="water-kind" checked={kind === 'max'} onChange={() => setKind('max')} />
              En fazla
            </label>
          </div>
        </fieldset>
      )}
      <NumberField name="water-goal" label="Günlük miktar" unit="ml" value={goal} onChange={(v) => { setGoal(v); setError(undefined); }} inputMode="numeric" error={error} />
      {source === 'self' ? (
        <p className="note" style={{ marginTop: 12 }}>
          <IconInfo />
          <span>
            Genel başvuru değeri: EFSA’ya göre yetişkinlerde yiyeceklerden gelen dahil günlük toplam su alımı kadınlarda yaklaşık 2,0 L, erkeklerde
            2,5 L’dir. Hastalığınız varsa hekiminizin önerisini kullanın.
          </span>
        </p>
      ) : (
        <p className="note" style={{ marginTop: 12 }}>
          <IconInfo />
          <span>Uygulama hekim hedefinizi değiştirmez ve buna dair öneri üretmez; yalnızca kayıtlarınızı bu değerle karşılaştırır.</span>
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block btn-big" style={{ marginTop: 18 }}>
        Su hedefini kaydet
      </button>
    </form>
  );
}

function PreferencesForm({ profile }: { profile: Profile }) {
  const toast = useToast();
  const [veg, setVeg] = useState(profile.vegetarian);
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
    const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = profile;
    await saveProfile({ ...rest, createdAt: profile.createdAt, vegetarian: veg, allergens, pantry });
    toast.show('Tercihler kaydedildi.');
    navigate('/ayarlar');
  }

  return (
    <>
      <p className="muted">Bu bilgiler yalnızca “Ne yesem?” önerilerinde kullanılır.</p>
      <label className="choice" style={{ marginTop: 16 }}>
        <input type="checkbox" name="vegetarian" checked={veg} onChange={(e) => setVeg(e.target.checked)} />
        <span className="text">
          <strong>Vejetaryen beslenirim</strong>
          <span>Et, tavuk ve balık içeren öneriler gösterilmez</span>
        </span>
      </label>

      <fieldset>
        <legend>Alerjen ya da kaçındığım besinler</legend>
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
          <span>Katalogdaki alerjen bilgisi tipik tariflere göredir; ciddi alerjiniz varsa her yemeğin içeriğini ayrıca kontrol edin.</span>
        </p>
      </fieldset>

      <section className="section" aria-labelledby="pantry-h">
        <h2 id="pantry-h">Evdeki malzemeler</h2>
        <p className="hint" style={{ marginTop: 4 }}>
          Önerilerde bu malzemeleri kullanan tabaklar öne çıkar. Virgülle birden fazla yazabilirsiniz.
        </p>
        <form
          className="grid-2"
          style={{ gridTemplateColumns: '1fr auto', marginTop: 10, alignItems: 'end' }}
          onSubmit={(e) => {
            e.preventDefault();
            addPantry();
          }}
        >
          <div className="field">
            <label htmlFor="pantry-input">Malzeme</label>
            <input id="pantry-input" name="pantry" type="text" autoComplete="off" value={item} onChange={(e) => setItem(e.target.value)} placeholder="ör. yumurta, mercimek…" />
          </div>
          <button type="submit" className="btn btn-secondary">
            <IconPlus /> Ekle
          </button>
        </form>
        {pantry.length > 0 && (
          <ul className="chips" style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }} aria-label="Evdeki malzemeler">
            {pantry.map((p) => (
              <li key={p}>
                <button type="button" className="chip" aria-label={`${p} malzemesini çıkar`} onClick={() => setPantry((l) => l.filter((x) => x !== p))}>
                  {p}
                  <IconTrash />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="btn btn-primary btn-block btn-big" style={{ marginTop: 22 }} onClick={save}>
        Tercihleri kaydet
      </button>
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
      <p className="muted">Katalogda olmayan yemekleriniz. Silmek, bu yemekle daha önce kaydettiğiniz öğünleri değiştirmez.</p>
      <button type="button" className="btn btn-primary btn-block" style={{ margin: '14px 0' }} onClick={() => setAdding(true)}>
        <IconPlus /> Özel yemek ekle
      </button>
      {foods.length === 0 ? (
        <div className="empty">
          <strong>Henüz özel yemeğiniz yok.</strong>
          <span>Paket etiketinden ya da tarifinizden değerleri girerek ekleyebilirsiniz.</span>
        </div>
      ) : (
        <ul className="list">
          {[...foods]
            .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
            .map((f) => (
              <li key={f.id}>
                <div className="list-row">
                  <span className="grow">
                    <span className="title" style={{ display: 'block' }}>
                      {f.name}
                    </span>
                    <span className="sub">
                      1 {f.measures[0]?.label} = {fmtKcal(itemNutrients(makeItem(f, 0, 1)).kcal)}
                    </span>
                  </span>
                  <button type="button" className="icon-btn" aria-label={`${f.name} yemeğini düzenle`} onClick={() => setEditing(f)}>
                    <IconEdit />
                  </button>
                  <button type="button" className="icon-btn" aria-label={`${f.name} yemeğini sil`} onClick={() => setDeleting(f)}>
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
          toast.show(`${f.name} kaydedildi.`);
        }}
      />
      <ConfirmSheet
        open={!!deleting}
        title="Özel yemek silinsin mi?"
        confirmLabel="Yemeği sil"
        danger
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const f = deleting;
          await deleteCustomFood(f.id);
          setDeleting(null);
          toast.show(`${f.name} silindi.`);
        }}
      >
        <p>“{deleting?.name}” aramada artık çıkmaz. Önceki öğünlerinizdeki kayıtlar aynen kalır.</p>
      </ConfirmSheet>
    </>
  );
}

function About() {
  return (
    <div className="prose">
      <section className="prose">
        <h2>Hedefler nasıl hesaplanıyor?</h2>
        <ul>
          <li>
            Bazal metabolizma hızı Mifflin–St Jeor denklemiyle hesaplanır: 10 × kilo + 6,25 × boy − 5 × yaş, kadınlarda −161, erkeklerde +5.
            Cinsiyet belirtilmezse −78 kullanılır.
          </li>
          <li>Toplam harcama, bazal değer ile aktivite katsayısının (1,2–1,9) çarpımıdır.</li>
          <li>
            Kilo vermede haftalık 0,25 veya 0,5 kg için 1 kg ≈ 7.700 kcal varsayımıyla günlük açık hesaplanır. Açık toplam harcamanın %25’ini
            geçmez; hedef kadınlarda 1.200, erkeklerde 1.500 kcal’nin altına indirilmez. Vücut kitle indeksi 18,5’in altındaysa açık uygulanmaz.
          </li>
          <li>
            Protein kilogram başına 1,0 g (koruma) veya 1,2 g (kilo verme) alınır ve enerjinin %15–30’u ile sınırlanır; yağ enerjinin %30’u,
            karbonhidrat kalan kısımdır.
          </li>
          <li>
            18 yaş altı, hamilelik veya emzirme, yeme bozukluğu öyküsü ya da özel tıbbi beslenme gereksinimi bildirildiğinde otomatik hedef ve
            kalori açığı üretilmez. Uzmanınızın verdiği hedefleri elle girebilirsiniz.
          </li>
        </ul>
        <p className="note">
          <IconInfo />
          <span>
            Tüm hesaplar yaklaşıktır ve tıbbi tavsiye değildir. Denklemler ortalamaya dayanır; birkaç haftalık eğiliminize göre hedefi
            uzmanınızla ayarlayın.
          </span>
        </p>
      </section>

      <section className="prose">
        <h2>Yemek kataloğu</h2>
        <p>
          Katalogdaki değerler 100 g yenebilir kısım için yaklaşık değerlerdir. Standart ev tarifleri ile genel besin bileşim tablolarından
          (USDA FoodData Central, TürKomp gibi) derlenmiş tahminlerdir; laboratuvar ölçümü değildir. Ev tarifleri yağ miktarı ve porsiyona
          göre %20–30 farklı olabilir. Ev ölçüsü gramajları (kase, dilim, kaşık) her yemekte varsayım olarak gösterilir.
        </p>
      </section>

      <section className="prose">
        <h2>Gizlilik</h2>
        <ul>
          <li>Profil, öğün, fotoğraf, su, kilo ve notlarınız yalnızca bu cihazın tarayıcı veritabanında (IndexedDB) saklanır.</li>
          <li>Sunucu, hesap, reklam veya analiz servisi yoktur; uygulama verilerinizi hiçbir yere göndermez.</li>
          <li>Aynı bağlantıyı açan herkes kendi cihazında kendi kayıtlarını görür; kayıtlar cihazlar arasında paylaşılmaz.</li>
          <li>Tarayıcı verilerini silmek kayıtlarınızı da siler. Düzenli yedek alın.</li>
        </ul>
      </section>

      <section className="prose">
        <h2>Kaynaklar</h2>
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
      <p className="muted small">Tabak sürüm {__APP_VERSION__}</p>
    </div>
  );
}
