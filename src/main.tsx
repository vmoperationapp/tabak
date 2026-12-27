import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/young-serif';
import './design/index.css';
import App from './App';
import { ToastProvider } from './components/Toast';
import { watchErrors } from './lib/errorLog';
import { initTheme } from './lib/theme';
import { db } from './lib/db';
import { lang, settleLang, t } from './lib/i18n';

initTheme();
watchErrors();
document.documentElement.lang = lang;
document.title = t('Yemilo: Beslenme ve Kilo Takibi');
// Veritabanı yanıt vermezse açılış beklemez; dil o zaman yazılmaz, sonraki açılışta sorulur
await Promise.race([
  settleLang(async () => (await Promise.all(db.tables.map((x) => x.count()))).some((n) => n > 0)),
  new Promise((r) => setTimeout(r, 4000)),
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
);
