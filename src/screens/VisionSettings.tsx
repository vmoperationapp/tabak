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

/** Etiket okuma: gerçek fotoğrafların üçte birinde eksik veya yanlış okuduğu için varsayılan kapalı */
function LabelReadingSettings() {
  const enabled = useSetting('labelReadingEnabled', false) ?? false;
  return (
    <section style={{ marginTop: 28 }} aria-labelledby="label-reading-h">
      <h2 id="label-reading-h">{t('Besin etiketini okuma (deneysel)')}</h2>
      <p style={{ marginTop: 8 }}>{t('Özel yemek eklerken paketin besin tablosunu çekersiniz; okunabilen değerler forma yazılır, siz paketle karşılaştırıp kaydedersiniz. Fotoğraf cihazınızda okunur ve saklanmaz.')}</p>
      <p style={{ marginTop: 10 }}>{t('Her fotoğrafta işe yaramaz: daha önce görülmemiş 40 gerçek paket fotoğrafının 27’sinde enerji, protein, karbonhidrat ve yağın dördü de doğru okundu. Emin olunamayan sonuç forma yazılmaz. Düz, net ve yakından çekilmiş tablolarda şansı daha yüksektir.')}</p>
      <label className="choice" style={{ marginTop: 14 }}>
        <input type="checkbox" name="label-reading" checked={enabled} onChange={(e) => void setSetting('labelReadingEnabled', e.target.checked)} />
        <span className="text">
          <strong>{t('Özel yemek formunda göster')}</strong>
          <span>{t('İlk kullanımda yaklaşık 8 MB okuma dosyası iner; sonra çevrimdışı da çalışır.')}</span>
        </span>
      </label>
    </section>
  );
}

export function VisionSettings() {
  const enabled = useSetting('visionEnabled', false);
  const labelReading = useSetting('labelReadingEnabled', false) ?? false;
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
    await removeVisionModel(labelReading);
    setCached(false);
    toast.show(t('Fotoğraftan öneri kapatıldı ve model silindi.'));
  }

  return (
    <div className="prose">
      <p>{t('Öğün fotoğrafı eklediğinizde, cihazınızda çalışan bir görsel model tanıdığı 208 yemekten en olası 4 tanesini önerir. Tabakta birden çok yiyecek seçebilirse onları numarayla ayrıca gösterir; göremediklerine siz dokunursunuz. Seçtikleriniz tipik porsiyonla eklenir; gram fotoğraftan tahmin edilmez, siz düzeltirsiniz.')}</p>
      <ul>
        <li>{t('Fotoğrafınız cihazdan çıkmaz; inceleme tarayıcıda yapılır.')}</li>
        <li>{t('İlk açılışta yaklaşık {0} MB model ve çalışma dosyası indirilir (model Hugging Face’ten, sürümü sabit). Sonra çevrimdışı da çalışır. Wi-Fi önerilir.', VISION_MODEL.approxDownloadMb + 10)}</li>
        <li>{t('Katalogdaki her yemeği tanımaz; kendi eklediğiniz yemekleri de tanımaz. Tanımadığını arayarak eklersiniz.')}</li>
      </ul>

      <div className="panel">
        <h2 style={{ fontSize: '1.1rem' }}>{t('Ölçülen doğruluk')}</h2>
        <p style={{ marginTop: 6 }}>{t('Eğitimde kullanılmamış fotoğraflarla ölçüldü. Doğru yemek önerilenlerin içindeydi: Türk mutfağında 105 fotoğrafın 94’ü (%90), bağımsız ikinci bir Türk yemeği setinde 260 fotoğrafın 232’si (%89), ABD mutfağında 59 fotoğrafın 56’sı (%95), dünya mutfağında 163 fotoğrafın 155’i (%95). Çok yiyecekli 28 yeni fotoğraftaki 88 yiyeceğin 37’si (%42) kendiliğinden ayrı ayrı bulundu, 9 yanlış ad eklendi; yiyeceğe dokununca başka bir sette 80 yiyeceğin 65’i (%81) öneriler arasında çıktı. Özellikle kısır, karnıyarık, yayla çorbası ve mercimek köftesi karışabiliyor. İnceleme süresi telefona göre değişir; her fotoğrafta ekranda yazar.')}</p>
        <p className="muted small" style={{ marginTop: 6 }}>{t('Model: Google SigLIP base (Apache-2.0), 4 bit. Yemekleri ayıran katman, Wikimedia Commons’taki 930 fotoğrafla bu uygulama için eğitildi.')}</p>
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
      <LabelReadingSettings />
    </div>
  );
}
