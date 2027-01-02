import { t } from '../lib/i18n';
import { createContext, useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { IconClose } from './Icons';

/** Pencerenin içindeki kaydedilmemiş iş: doluysa ×, Escape ve arka plan kapatmadan önce buna sorar (components/SheetGuard.tsx) */
export const SheetAsk = createContext<RefObject<((close: () => void) => void) | null> | null>(null);

/**
 * Yerel <dialog> tabanlı alt sayfa. showModal() odağı içeride tutar, Esc ile kapanır,
 * arka plan içeriğini erişilebilirlik ağacından çıkarır.
 */
export function Sheet({
  open,
  title,
  onClose,
  children,
  footer,
  labelledBy,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  labelledBy?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const titleId = labelledBy ?? `${id}-title`;
  const guard = useRef<((close: () => void) => void) | null>(null);
  const close = () => (guard.current ? guard.current(onClose) : onClose());

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onClose={(e) => {
        // React, içteki soru penceresinin olayını da buraya iletir. Önceki kapanış olayı, aynı pencere yeniden açıldıktan sonra gelebilir.
        if (e.target !== e.currentTarget || !open || e.currentTarget.open) return;
        // Tarayıcı sormadan kapatabilir (ikinci Escape)
        if (guard.current) e.currentTarget.showModal();
        close();
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        // Arka plana dokunulursa kapat
        if (e.target === ref.current) close();
      }}
    >
      {open && (
        <SheetAsk value={guard}>
          <div className="sheet-head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="icon-btn" onClick={close} aria-label={t('Kapat')}>
              <IconClose />
            </button>
          </div>
          <div className="sheet-body">{children}</div>
          {footer && <div className="sheet-foot">{footer}</div>}
        </SheetAsk>
      )}
    </dialog>
  );
}

export function ConfirmSheet({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = t('Vazgeç'),
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>{cancelLabel}</button>
          <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="prose">{children}</div>
    </Sheet>
  );
}
