import { t } from '../lib/i18n';
import { useState } from 'react';
import { db } from '../lib/db';
import { fmtDateLong } from '../lib/format';
import { importWeights } from '../lib/repo';
import type { ImportedWeight } from '../lib/weightImport';
import { useToast } from './Toast';
import { IconUpload } from './Icons';
import { Sheet } from './Sheet';

/** Apple Health dışa aktarımı ya da CSV'den kilo geçmişi. Var olan günlerin üzerine yazmaz. */
export function WeightImportSheet({ open, today, onClose }: { open: boolean; today: string; onClose: () => void }) {
  return (
    <Sheet open={open} title={t('Başka uygulamadan kilo al')} onClose={onClose}>
      {open && <ImportForm today={today} onClose={onClose} />}
    </Sheet>
  );
}

type State = { kind: 'idle' | 'busy' | 'empty' | 'error' | 'denied' } | { kind: 'ready'; rows: ImportedWeight[]; existing: number; skipped: number };

function ImportForm({ today, onClose }: { today: string; onClose: () => void }) {
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: 'idle' });

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setState({ kind: 'busy' });
    try {
      const { readWeightFile } = await import('../lib/weightImport');
      const { rows, skipped } = await readWeightFile(file);
      await offer(rows, skipped);
    } catch {
      setState({ kind: 'error' });
    }
  }

  async function offer(rows: ImportedWeight[], skipped = 0) {
    const past = rows.filter((r) => r.date <= today);
    const have = new Set((await db.weights.toCollection().primaryKeys()) as string[]);
    const fresh = past.filter((r) => !have.has(r.date));
    setState(past.length ? { kind: 'ready', rows: fresh, existing: past.length - fresh.length, skipped } : { kind: 'empty' });
  }

  /** Yalnız telefon uygulamasında: Health Connect ya da Apple Health */
  async function fromPhone() {
    if (!__NATIVE__) return;
    setState({ kind: 'busy' });
    try {
      const { readHealthWeights } = await import('../lib/native');
      const rows = await readHealthWeights();
      if (rows) await offer(rows);
      else setState({ kind: 'denied' });
    } catch {
      setState({ kind: 'denied' });
    }
  }

  return (
    <div className="prose">
      {__NATIVE__ && (
        <>
          <p>{t('Kilo ölçümleriniz telefonunuzun sağlık uygulamasından okunur. Yalnız kilo istenir, hiçbir şey yazılmaz.')}</p>
          <button type="button" className="btn btn-primary btn-block" disabled={state.kind === 'busy'} onClick={() => void fromPhone()}>
            {t('Sağlık uygulamasından al')}
          </button>
          <p>{t('Ya da dosyadan alın:')}</p>
        </>
      )}
      <p>
        <strong>iPhone:</strong> {t('Sağlık uygulamasında sağ üstteki profil resminize, sonra “Tüm Sağlık Verilerini Dışa Aktar”a dokunun ve oluşan zip dosyasını burada seçin.')}
      </p>
      <p>
        <strong>Android:</strong> {t('Kilo geçmişinizi CSV olarak dışa aktarabilen bir uygulamadan tarih ve kilo sütunu olan dosyayı seçin.')}
      </p>
      <p className="muted small">{t('Dosya bu cihazda okunur; yalnız kilo kayıtları alınır, diğer sağlık verileri okunup saklanmaz ve hiçbir yere gönderilmez.')}</p>
      <label className="btn btn-secondary file-btn btn-block">
        <IconUpload /> {state.kind === 'busy' ? t('Dosya okunuyor…') : t('Dosya seç')}
        <input type="file" name="weight-file" accept=".zip,.xml,.csv,application/zip,text/xml,text/csv" onChange={pick} disabled={state.kind === 'busy'} aria-label={t('Kilo dosyası seç')} />
      </label>
      <div role="status">
        {state.kind === 'empty' && <p>{t('Kilo kaydı bulunamadı.')}</p>}
        {state.kind === 'denied' && <p>{t('Sağlık uygulamasına ulaşılamadı ya da izin verilmedi. İzni telefonun ayarlarından açabilirsiniz.')}</p>}
        {state.kind === 'error' && <p>{t('Dosya okunamadı.')}</p>}
        {state.kind === 'ready' && (
          <>
            <p>
              <strong>{t('{0} yeni ölçüm bulundu.', state.rows.length)}</strong>
              {state.rows.length > 0 && ` ${fmtDateLong(state.rows[0].date, true)} – ${fmtDateLong(state.rows[state.rows.length - 1].date, true)}.`}
              {state.existing > 0 && ` ${t('{0} gün için zaten kaydınız var; onlara dokunulmaz.', state.existing)}`}
              {state.skipped > 0 && ` ${t('{0} satır okunamadı.', state.skipped)}`}
            </p>
            {state.rows.length > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-block btn-big"
                style={{ marginTop: 12 }}
                onClick={async () => {
                  const { rows } = state;
                  await importWeights(rows);
                  onClose();
                  toast.show(t('{0} kilo kaydı eklendi.', rows.length), { actionLabel: t('Geri al'), onAction: () => void db.weights.bulkDelete(rows.map((r) => r.date)) });
                }}
              >
                {t('Kayıtları ekle')}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
