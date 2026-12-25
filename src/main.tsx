import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/bricolage-grotesque';
import './styles.css';
import App from './App';
import { ToastProvider } from './components/Toast';
import { watchErrors } from './lib/errorLog';
import { initTheme } from './lib/theme';
import { db } from './lib/db';
import { lang, settleLang, t } from './lib/i18n';

initTheme();
watchErrors();
document.documentElement.lang = lang;
document.title = t('Tabak: Beslenme ve Kilo Takibi');
await settleLang(async () => (await Promise.all(db.tables.map((x) => x.count()))).some((n) => n > 0));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
);
