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
      toast.show('Fotoğraftan öneri açıldı.');
    } catch {
      setError(online ? 'Model yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.' : 'Model indirmek için internet bağlantısı gerekir.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function disable() {
    await setSetting('visionEnabled', false);
    await removeVisionModel();
    setCached(false);
    toast.show('Fotoğraftan öneri kapatıldı ve model silindi.');
  }

  return (
    <div className="prose">
      <p>
        Öğün fotoğrafı eklediğinizde, cihazınızda çalışan bir görsel model katalogdaki yemeklerden en olası 3 tanesini önerir. Öneriyi siz
        onaylarsınız; porsiyon ve ekleri siz girersiniz.
      </p>
      <ul>
        <li>Fotoğrafınız cihazdan çıkmaz; inceleme tarayıcıda yapılır.</li>
        <li>
          İlk açılışta yaklaşık {VISION_MODEL.approxDownloadMb + 14} MB model ve çalışma dosyası indirilir (model Hugging Face’ten, sürümü
          sabit). Sonra çevrimdışı da çalışır. Wi-Fi önerilir.
        </li>
        <li>Yalnız katalogdaki yemekleri tanıyabilir; kendi eklediğiniz yemekleri tanımaz.</li>
      </ul>

      <div className="panel">
        <h2 style={{ fontSize: '1.1rem' }}>Ölçülen doğruluk</h2>
        <p style={{ marginTop: 6 }}>
          23 yaygın Türk yemeğinin 50 fotoğrafında (71 aday yemek arasından) doğru yemek, önerilen ilk 3 içinde 43 fotoğrafta (%86), ilk
          sırada 29 fotoğrafta (%58) çıktı. Telefon hızına yakın koşulda fotoğraf başına inceleme 2–3 saniye sürdü. Örnek küçüktür;
          özellikle iskender, lahmacun–pide ve karnıyarık–imam bayıldı karışabiliyor.
        </p>
        <p className="muted small" style={{ marginTop: 6 }}>
          Model: Google SigLIP base (Apache-2.0), 4 bit; sıfır atış eşleştirme.
        </p>
      </div>

      {lowMemory && (
        <p className="note warn">
          <IconAlert />
          <span>Bu cihazın belleği düşük görünüyor; model yavaş çalışabilir veya sayfa yeniden yüklenebilir.</span>
        </p>
      )}

      {enabled ? (
        <>
          <p className="note info">
            <IconInfo />
            <span>
              Özellik açık.{cached === false ? ' Model bir sonraki fotoğrafta indirilecek.' : ''}
              {loadMs ? ` Model ${fmt1(loadMs / 1000)} sn’de hazırlandı.` : ''}
            </span>
          </p>
          <button type="button" className="btn btn-danger-quiet btn-block" onClick={disable}>
            Kapat ve modeli sil
          </button>
        </>
      ) : (
        <button type="button" className="btn btn-primary btn-block btn-big" onClick={enable} disabled={busy || (!online && !cached)}>
          {busy ? 'Model hazırlanıyor…' : cached ? 'Fotoğraftan öneriyi aç' : 'Modeli indir ve aç'}
        </button>
      )}
      {!online && !cached && !enabled && <p className="hint">Model indirmek için internete bağlanın.</p>}

      {progress && progress.total > 0 && (
        <div role="status" aria-live="polite">
          <div className="bar" aria-hidden="true">
            <span style={{ transform: `scaleX(${Math.min(1, progress.loaded / progress.total)})` }} />
          </div>
          <p className="muted small" style={{ marginTop: 6 }}>
            {mb(progress.loaded)} / {mb(progress.total)} MB indirildi
          </p>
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
