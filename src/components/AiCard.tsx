import { useEffect, useRef, useState } from 'react';
import { useSetting } from '../hooks/useData';
import { useSave } from '../hooks/useSave';
import { setSetting } from '../lib/db';
import { fmt0 } from '../lib/format';
import { t } from '../lib/i18n';
import { missingVisionMb } from '../lib/visionDownload';
import { VISION_MB } from '../lib/visionConfig';
import { startVisionSetup, stopVisionSetup, useVisionSetup } from '../lib/visionSetup';
import { IconCamera } from './Icons';
import { useToast } from './Toast';

const mb = (bytes: number) => fmt0(bytes / 1e6);

/** İlerleme çubuğu ve durdurma düğmesi; etiket okuma da kullanır */
export function DownloadBar({ loaded, total, text, stopLabel, onStop }: { loaded: number; total: number; text: string; stopLabel: string; onStop: () => void }) {
  const share = total ? Math.min(1, loaded / total) : 0;
  return (
    <div className="ai-load">
      <div className="bar" role="progressbar" aria-label={t('İlerleme')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-valuetext={text}>
        <span style={{ transform: `scaleX(${share})` }} />
      </div>
      <p className="num">{text}</p>
      <button type="button" className="btn btn-quiet" onClick={onStop}>{stopLabel}</button>
    </div>
  );
}

/** Henüz inmemiş yaklaşık MB; indirme başlayıp bitince, durunca ya da dosyalar silinince yenilenir */
export function useVisionLeft(): number {
  const setup = useVisionSetup();
  // Silme bitince durum yine "idle"dır ama yeni bir nesnedir; yalnız türüne bakılırsa düğme silmeden önceki sayıda kalır
  const turn = setup.kind === 'busy' ? 'busy' : setup;
  const [left, setLeft] = useState(__NATIVE__ ? 0 : VISION_MB);
  useEffect(() => {
    let alive = true;
    void missingVisionMb().then((n) => alive && setLeft(n), () => undefined);
    return () => {
      alive = false;
    };
  }, [turn]);
  return left;
}

/** Yapay zekâyı indirme düğmesi ve ilerlemesi. Giriş kartı, Ayarlar ve fotoğraf ekranı aynı indirmeyi gösterir. */
export function AiDownload({ className = 'btn-secondary' }: { className?: string }) {
  const setup = useVisionSetup();
  const toast = useToast();
  const left = useVisionLeft();

  if (setup.kind === 'busy' || setup.kind === 'ready') {
    const { loaded, total } = setup.kind === 'busy' ? setup : { loaded: 1, total: 1 };
    const text = setup.kind === 'busy' && loaded < total ? t('{0} / {1} MB', mb(loaded), mb(total)) : t('Hazırlanıyor…');
    return <DownloadBar loaded={loaded} total={total} text={text} stopLabel={t('Durdur')} onStop={stopVisionSetup} />;
  }
  return (
    <>
      <button type="button" className={`btn ${className}`} onClick={() => void startVisionSetup((m) => toast.show(m))}>
        {/* Dar düğmede satır parantezden önce kırılsın, sayı biriminden ayrılmasın */}
        {left ? t('İndir (yaklaşık {0} MB)', left).replace(/ (?=[^(]*\))/g, '\u00a0') : t('Aç')}
      </button>
      {setup.kind === 'error' && <p className="error-text" role="alert">{setup.message}</p>}
    </>
  );
}

/** Kart gösterilsin mi; ayarlar okunana kadar boş (undefined). Kart sonradan belirip düğmeleri kaydırmasın diye ekran bunu bekler. */
export function useAiOffer(): { off: boolean; closed: boolean } | undefined {
  const enabled = useSetting('visionEnabled', false);
  const closed = useSetting('aiCardClosed', false);
  return enabled === undefined || closed === undefined ? undefined : { off: !enabled, closed };
}

/** Yapay zekâ kapalıyken onu tek dokunuşla indirten kart. Kullanıcı dokunmadan hiçbir dosya inmez. */
export function AiCard({ place, offer, onReady }: { place: 'welcome' | 'today' | 'photo'; offer: ReturnType<typeof useAiOffer>; onReady?: () => void }) {
  const { kind } = useVisionSetup();
  const save = useSave();

  // İndirme başka ekranda başlamış olabilir: bu kart ekrandayken bitmesi yeter
  const last = useRef(kind);
  const ready = useRef(onReady);
  useEffect(() => {
    ready.current = onReady;
    if (kind === 'ready' && last.current !== 'ready') ready.current?.();
    last.current = kind;
  });

  if (!offer?.off || (place === 'today' && offer.closed)) return null;
  return (
    <section className={`ai-card ai-${place}`} aria-label={t('Yapay zekâ')}>
      <p className="ai-text">
        {place !== 'welcome' && <IconCamera />}
        <span>{place === 'photo' ? t('Yapay zekâ fotoğraftaki yemekleri bulsun.') : t('Tabağın fotoğrafını çekin, yapay zekâ yemekleri bulsun.')}</span>
      </p>
      <div className="ai-act">
        <AiDownload />
        {place === 'today' && kind !== 'busy' && kind !== 'ready' && (
          <button type="button" className="btn btn-quiet" onClick={() => void save(() => setSetting('aiCardClosed', true))}>{t('Şimdi değil')}</button>
        )}
      </div>
    </section>
  );
}
