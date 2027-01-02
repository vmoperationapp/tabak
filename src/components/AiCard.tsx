import { useEffect, useRef, useState } from 'react';
import { useSetting } from '../hooks/useData';
import { useSave } from '../hooks/useSave';
import { CLOUD_SETTING } from '../lib/cloudPhoto';
import { setSetting } from '../lib/db';
import { keepFocus } from '../lib/focus';
import { fmt0 } from '../lib/format';
import { t } from '../lib/i18n';
import { missingVisionMb } from '../lib/visionDownload';
import { VISION_MB } from '../lib/visionConfig';
import { removeVision, startVisionSetup, stopVisionSetup, useVisionSetup } from '../lib/visionSetup';
import { IconCamera } from './Icons';
import { ConfirmSheet } from './Sheet';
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

/**
 * Henüz inmemiş yaklaşık MB; indirme başlayıp bitince, durunca ya da dosyalar silinince yenilenir. Dosyalar sayılana kadar boş
 * (undefined): Safari'de sayım saniyeler sürer, o sırada inmiş model için "İndir" yazmasın.
 */
export function useVisionLeft(): number | undefined {
  const setup = useVisionSetup();
  // Silme bitince durum yine "idle"dır ama yeni bir nesnedir; yalnız türüne bakılırsa düğme silmeden önceki sayıda kalır
  const turn = setup.kind === 'busy' ? 'busy' : setup;
  const [left, setLeft] = useState(__NATIVE__ ? 0 : undefined);
  useEffect(() => {
    if (turn === 'busy') return;
    if (turn.kind === 'ready') return setLeft(0);
    if (turn.kind === 'idle' && turn.removed && !__NATIVE__) setLeft(VISION_MB);
    let alive = true;
    void missingVisionMb().then((n) => alive && setLeft(n), () => alive && setLeft((n) => n ?? VISION_MB));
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
  const save = useSave();
  const left = useVisionLeft();
  const labelReading = useSetting('labelReadingEnabled', false);

  const [asking, setAsking] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);

  function start() {
    // İnternette inceleme yan yana sunulurken indirmeyi seçene Bugün'de bir kez daha sorulmaz
    void setSetting('cloudCardClosed', true).catch(() => {});
    void startVisionSetup((m) => toast.show(m));
  }

  async function remove() {
    setAsking(false);
    keepFocus(opener.current);
    if (await save(() => removeVision(!!labelReading))) toast.show(t('Yapay zekâ dosyaları silindi.'));
  }

  if (setup.kind === 'busy' || setup.kind === 'ready') {
    const { loaded, total } = setup.kind === 'busy' ? setup : { loaded: 1, total: 1 };
    const text = setup.kind === 'busy' && loaded < total ? t('{0} / {1} MB', mb(loaded), mb(total)) : t('Hazırlanıyor…');
    return <DownloadBar loaded={loaded} total={total} text={text} stopLabel={t('Durdur')} onStop={stopVisionSetup} />;
  }
  return (
    <>
      {/* Dosyalar sayılana kadar görünmez ama yerini tutar */}
      <button type="button" className={`btn ${className}`} style={left === undefined ? { visibility: 'hidden' } : undefined} onClick={start}>
        {/* Dar düğmede satır parantezden önce kırılsın, sayı biriminden ayrılmasın */}
        {left === 0 ? t('Aç') : t('İndir (yaklaşık {0} MB)', left ?? VISION_MB).replace(/ (?=[^(]*\))/g, '\u00a0')}
      </button>
      {/* Kapalıyken cihazda kalan model yer tutar; silmek için önce açmak gerekmesin */}
      {left === 0 && !__NATIVE__ && (
        <button ref={opener} type="button" className="btn btn-quiet" onClick={() => setAsking(true)}>{t('Dosyaları sil')}</button>
      )}
      <ConfirmSheet open={asking} title={t('Yapay zekâ dosyaları silinsin mi?')} confirmLabel={t('Dosyaları sil')} danger onClose={() => setAsking(false)} onConfirm={() => void remove()}>
        <p>{t('Yeniden açmak için yaklaşık {0} MB iner.', VISION_MB)}</p>
      </ConfirmSheet>
      {setup.kind === 'error' && <p className="error-text" role="alert">{setup.message}</p>}
    </>
  );
}

/** İzin penceresi: fotoğrafın nereye gittiği izin verilmeden önce yazar */
function CloudSheet(props: { open: boolean; cancelLabel?: string; onClose: () => void; onConfirm: () => void }) {
  return (
    <ConfirmSheet {...props} title={t('Fotoğraf internette incelensin mi?')} confirmLabel={t('İzin ver')}>
      <p>{t('Yemekleri daha iyi tanır. Fotoğraf Cloudflare’e gönderilir, saklanmaz; adınız ve kayıtlarınız gitmez.')}</p>
    </ConfirmSheet>
  );
}

/**
 * Telefondaki model açıkken eklenen ilk fotoğrafta bir kez sorulur: çok daha isabetli olanı kişi bilmeden ötekinin sonucuna bakmasın.
 * Yanıt ne olursa olsun yeniden sorulmaz; izin verilmezse telefondaki model bakar.
 */
export function CloudAsk({ open }: { open: boolean }) {
  const save = useSave();
  return <CloudSheet open={open} cancelLabel={t('Şimdi değil')} onClose={() => void save(() => setSetting('cloudCardClosed', true))} onConfirm={() => void save(() => setSetting(CLOUD_SETTING, true))} />;
}

/** Fotoğrafı internette incelemeyi açan düğme. Fotoğrafın nereye gittiği açılmadan önce yazar; izin bu cihaz içindir. */
export function CloudOpen({ className = 'btn-primary', label = t('Hemen aç'), onOpen }: { className?: string; label?: string; /** İnceleme hemen başlıyorsa; o zaman ayrıca bildirilmez */ onOpen?: () => void }) {
  const toast = useToast();
  const save = useSave();
  const [asking, setAsking] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  async function open() {
    setAsking(false);
    keepFocus(opener.current);
    if (!(await save(() => setSetting(CLOUD_SETTING, true)))) return;
    if (onOpen) onOpen();
    else toast.show(t('Yapay zekâ açıldı.'));
  }
  return (
    <>
      <button ref={opener} type="button" className={`btn ${className}`} onClick={() => setAsking(true)}>{label}</button>
      <CloudSheet open={asking} onClose={() => setAsking(false)} onConfirm={() => void open()} />
    </>
  );
}

/**
 * Kart gösterilsin mi; ayarlar okunana kadar boş (undefined). Kart sonradan belirip düğmeleri kaydırmasın diye ekran bunu bekler.
 * `off`: fotoğrafa bakan hiçbir şey açık değil. `better`: telefondaki model açık, daha isabetli olanı hiç sorulmadı.
 */
export function useAiOffer(): { off: boolean; closed: boolean; better: boolean } | undefined {
  const enabled = useSetting('visionEnabled', false);
  const cloud = useSetting(CLOUD_SETTING, false);
  const closed = useSetting('aiCardClosed', false);
  const asked = useSetting('cloudCardClosed', false);
  return enabled === undefined || cloud === undefined || closed === undefined || asked === undefined ? undefined : { off: !enabled && !cloud, closed, better: enabled && !cloud && !asked };
}

/** Yapay zekâ kapalıyken onu tek dokunuşla indirten kart. Kullanıcı dokunmadan hiçbir dosya inmez. */
export function AiCard({ place, offer, onReady, onOnline }: { place: 'welcome' | 'today' | 'photo'; offer: ReturnType<typeof useAiOffer>; onReady?: () => void; /** İnternette inceleme bu karttan açıldı */ onOnline?: () => void }) {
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

  if (place === 'today' && offer?.better) {
    return (
      <section className="ai-card ai-today" aria-label={t('Yapay zekâ')}>
        <p className="ai-text">
          <IconCamera />
          <span>{t('Yapay zekâ internette yemekleri daha iyi tanıyor.')}</span>
        </p>
        <div className="ai-act">
          <CloudOpen className="btn-secondary" />
          <button type="button" className="btn btn-quiet" onClick={(e) => { keepFocus(e.currentTarget); void save(() => setSetting('cloudCardClosed', true)); }}>{t('Şimdi değil')}</button>
        </div>
      </section>
    );
  }
  if (!offer?.off || (place === 'today' && offer.closed)) return null;
  return (
    <section className={`ai-card ai-${place}`} aria-label={t('Yapay zekâ')}>
      <p className="ai-text">
        {place !== 'welcome' && <IconCamera />}
        <span>{place === 'photo' ? t('Yapay zekâ fotoğraftaki yemekleri bulsun.') : t('Tabağın fotoğrafını çekin, yapay zekâ yemekleri bulsun.')}</span>
      </p>
      <div className="ai-act">
        {kind !== 'busy' && kind !== 'ready' && <CloudOpen className={place === 'welcome' ? 'btn-secondary' : 'btn-primary'} onOpen={onOnline} />}
        <AiDownload />
        {place === 'today' && kind !== 'busy' && kind !== 'ready' && (
          <button type="button" className="btn btn-quiet" onClick={(e) => { keepFocus(e.currentTarget); void save(() => setSetting('aiCardClosed', true)); }}>{t('Şimdi değil')}</button>
        )}
      </div>
    </section>
  );
}
