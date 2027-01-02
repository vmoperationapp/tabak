import { EN } from '../locales/en.ts';

/**
 * Küçük çeviri katmanı. Kaynak metin Türkçedir ve anahtar olarak kullanılır:
 *   t('Öğün kaydedildi.')            t('{0} eklendi.', ad)
 * Dil açılışta bir kez okunur, değişince sayfa yenilenir; bu sayede modül düzeyindeki
 * sabitler de t() kullanabilir. Eksik çeviri Türkçe görünür, tests/unit/i18n.test.ts yakalar.
 */
export type Lang = 'tr' | 'en';

export const LANG_KEY = 'tabak-dil';

function savedLang(): Lang | null {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'tr' || saved === 'en' ? saved : null;
  } catch {
    return null;
  }
}

function readLang(): Lang {
  if (typeof window === 'undefined') return 'tr'; // Node betikleri ve birim testleri
  return savedLang() ?? (/^tr\b/i.test(navigator.language || 'tr') ? 'tr' : 'en');
}

export const lang: Lang = readLang();
export const LOCALE = lang === 'en' ? 'en-US' : 'tr-TR';

/** İngilizcede sayıya göre ek: "{0} {0|meal|meals}" → "1 meal", "3 meals" */
export function format(template: string, args: (string | number)[]): string {
  return template
    .replace(/\{(\d+)\|([^|}]*)\|([^|}]*)\}/g, (_, i, one, many) => (String(args[Number(i)]) === '1' ? one : many))
    .replace(/\{(\d+)\}/g, (_, i) => String(args[Number(i)] ?? ''));
}

export function t(tr: string, ...args: (string | number)[]): string {
  return format(lang === 'en' ? (EN[tr] ?? tr) : tr, args);
}

export function setLang(next: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    return;
  }
  if (next !== lang) window.location.reload();
}

/**
 * İlk açılışta dili sabitler. İngilizce seçeneği gelmeden önce de kaydı olan kullanıcıların
 * uygulaması, cihaz dilleri İngilizce olsa bile Türkçe kalır; yeni kurulum cihaz dilini izler.
 */
export async function settleLang(hasRecords: () => Promise<boolean>): Promise<void> {
  if (savedLang()) return;
  setLang(lang === 'en' && (await hasRecords().catch(() => false)) ? 'tr' : lang);
}
