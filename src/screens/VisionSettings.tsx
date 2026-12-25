import { t } from '../lib/i18n';
import { useEffect, useState } from 'react';
import { setSetting } from '../lib/db';
import { isVisionModelCached, prepareVision, removeVisionModel, type Progress } from '../lib/vision';
import { VISION_MODEL } from '../lib/visionConfig';
import { fmt0, fmt1 } from '../lib/format';
import { useOnline, useSetting } from '../hooks/useData';
import { useToast } from '../components/Toast';
import { IconAlert, IconInfo } from '../components/Icons';

const mb = (b: number) => fmt0(b / (1024 * 1024));

export function VisionSettings() {
  const enabled = useSetting('visionEnabled', false);
  const online = useOnline();
  const toast = useToast();
  const [cached, setCached] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string>();
  const [loadMs, setLoadMs] = useState<number>();

  useEffect(() => {
    void isVisionModelCached().then(setCached);
  }, [enabled]);

  const lowMemory = typeof (navigator as Navigator & { deviceMemory?: number }).deviceMemory === 'number' && (navigator as Navigator & { deviceMemory?: number }).deviceMemory! < 4;

  async function enable() {
    setBusy(true);
    setError(undefined);
    try {
      const ms = await prepareVision(setProgress);
      setLoadMs(ms);
      await setSetting('visionEnabled', true);
      setCached(true);
      toast.show(t('Fotoğraftan öneri açıldı.'));
    } catch {
      setError(online ? t('Model yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.') : t('Model indirmek için internet bağlantısı gerekir.'));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function disable() {
    await setSetting('visionEnabled', false);
    await removeVisionModel();
    setCached(false);
    toast.show(t('Fotoğraftan öneri kapatıldı ve model silindi.'));
  }

  return (
    <div className="prose">
      <p>{t('Öğün fotoğrafı eklediğinizde, cihazınızda çalışan bir görsel model katalogdaki yemeklerden en olası 3 tanesini önerir. Tabağınızda olanları siz seçersiniz; tipik porsiyonla eklenir, gramı siz düzeltirsiniz. Tabaktaki yiyecekleri ayırmaz ve gramı fotoğraftan tahmin etmez.')}</p>
      <ul>
        <li>{t('Fotoğrafınız cihazdan çıkmaz; inceleme tarayıcıda yapılır.')}</li>
        <li>{t('İlk açılışta yaklaşık {0} MB model ve çalışma dosyası indirilir (model Hugging Face’ten, sürümü sabit). Sonra çevrimdışı da çalışır. Wi-Fi önerilir.', VISION_MODEL.approxDownloadMb + 14)}</li>
        <li>{t('Yalnız katalogdaki yemekleri tanıyabilir; kendi eklediğiniz yemekleri tanımaz.')}</li>
      </ul>

      <div className="panel">
        <h2 style={{ fontSize: '1.1rem' }}>{t('Ölçülen doğruluk')}</h2>
        <p style={{ marginTop: 6 }}>{t('Uygulamanın içinde, 61 yemeğin 164 fotoğrafıyla ölçüldü (144 aday yemek). Doğru yemek önerilen ilk 3 içinde 128 fotoğrafta (%78), ilk sırada 100 fotoğrafta (%61) çıktı. İlk 3 oranı Türk yemeklerinde %77, ABD yemeklerinde %80. Özellikle iskender, lahmacun–pide ve karnıyarık–imam bayıldı karışabiliyor. İnceleme süresi telefona göre değişir; her fotoğrafta ekranda yazar.')}</p>
        <p className="muted small" style={{ marginTop: 6 }}>{t('Model: Google SigLIP base (Apache-2.0), 4 bit; sıfır atış eşleştirme.')}</p>
      </div>

      {lowMemory && (
        <p className="note warn">
          <IconAlert />
          <span>{t('Bu cihazın belleği düşük görünüyor; model yavaş çalışabilir veya sayfa yeniden yüklenebilir.')}</span>
        </p>
      )}

      {enabled ? (
        <>
          <p className="note info">
            <IconInfo />
            <span>{t('Özellik açık.{0}{1}', cached === false ? t(' Model bir sonraki fotoğrafta indirilecek.') : '', loadMs ? t(' Model {0} sn’de hazırlandı.', fmt1(loadMs / 1000)) : '')}</span>
          </p>
          <button type="button" className="btn btn-danger-quiet btn-block" onClick={disable}>{t('Kapat ve modeli sil')}</button>
        </>
      ) : (
        <button type="button" className="btn btn-primary btn-block btn-big" onClick={enable} disabled={busy || (!online && !cached)}>
          {busy ? t('Model hazırlanıyor…') : cached ? t('Fotoğraftan öneriyi aç') : t('Modeli indir ve aç')}
        </button>
      )}
      {!online && !cached && !enabled && <p className="hint">{t('Model indirmek için internete bağlanın.')}</p>}

      {progress && progress.total > 0 && (
        <div role="status" aria-live="polite">
          <div className="bar" aria-hidden="true">
            <span style={{ transform: `scaleX(${Math.min(1, progress.loaded / progress.total)})` }} />
          </div>
          <p className="muted small" style={{ marginTop: 6 }}>{t('{0} / {1} MB indirildi', mb(progress.loaded), mb(progress.total))}</p>
        </div>
      )}
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
