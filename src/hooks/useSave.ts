import { useCallback } from 'react';
import { useToast } from '../components/Toast';
import { logError } from '../lib/errorLog';
import { t } from '../lib/i18n';

/** Dexie asıl nedeni `inner` içinde saklar */
export const storageFull = (e: unknown): boolean => {
  const x = e as { name?: string; inner?: { name?: string } } | null;
  return x?.name === 'QuotaExceededError' || x?.inner?.name === 'QuotaExceededError';
};

/**
 * Kaydı yazar; yazılamazsa kullanıcıya söyler ve hata kaydına ekler. Başarılıysa true döner:
 * `if (await save(() => addWater(...))) toast.show(...)`. Hata fırlatmaz, düğme takılı kalmaz.
 */
export function useSave(): (write: () => Promise<unknown>) => Promise<boolean> {
  const toast = useToast();
  return useCallback(
    async (write) => {
      try {
        await write();
        return true;
      } catch (e) {
        void logError(e);
        toast.show(storageFull(e) ? t('Kaydedilemedi: telefonda yer kalmadı.') : t('Kaydedilemedi. Yeniden deneyin.'), { duration: 6000 });
        return false;
      }
    },
    [toast],
  );
}
