import { t } from './lib/i18n';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { askLeave, href, navigate, useRoute } from './lib/router';
import { setPendingPhoto } from './lib/pendingPhoto';
import { useOnline } from './hooks/useData';
import { useToday } from './hooks/useToday';
import { nextMealType } from './hooks/useNextMeal';
import { IconCamera, IconHistory, IconOffline, IconPlate, IconScale, IconSliders } from './components/Icons';
import { Scallop } from './components/Plate';
import { isValidDateKey } from './lib/dates';
import { TodayScreen } from './screens/Today';
import { AddMealScreen } from './screens/AddMeal';
import { HistoryScreen } from './screens/History';
import { WeightScreen } from './screens/Weight';
import { SettingsScreen } from './screens/Settings';
import { NotFound } from './screens/NotFound';
import { ErrorBoundary, Failed } from './components/ErrorBoundary';
import { MoveBanner } from './components/MoveBanner';
import { onOldSite } from './lib/site';
import { db } from './lib/db';
import { mealsForDate } from './lib/repo';

const ReportScreen = lazy(() => import('./screens/Report').then((m) => ({ default: m.ReportScreen })));
const RecipesScreen = lazy(() => import('./screens/Recipes').then((m) => ({ default: m.RecipesScreen })));
const PlanScreen = lazy(() => import('./screens/Plan').then((m) => ({ default: m.PlanScreen })));
const ShoppingScreen = lazy(() => import('./screens/Shopping').then((m) => ({ default: m.ShoppingScreen })));
// Eski adresten kayıt taşıma (docs/yemilo-gecisi.md)
const MoveScreen = lazy(() => import('./screens/Move').then((m) => ({ default: m.MoveScreen })));
// Üyelik taslağı: `MEMBERSHIP_ENABLED` buraya yazılmaz, derleyici onu eleyemez ve taslak pakete girer (scripts/check-bundle.mjs)
const MembershipScreen = import.meta.env.DEV ? lazy(() => import('./screens/Membership').then((m) => ({ default: m.MembershipScreen }))) : null;
// Yapay zekâ test ekranı yalnız `npm run dev` içinde vardır; derlemede bu satır null olur ve dosya pakete girmez (tests/unit/ailab.test.ts)
const AiLab = import.meta.env.DEV ? lazy(() => import('../dev/ai-lab/AiLab')) : null;

type Tab = 'bugun' | 'gecmis' | 'kilo' | 'ayarlar';

const TABS: { id: Tab; label: string; to: string; Icon: typeof IconPlate }[] = [
  { id: 'bugun', label: t('Bugün'), to: '/', Icon: IconPlate },
  { id: 'gecmis', label: t('Geçmiş'), to: '/gecmis', Icon: IconHistory },
  { id: 'kilo', label: t('Kilo'), to: '/kilo', Icon: IconScale },
  { id: 'ayarlar', label: t('Ayarlar'), to: '/ayarlar', Icon: IconSliders },
];

/** Yeni sürüm sayfayı bir kez yeniler; iki yerden haber gelebilir */
let reloading = false;
const reload = () => {
  if (reloading) return;
  reloading = true;
  window.location.reload();
};

/** Veritabanı açılamazsa sorgular ses çıkarmaz ve ekranlar "Yükleniyor…" yazısında kalır; bu yüzden ayrıca bakılır. */
function useDbFailed(): boolean {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const late = setTimeout(() => setFailed(true), 10_000);
    const done = (bad: boolean) => {
      clearTimeout(late);
      setFailed(bad);
    };
    db.open().then(() => done(false), () => done(true));
    return () => clearTimeout(late);
  }, []);
  return failed;
}

export default function App() {
  const route = useRoute();
  const today = useToday();
  const online = useOnline();
  const dbFailed = useDbFailed();
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // Hazır yordam ilk ziyarette sayfayı yenilemez: açılışta denetleyen bir sürüm yoktu
    onNeedRefresh: () => navigator.serviceWorker.addEventListener('controllerchange', reload),
    onNeedReload: reload,
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    },
  });

  const update = () => {
    // Çıkış sorusunda "kal" denmişse yeniden denenebilsin
    reloading = false;
    void updateServiceWorker();
    // Yeni sürüm başka sekmede çoktan devraldıysa haber gelmez
    setTimeout(reload, 3000);
  };

  // Ekran değişince başa kaydır ve ekran okuyucu için odağı ana içeriğe taşı
  const routeKey = route.path + '?' + route.query.toString();
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }, [routeKey]);

  const [first, second, third] = route.segments;
  let screen: React.ReactNode;
  let tab: Tab | null = 'bugun';
  // İlk kurulumda alt sekmeler yalnız dikkat dağıtır
  const setup = first === 'ayarlar' && second === 'profil' && route.query.get('ilk') === '1';
  let savebar = false;
  /** Çekim düğmesi görüntülenen güne yazar */
  let day = today;

  switch (first) {
    case undefined:
      screen = <TodayScreen date={today} today={today} />;
      break;
    case 'gun':
      if (second && isValidDateKey(second)) {
        screen = <TodayScreen date={second} today={today} />;
        tab = second === today ? 'bugun' : 'gecmis';
        day = second;
      } else screen = <NotFound />;
      break;
    case 'ekle':
      screen = <AddMealScreen key={routeKey} today={today} query={route.query} />;
      tab = null;
      savebar = true;
      break;
    case 'ogun':
      screen = <AddMealScreen key={routeKey} today={today} query={route.query} mealId={second} />;
      tab = null;
      savebar = true;
      break;
    case 'gecmis':
      screen = <HistoryScreen today={today} />;
      tab = 'gecmis';
      break;
    case 'rapor':
      screen = <ReportScreen today={today} query={route.query} />;
      tab = 'gecmis';
      break;
    case 'tarif':
      screen = <RecipesScreen key={route.path} today={today} id={second} action={third} />;
      break;
    case 'plan':
      screen = <PlanScreen today={today} query={route.query} />;
      break;
    case 'alisveris':
      screen = <ShoppingScreen />;
      break;
    case 'kilo':
      screen = <WeightScreen today={today} />;
      tab = 'kilo';
      break;
    case 'ayarlar':
      screen = <SettingsScreen sub={second} query={route.query} today={today} />;
      tab = setup ? null : 'ayarlar';
      break;
    case 'tasi':
      screen = <MoveScreen />;
      tab = null;
      break;
    case 'uyelik':
      screen = MembershipScreen ? <MembershipScreen /> : <NotFound />;
      tab = 'ayarlar';
      break;
    case 'gelistirici':
      screen = AiLab ? <AiLab /> : <NotFound />;
      if (AiLab) tab = null;
      break;
    default:
      screen = <NotFound />;
  }

  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => {
        e.preventDefault();
        mainRef.current?.focus();
      }}>{t('İçeriğe geç')}</a>
      <div className={savebar ? 'app with-savebar' : 'app'}>
        {!online && (
          <div className="banner offline" role="status">
            <IconOffline />
            <span className="grow">{t('Çevrimdışısınız. Kayıtlar yine kaydedilir.')}</span>
          </div>
        )}
        {needRefresh && (
          <div className="banner" role="status">
            <span className="grow">{t('Yeni sürüm hazır.')}</span>
            <button type="button" className="btn btn-secondary" onClick={update}>{t('Güncelle')}</button>
          </div>
        )}
        {onOldSite && first !== 'tasi' && !setup && !dbFailed && (
          <ErrorBoundary resetKey={routeKey} fallback={null}>
            <MoveBanner />
          </ErrorBoundary>
        )}
        <main id="main" ref={mainRef} tabIndex={-1}>
          <ErrorBoundary resetKey={routeKey}>
            {dbFailed ? (
              <Failed title={t('Kayıtlar açılamadı.')} text={t('Sayfayı yenileyin.')} />
            ) : (
              <Suspense fallback={<p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>}>{screen}</Suspense>
            )}
          </ErrorBoundary>
        </main>
      </div>
      {tab && (
        <ErrorBoundary resetKey={routeKey} fallback={null}>
          <TabBar tab={tab} day={day} today={today} />
        </ErrorBoundary>
      )}
    </>
  );
}

function TabBar({ tab, day, today }: { tab: Tab; day: string; today: string }) {
  const item = ({ id, label, to, Icon }: (typeof TABS)[number]) => (
    <li key={id}>
      <a href={href(to)} aria-current={tab === id ? 'page' : undefined}>
        <span className="tab-icon">
          <Scallop />
          <Icon />
        </span>
        <span>{label}</span>
      </a>
    </li>
  );
  return (
    <nav className="tabbar" aria-label={t('Ana bölümler')}>
      <ul>
        {TABS.slice(0, 2).map(item)}
        <li className="tab-camera">
          <label className="camera-btn file-btn">
            <Scallop />
            <IconCamera />
            <input
              type="file"
              name="quick-photo"
              accept="image/*"
              capture="environment"
              aria-label={t('Fotoğrafla öğün ekle')}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                // Sekmeler çizilirken veritabanına sorulmaz: okunamazsa alt menü de kaybolurdu
                const next = nextMealType(await mealsForDate(day).catch(() => []), day === today);
                askLeave(() => {
                  setPendingPhoto(file);
                  navigate(`/ekle?tarih=${day}&ogun=${next}`);
                });
              }}
            />
          </label>
        </li>
        {TABS.slice(2).map(item)}
      </ul>
    </nav>
  );
}
