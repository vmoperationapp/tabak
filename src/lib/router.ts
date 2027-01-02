import { useEffect, useState } from 'react';

/**
 * Küçük hash yönlendirici. GitHub Pages gibi statik barındırmada sunucu yönlendirmesi
 * gerekmez; her ekranın kendi bağlantısı olur (#/kilo, #/ogun/<id> ...).
 */
export interface Route {
  path: string;
  segments: string[];
  query: URLSearchParams;
}

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/';
  const [p, q = ''] = raw.split('?');
  const path = p.startsWith('/') ? p : `/${p}`;
  return { path, segments: path.split('/').filter(Boolean).map(decode), query: new URLSearchParams(q) };
}

/** Bozuk bağlantı (ör. yarım kalmış %E0) bütün uygulamayı düşürmesin; ekran bulunamadı sayfası açılır */
function decode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Ekranda kaydedilmemiş iş varken geri tuşu, kenardan kaydırma ya da bir bağlantı ekranı kapatmasın (hooks/useLeaveGuard.tsx) */
type Guard = (leave: () => void) => void;
const guards: Guard[] = [];
/** En son açılan ekran ya da pencere sorar; o kapanınca altındakinin koruması sürer */
const current = () => guards.at(-1);
/** Uygulamanın kendi yönlendirmesi (ör. kaydettikten sonra) sorulmaz */
let pass = false;

export function setLeaveGuard(g: Guard): () => void {
  guards.push(g);
  return () => {
    guards.splice(guards.indexOf(g), 1);
  };
}

/** Ekranı kapatacak bir iş (ör. alt şeritteki kamera düğmesi): kaydedilmemiş değişiklik varsa önce sorulur */
export function askLeave(go: () => void) {
  const guard = current();
  if (guard) guard(go);
  else go();
}

/** Bağlantıda adres değişmeden sorulur; vazgeçilince geçmişte fazladan kayıt kalmaz ve geri tuşu yine önceki ekrana gider */
function askOnLink(e: MouseEvent) {
  const guard = current();
  const to = (e.target as Element | null)?.closest?.('a[href^="#"]')?.getAttribute('href');
  if (!guard || !to || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || to === window.location.hash) return;
  e.preventDefault();
  guard(() => navigate(to));
}

export function useRoute(): Route {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    let shown = window.location.hash;
    const on = () => {
      const next = window.location.hash;
      const guard = current();
      if (guard && !pass && next !== shown) {
        // Adres değişti ama ekran duruyor: eski adres geri yazılır. Gidilecek yer artık bir önceki kayıttır, onaylanırsa oraya dönülür.
        window.history.pushState(null, '', shown || '#/');
        guard(() => {
          pass = true;
          window.history.back();
        });
        return;
      }
      pass = false;
      shown = next;
      setHash(next);
    };
    window.addEventListener('hashchange', on);
    document.addEventListener('click', askOnLink);
    // İlk çizimle bu an arasında adres değiştiyse olay kaçmıştır; ekran eskisinde kalmasın
    setHash(shown);
    return () => {
      window.removeEventListener('hashchange', on);
      document.removeEventListener('click', askOnLink);
    };
  }, []);
  return parseHash(hash);
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  const hash = to.startsWith('#') ? to : `#${to}`;
  const before = window.location.hash;
  pass = true;
  if (opts.replace) {
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hash;
    // Adres aynıysa olay gelmez; izin sonraki geri tuşuna kalmasın
    if (window.location.hash === before) pass = false;
  }
}

export const href = (to: string) => (to.startsWith('#') ? to : `#${to}`);
