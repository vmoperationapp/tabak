import { t } from '../lib/i18n';
import { useState } from 'react';
import { db } from '../lib/db';
import { logError } from '../lib/errorLog';
import { fmtDateLong, fmtKg, getUnits } from '../lib/format';
import { importWeights } from '../lib/repo';
import type { DateOrder, ImportedWeight } from '../lib/weightImport';
import { useSave } from '../hooks/useSave';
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

type State = { kind: 'idle' | 'busy' | 'empty' | 'error' | 'denied' } | { kind: 'order'; file: File } | { kind: 'ready'; rows: ImportedWeight[]; existing: number; skipped: number };

/** Aktarılan günleri siler, aktarmanın değiştirdiği profil kilosunu (ve ona bağlı hedefi) eski haline getirir. */
async function undoImport(dates: string[], profileKg: number | undefined) {
  await db.transaction('rw', db.weights, db.profile, async () => {
    await db.weights.bulkDelete(dates);
    if (profileKg !== undefined) await db.profile.update('me', { weightKg: profileKg });
  });
}

function ImportForm({ today, onClose }: { today: string; onClose: () => void }) {
  const toast = useToast();
  const save = useSave();
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [adding, setAdding] = useState(false);

  async function read(file: File, order?: DateOrder) {
    setState({ kind: 'busy' });
    try {
      const { readWeightFile } = await import('../lib/weightImport');
      const { rows, skipped, ambiguous } = await readWeightFile(file, { order, unit: getUnits() });
      if (ambiguous) setState({ kind: 'order', file });
      else await offer(rows, skipped);
    } catch (e) {
      void logError(e);
      setState({ kind: 'error' });
    }
  }

  async function add(rows: ImportedWeight[]) {
    setAdding(true);
    let before: number | undefined;
    const ok = await save(async () => {
      before = (await db.profile.get('me'))?.weightKg;
      await importWeights(rows);
    });
    setAdding(false);
    if (!ok) return;
    onClose();
    toast.show(t('{0} kilo kaydı eklendi.', rows.length), {
      actionLabel: t('Geri al'),
      onAction: () => void save(() => undoImport(rows.map((r) => r.date), before)),
    });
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
          <p>{t('Yalnız kilonuz okunur, hiçbir şey yazılmaz.')}</p>
          <button type="button" className="btn btn-primary btn-block" disabled={state.kind === 'busy'} onClick={() => void fromPhone()}>
            {t('Sağlık uygulamasından al')}
          </button>
          <p>{t('Ya da dosyadan alın:')}</p>
        </>
      )}
      <p>
        <strong>iPhone:</strong> {t('Sağlık uygulamasında profil resminize, sonra “Tüm Sağlık Verilerini Dışa Aktar”a dokunun. Oluşan zip dosyasını seçin.')}
      </p>
      <p>
        <strong>Android:</strong> {t('Tarih ve kilo sütunu olan bir CSV dosyası seçin.')}
      </p>
      <label className="btn btn-secondary file-btn btn-block">
        <IconUpload /> {state.kind === 'busy' ? t('Dosya okunuyor…') : t('Dosya seç')}
        <input type="file" name="weight-file" accept=".zip,.xml,.csv,application/zip,text/xml,text/csv" onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void read(file);
        }} disabled={state.kind === 'busy'} aria-label={t('Kilo dosyası seç')} />
      </label>
      <div role="status">
        {state.kind === 'empty' && <p>{t('Kilo kaydı bulunamadı.')}</p>}
        {state.kind === 'denied' && <p>{t('Sağlık uygulamasına ulaşılamadı. İzni telefonun ayarlarından açın.')}</p>}
        {state.kind === 'error' && <p>{t('Dosya okunamadı.')}</p>}
        {state.kind === 'order' && (
          <>
            <p>
              <strong>{t('Dosyadaki tarihler nasıl yazılmış?')}</strong>
            </p>
            <div className="grid-2" style={{ marginTop: 10 }}>
              <button type="button" className="btn btn-secondary" onClick={() => void read(state.file, 'dmy')}>{t('Gün/ay/yıl')}</button>
              <button type="button" className="btn btn-secondary" onClick={() => void read(state.file, 'mdy')}>{t('Ay/gün/yıl')}</button>
            </div>
          </>
        )}
        {state.kind === 'ready' && (
          <>
            <p>
              <strong>{t('{0} yeni ölçüm bulundu.', state.rows.length)}</strong>
              {state.existing > 0 && ` ${t('{0} günün kaydı zaten var, değişmez.', state.existing)}`}
              {state.skipped > 0 && ` ${t('{0} satır okunamadı.', state.skipped)}`}
            </p>
            {/* Birim ya da sütun yanlış okunduysa eklemeden önce burada görülür */}
            {state.rows.length > 0 && (
              <p className="num">
                {t('İlk: {0}, {1}', fmtDateLong(state.rows[0].date, true), fmtKg(state.rows[0].kg))}
                <br />
                {t('Son: {0}, {1}', fmtDateLong(state.rows[state.rows.length - 1].date, true), fmtKg(state.rows[state.rows.length - 1].kg))}
              </p>
            )}
            {state.rows.length > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-block btn-big"
                style={{ marginTop: 12 }}
                disabled={adding}
                onClick={() => void add(state.rows)}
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
