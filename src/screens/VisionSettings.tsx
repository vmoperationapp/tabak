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

/** Etiket okuma: gerçek fotoğraflarda başarısı düşük olduğu için varsayılan kapalı */
function LabelReadingSettings() {
  const enabled = useSetting('labelReadingEnabled', false) ?? false;
  return (
    <section style={{ marginTop: 28 }} aria-labelledby="label-reading-h">
      <h2 id="label-reading-h">{t('Besin etiketini okuma (deneysel)')}</h2>
      <p style={{ marginTop: 8 }}>{t('Özel yemek eklerken paketin besin tablosunu çekersiniz; okunabilen değerler forma yazılır, siz paketle karşılaştırıp kaydedersiniz. Fotoğraf cihazınızda okunur ve saklanmaz.')}</p>
      <p style={{ marginTop: 10 }}>{t('Çoğu fotoğrafta işe yaramıyor: 25 gerçek paket fotoğrafının yalnız 5’inde enerji, protein, karbonhidrat ve yağın dördü de doğru okundu. Emin olunamayan sonuç forma yazılmaz. Düz, net ve yakından çekilmiş tablolarda şansı daha yüksektir.')}</p>
      <label className="choice" style={{ marginTop: 14 }}>
        <input type="checkbox" name="label-reading" checked={enabled} onChange={(e) => void setSetting('labelReadingEnabled', e.target.checked)} />
        <span className="text">
          <strong>{t('Özel yemek formunda göster')}</strong>
          <span>{t('İlk kullanımda yaklaşık 5 MB okuma dosyası iner.')}</span>
        </span>
      </label>
    </section>
  );
}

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
      <p>{t('Öğün fotoğrafı eklediğinizde, cihazınızda çalışan bir görsel model katalogdaki yemeklerden en olası 3 tanesini önerir. Tabakta birden çok yiyecek varsa fotoğrafta tek tek dokunursunuz; uygulama kendiliğinden ayırmaz. Seçtikleriniz tipik porsiyonla eklenir; gram fotoğraftan tahmin edilmez, siz düzeltirsiniz.')}</p>
      <ul>
        <li>{t('Fotoğrafınız cihazdan çıkmaz; inceleme tarayıcıda yapılır.')}</li>
        <li>{t('İlk açılışta yaklaşık {0} MB model ve çalışma dosyası indirilir (model Hugging Face’ten, sürümü sabit). Sonra çevrimdışı da çalışır. Wi-Fi önerilir.', VISION_MODEL.approxDownloadMb + 14)}</li>
        <li>{t('Yalnız katalogdaki yemekleri tanıyabilir; kendi eklediğiniz yemekleri tanımaz.')}</li>
      </ul>

      <div className="panel">
        <h2 style={{ fontSize: '1.1rem' }}>{t('Ölçülen doğruluk')}</h2>
        <p style={{ marginTop: 6 }}>{t('Uygulamanın içinde, 61 yemeğin 164 fotoğrafıyla ölçüldü (144 aday yemek). Doğru yemek önerilen ilk 3 içinde 149 fotoğrafta (%91), ilk sırada 124 fotoğrafta (%76) çıktı. İlk 3 oranı Türk yemeklerinde %89, ABD yemeklerinde %95. Birden çok yiyecekli 24 tabakta dokunulan 80 yiyeceğin 64’ü (%80) ilk 3 öneride çıktı. Özellikle yayla çorbası, kısır, karnıyarık ve lahmacun karışabiliyor. İnceleme süresi telefona göre değişir; her fotoğrafta ekranda yazar.')}</p>
        <p className="muted small" style={{ marginTop: 6 }}>{t('Model: Google SigLIP base (Apache-2.0), 4 bit. Yemekleri ayıran katman, Wikimedia Commons’taki 623 fotoğrafla bu uygulama için eğitildi.')}</p>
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
