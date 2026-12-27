import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ConfirmSheet } from '../components/Sheet';
import { t } from '../lib/i18n';
import { setLeaveGuard } from '../lib/router';

/**
 * Kaydedilmemiş değişiklik varken ekrandan çıkışı sorar: telefonun geri tuşu, kenardan kaydırma, bağlantı ve sayfayı kapatma.
 * `sheet` ekrana konur. Ekrandaki düğme için `ask(gidiş)` çağrılır; değişiklik yoksa hemen gider.
 */
export function useLeaveGuard(dirty: boolean, text: string): { sheet: ReactNode; ask: (leave: () => void) => void } {
  const [leave, setLeave] = useState<{ go: () => void } | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const close = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', close);
    const off = setLeaveGuard((go) => setLeave({ go }));
    return () => {
      off();
      window.removeEventListener('beforeunload', close);
    };
  }, [dirty]);

  const ask = useCallback((go: () => void) => (dirty ? setLeave({ go }) : go()), [dirty]);

  const sheet = (
    <ConfirmSheet
      open={!!leave}
      title={t('Kaydetmeden çıkılsın mı?')}
      confirmLabel={t('Kaydetmeden çık')}
      danger
      onClose={() => setLeave(null)}
      onConfirm={() => {
        setLeave(null);
        leave?.go();
      }}
    >
      <p>{text}</p>
    </ConfirmSheet>
  );
  return { sheet, ask };
}
