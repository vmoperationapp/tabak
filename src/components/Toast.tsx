import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

interface ToastItem {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Gösterildiği ekranın adresi */
  at: string;
}

interface ToastApi {
  show: (message: string, opts?: { actionLabel?: string; onAction?: () => void; duration?: number }) => void;
}

const Ctx = createContext<ToastApi>({ show: () => {} });

export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const region = useRef<HTMLDivElement>(null);

  // Açık bir alt sayfa (dialog) en üst katmandadır; bildirim onun arkasında kalmasın diye her yenisinde üste alınır. Eski tarayıcıda altta görünür.
  useLayoutEffect(() => {
    const el = region.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
  }, [items]);

  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);

  // "Geri al" yalnız işlemin yapıldığı ekranda anlamlıdır. Ötekiler ("Öğün kaydedildi.") gelinen ekranda okunur.
  useEffect(() => {
    const left = () => setItems((l) => l.filter((t) => !t.onAction || t.at === window.location.hash));
    window.addEventListener('hashchange', left);
    return () => window.removeEventListener('hashchange', left);
  }, []);

  const show = useCallback<ToastApi['show']>(
    (message, opts = {}) => {
      const id = ++seq.current;
      setItems(() => [{ id, message, actionLabel: opts.actionLabel, onAction: opts.onAction, at: window.location.hash }]);
      setTimeout(() => dismiss(id), opts.duration ?? (opts.onAction ? 10_000 : 3200));
    },
    [dismiss],
  );

  const api = useMemo(() => ({ show }), [show]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div ref={region} popover="manual" className="toast-region" role="status" aria-live="polite" aria-atomic="false">
        {items.map((t) => (
          <div key={t.id} className={t.onAction ? 'toast' : 'toast toast-info'}>
            <span className="msg">{t.message}</span>
            {t.actionLabel && t.onAction && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  t.onAction?.();
                  dismiss(t.id);
                  // Düğme kaybolunca odak sayfanın başına düşmesin
                  document.getElementById('main')?.focus({ preventScroll: true });
                }}
              >
                {t.actionLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
