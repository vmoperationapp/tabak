/**
 * Tema tercihi: cihaz ayarı, açık veya koyu. Sayfa çizilmeden önce okunması gerektiği için
 * IndexedDB yerine localStorage'da tutulur (index.html'deki kısa betik aynı anahtarı okur).
 * Anahtar uygulamaya özeldir; aynı github.io kökündeki başka uygulamalarla karışmaz.
 */
export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_KEY = 'tabak-tema';
const COLORS = { light: '#f7f3e8', dark: '#131c18' } as const;
/** Karşılama ekranının orman yeşili zemini (design/tokens.css --forest) */
const TOP = { light: '#204b40', dark: '#24544a' } as const;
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

/** Telefonun durum çubuğu rengi: karşılama ekranında zeminle aynı olur. */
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
