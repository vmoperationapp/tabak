import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

interface ToastItem {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastApi {
  show: (message: string, opts?: { actionLabel?: string; onAction?: () => void; duration?: number; /** Ekrandaki bildirimin (ör. "Geri al") yerini almaz, bitmesini bekler */ wait?: boolean }) => void;
}

const Ctx = createContext<ToastApi>({ show: () => {} });

export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const busy = useRef(false);
  busy.current = items.length > 0;

  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);

  const show = useCallback<ToastApi['show']>(
    function show(message, opts = {}) {
      if (opts.wait && busy.current) {
        setTimeout(() => show(message, opts), 1500);
        return;
      }
      const id = ++seq.current;
      setItems(() => [{ id, message, actionLabel: opts.actionLabel, onAction: opts.onAction }]);
      setTimeout(() => dismiss(id), opts.duration ?? (opts.onAction ? 10_000 : 3200));
    },
    [dismiss],
  );

  const api = useMemo(() => ({ show }), [show]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toast-region" role="status" aria-live="polite" aria-atomic="false">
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
