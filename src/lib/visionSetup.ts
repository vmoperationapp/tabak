import { useSyncExternalStore } from 'react';
import { setSetting } from './db';
import { logError } from './errorLog';
import { t } from './i18n';
import { prepareVision, removeVisionModel, stopVision, type Progress } from './vision';
import { missingVisionMb } from './visionDownload';

/**
 * Yapay zekâyı indirip açma. Durum burada, modül düzeyinde durur: ekran değişince indirme sürer; giriş kartı, Ayarlar ve
 * fotoğraf ekranı aynı ilerlemeyi gösterir. Yalnız kullanıcı düğmeye dokununca başlar.
 */
/** `removed`: dosyalar az önce silindi */
export type VisionSetup = { kind: 'idle'; removed?: true } | ({ kind: 'busy' } & Progress) | { kind: 'ready' } | { kind: 'error'; message: string };

let state: VisionSetup = { kind: 'idle' };
let run = 0;
const subscribers = new Set<() => void>();

const set = (next: VisionSetup) => {
  state = next;
  subscribers.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subscribers.add(f);
  return () => void subscribers.delete(f);
};

export const visionSetup = (): VisionSetup => state;
export const useVisionSetup = (): VisionSetup => useSyncExternalStore(subscribe, visionSetup);

/** `notify`: bitince gösterilecek bildirim; indirmeyi başlatan ekran kapanmış olsa da çıkar */
export async function startVisionSetup(notify: (message: string) => void): Promise<void> {
  if (state.kind === 'busy') return;
  const mine = ++run;
  set({ kind: 'busy', loaded: 0, total: 0 });
  try {
    await prepareVision((p) => mine === run && set({ kind: 'busy', ...p }));
    if (mine !== run) return;
    await setSetting('visionEnabled', true);
    set({ kind: 'ready' });
    notify(t('Yapay zekâ hazır.'));
    // "Hazır" yalnız geçiştir; kayıtlar silinirse düğme yeniden çıkabilsin
    setTimeout(() => state.kind === 'ready' && set({ kind: 'idle' }), 1000);
  } catch (e) {
    if (mine !== run) return;
    void logError(e);
    if (e instanceof Error && e.message === 'worker' && navigator.onLine) {
      void navigator.serviceWorker?.getRegistration().then(reg => reg?.update()).catch(() => {});
      set({ kind: 'error', message: t('Tanıma başlatılamadı. Sayfayı yenileyin ve varsa Güncelle’ye dokunun.') });
      return;
    }
    const missing = await missingVisionMb().catch(() => 0);
    if (mine !== run) return;
    set({
      kind: 'error',
      message: !missing
        ? t('Yapay zekâ açılamadı. Yeniden deneyin.')
        : navigator.onLine
          ? t('İndirilemedi. Bağlantınızı kontrol edip yeniden deneyin.')
          : t('İnternet bağlantısı yok. Bağlanınca yeniden deneyin.'),
    });
  }
}

/** Biten parçalar kalır, sonraki indirme oradan sürer */
export function stopVisionSetup(): void {
  run++;
  stopVision();
  set({ kind: 'idle' });
}

/** Kapatır ve dosyaları siler. Etiket okuma açıksa ortak çalıştırıcı kalır. */
export async function removeVision(keepRuntime: boolean): Promise<void> {
  await setSetting('visionEnabled', false);
  await removeVisionModel(keepRuntime);
  run++;
  set({ kind: 'idle', removed: true });
}
