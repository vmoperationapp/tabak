/**
 * Tema tercihi: cihaz ayarı, açık veya koyu. Sayfa çizilmeden önce okunması gerektiği için
 * IndexedDB yerine localStorage'da tutulur (index.html'deki kısa betik aynı anahtarı okur).
 * Anahtar uygulamaya özeldir; aynı github.io kökündeki başka uygulamalarla karışmaz.
 */
export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_KEY = 'tabak-tema';
const COLORS = { light: '#fbf8ee', dark: '#0c201f' } as const;
/** Bugün ekranının koyu üst bölümü (styles.css --sofra) */
const TOP = { light: '#0e4340', dark: '#123f3b' } as const;
let top = false;
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function getThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(): void {
  const choice = getThemeChoice();
  const theme = choice === 'system' ? (media().matches ? 'dark' : 'light') : choice;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', (top ? TOP : COLORS)[theme]);
}

/** Telefonun durum çubuğu rengi: Bugün ekranında koyu üst bölümle aynı olur. */
export function setTopColor(on: boolean): void {
  top = on;
  applyTheme();
}

export function setThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === 'system') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* depolama kapalı: seçim bu oturumda da uygulanamaz, cihaz ayarı kullanılır */
  }
  applyTheme();
}

/** Uygulama açılışında çağrılır; cihaz teması değişince "cihaz ayarı" seçimi izler. */
export function initTheme(): void {
  applyTheme();
  media().addEventListener('change', applyTheme);
}
