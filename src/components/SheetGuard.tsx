import { useContext, useEffect } from 'react';
import { t } from '../lib/i18n';
import { useLeaveGuard } from '../hooks/useLeaveGuard';
import { SheetAsk } from './Sheet';

/** Bir `Sheet` içine konur: yazılmış ama kaydedilmemiş bir şey varken pencere de ekran da sorulmadan kapanmaz */
export function SheetGuard({ dirty }: { dirty: boolean }) {
  const { sheet, ask } = useLeaveGuard(dirty, t('Yazdıklarınız kaydedilmez.'));
  const guard = useContext(SheetAsk);
  useEffect(() => {
    if (!guard || !dirty) return;
    guard.current = ask;
    return () => {
      guard.current = null;
    };
  }, [guard, dirty, ask]);
  return sheet;
}
