import { t } from './lib/i18n';
import { lazy, Suspense, useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { href, useRoute } from './lib/router';
import { useOnline } from './hooks/useData';
import { useToday } from './hooks/useToday';
import { useToast } from './components/Toast';
import { IconHistory, IconOffline, IconPlate, IconScale, IconSliders } from './components/Icons';
import { isValidDateKey } from './lib/dates';
import { TodayScreen } from './screens/Today';
import { AddMealScreen } from './screens/AddMeal';
import { HistoryScreen } from './screens/History';
import { WeightScreen } from './screens/Weight';
import { SettingsScreen } from './screens/Settings';
import { NotFound } from './screens/NotFound';
import { ErrorBoundary } from './components/ErrorBoundary';

const ReportScreen = lazy(() => import('./screens/Report').then((m) => ({ default: m.ReportScreen })));
const RecipesScreen = lazy(() => import('./screens/Recipes').then((m) => ({ default: m.RecipesScreen })));
const PlanScreen = lazy(() => import('./screens/Plan').then((m) => ({ default: m.PlanScreen })));
const ShoppingScreen = lazy(() => import('./screens/Shopping').then((m) => ({ default: m.ShoppingScreen })));
// Yapay zekâ test ekranı yalnız `npm run dev` içinde vardır; derlemede bu satır null olur ve dosya pakete girmez (tests/unit/ailab.test.ts)
const AiLab = import.meta.env.DEV ? lazy(() => import('../dev/ai-lab/AiLab')) : null;

type Tab = 'bugun' | 'gecmis' | 'kilo' | 'ayarlar';

const TABS: { id: Tab; label: string; to: string; Icon: typeof IconPlate }[] = [
  { id: 'bugun', label: t('Bugün'), to: '/', Icon: IconPlate },
  { id: 'gecmis', label: t('Geçmiş'), to: '/gecmis', Icon: IconHistory },
  { id: 'kilo', label: t('Kilo'), to: '/kilo', Icon: IconScale },
  { id: 'ayarlar', label: t('Ayarlar'), to: '/ayarlar', Icon: IconSliders },
];

export default function App() {
  const route = useRoute();
  const today = useToday();
  const online = useOnline();
  const toast = useToast();
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    },
  });

  useEffect(() => {
    if (offlineReady) {
      toast.show(t('Uygulama çevrimdışı kullanıma hazır.'), { wait: true });
      setOfflineReady(false);
    }
  }, [offlineReady, setOfflineReady, toast]);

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
  let layout: 'cta' | 'plain' | 'savebar' = 'plain';

  switch (first) {
    case undefined:
      screen = <TodayScreen date={today} today={today} />;
      layout = 'cta';
      break;
    case 'gun':
      if (second && isValidDateKey(second)) {
        screen = <TodayScreen date={second} today={today} />;
        tab = second === today ? 'bugun' : 'gecmis';
        layout = 'cta';
      } else screen = <NotFound />;
      break;
    case 'ekle':
      screen = <AddMealScreen key={routeKey} today={today} query={route.query} />;
      tab = null;
      layout = 'savebar';
      break;
    case 'ogun':
      screen = <AddMealScreen key={routeKey} today={today} query={route.query} mealId={second} />;
      tab = null;
      layout = 'savebar';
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
    case 'gelistirici':
      screen = AiLab ? <AiLab /> : <NotFound />;
      if (AiLab) tab = null;
      break;
    default:
      screen = <NotFound />;
  }

  const appClass = ['app', layout === 'plain' ? 'no-cta' : '', layout === 'savebar' ? 'with-savebar' : ''].filter(Boolean).join(' ');

  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => {
        e.preventDefault();
        mainRef.current?.focus();
      }}>{t('İçeriğe geç')}</a>
      <div className={appClass}>
        {!online && (
          <div className="banner offline" role="status">
            <IconOffline />
            <span className="grow">{t('Çevrimdışısınız. Kayıtlarınız bu cihazda saklanmaya devam ediyor.')}</span>
          </div>
        )}
        {needRefresh && (
          <div className="banner" role="status">
            <span className="grow">{t('Uygulamanın yeni sürümü hazır.')}</span>
            <button type="button" className="btn btn-secondary" onClick={() => updateServiceWorker(true)}>{t('Güncelle')}</button>
          </div>
        )}
        <main id="main" ref={mainRef} tabIndex={-1}>
          <ErrorBoundary resetKey={routeKey}>
            <Suspense fallback={<p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>}>{screen}</Suspense>
          </ErrorBoundary>
        </main>
      </div>
      {tab && (
        <nav className="tabbar" aria-label={t('Ana bölümler')}>
          <ul>
            {TABS.map(({ id, label, to, Icon }) => (
              <li key={id}>
                <a href={href(to)} aria-current={tab === id ? 'page' : undefined}>
                  <Icon />
                  <span>{label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
