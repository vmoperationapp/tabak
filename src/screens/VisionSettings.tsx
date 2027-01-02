import { t } from '../lib/i18n';
import { CLOUD_SETTING } from '../lib/cloudPhoto';
import { setSetting } from '../lib/db';
import { removeVision } from '../lib/visionSetup';
import { useSetting } from '../hooks/useData';
import { useSave } from '../hooks/useSave';
import { AiDownload, useVisionLeft } from '../components/AiCard';
import { IconAlert } from '../components/Icons';
import { useToast } from '../components/Toast';

const lowMemory = ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) < 4;

export function VisionSettings() {
  const enabled = useSetting('visionEnabled', false);
  const cloud = useSetting(CLOUD_SETTING, false);
  const labelReading = useSetting('labelReadingEnabled', false) ?? false;
  const left = useVisionLeft();
  const toast = useToast();
  const save = useSave();

  async function turnOff() {
    if (await save(() => removeVision(labelReading))) toast.show(t('Yapay zekâ kapatıldı.'));
  }

  // Hangi düğmenin çıkacağı bilinmeden çizilmez, yoksa altındakiler kayar
  if (enabled === undefined || cloud === undefined) return null;
  return (
    <>
      <section className="ai-settings" aria-label={t('Yapay zekâ')}>
        <p>{t('Tabağın fotoğrafını çekin, yapay zekâ yemekleri bulsun.')}</p>
        <label className="choice">
          <input type="checkbox" name="cloud-photo" checked={cloud} onChange={(e) => void save(() => setSetting(CLOUD_SETTING, e.target.checked))} />
          <span className="text">
            <strong>{t('Fotoğrafı internette incele')}</strong>
            <span>{t('Daha isabetlidir. Öğün fotoğrafınız Cloudflare’e gönderilir, saklanmaz.')}</span>
          </span>
        </label>
        <h2>{t('İnternetsiz inceleme')}</h2>
        {lowMemory && !enabled && (
          <p className="note warn">
            <IconAlert />
            <span>{t('Bu telefonda yavaş çalışabilir.')}</span>
          </p>
        )}
        {/* Açıkken dosyalar eksikse (tarayıcı silmiş ya da yenilenmiş olabilir) indirme düğmesi yine çıkar */}
        {(enabled === false || (enabled && !!left)) && (
          <div className="ai-act">
            <AiDownload className="btn-secondary btn-big" />
          </div>
        )}
        {enabled && (
          <button type="button" className="btn btn-danger-quiet btn-block" onClick={() => void turnOff()}>
            {__NATIVE__ ? t('Yapay zekâyı kapat') : t('Kapat ve sil')}
          </button>
        )}
      </section>

      <label className="choice" style={{ marginTop: 28 }}>
        <input type="checkbox" name="label-reading" checked={labelReading} onChange={(e) => void save(() => setSetting('labelReadingEnabled', e.target.checked))} />
        <span className="text">
          <strong>{t('Besin etiketini oku')}</strong>
          <span>{t('Özel yemek eklerken paketin tablosunu çekin, değerler forma yazılsın.')}</span>
        </span>
      </label>
    </>
  );
}
