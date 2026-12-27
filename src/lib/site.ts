/**
 * Uygulamanın iki adresi. 1.8.0'da ad Tabak'tan Yemilo'ya, adres GitHub Pages'ten ziftbase.com'a geçti. Tarayıcı kayıtları adrese
 * bağlı tuttuğu için eski adres, herkes kayıtlarını taşıyana kadar aynı kodla açık kalır ve taşımayı önerir (docs/yemilo-gecisi.md).
 */
export const SITE = 'https://ziftbase.com/yemilo/';
export const OLD_SITE = 'https://vmoperationapp.github.io/tabak/';

export const onOldSite = !__NATIVE__ && typeof location !== 'undefined' && location.href.startsWith(OLD_SITE);

/** iPhone ve iPad (yeni iPad kendini Mac diye tanıtır) */
export const IOS = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

const MOVED_KEY = 'tabak-tasindi';

/** Eski adreste: kayıtların yeni adreste doğrulandığı an; taşınmadıysa null */
export function movedAt(): number | null {
  try {
    return Number(localStorage.getItem(MOVED_KEY)) || null;
  } catch {
    return null;
  }
}

export function setMoved(at: number): void {
  try {
    localStorage.setItem(MOVED_KEY, String(at));
  } catch {
    /* depolama kapalı: şerit taşımayı önermeyi sürdürür */
  }
}
