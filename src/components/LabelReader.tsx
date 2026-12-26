import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { LabelField, LabelResult, MainField } from '../lib/labelParser';
import { IconAlert, IconCamera, IconImage, IconInfo } from './Icons';

const NAMES: Record<LabelField, string> = {
  kcal: t('Enerji'),
  protein: t('Protein'),
  carb: t('Karbonhidrat'),
  fat: t('Yağ'),
  fiber: t('Lif'),
  sugar: t('Şeker'),
  satFat: t('Doymuş yağ'),
  salt: t('Tuz'),
};

const FORM_FIELDS: MainField[] = ['kcal', 'protein', 'carb', 'fat'];

type State = { kind: 'idle' } | { kind: 'busy'; progress: number } | { kind: 'done'; result: LabelResult } | { kind: 'error'; message: string };

/**
 * Besin etiketi fotoğrafından değer okuma. Okunan sayılar yalnız forma yazılır; kullanıcı paketle karşılaştırıp
 * kaydeder. Fotoğraf saklanmaz.
 */
export function LabelReader({ onResult }: { onResult: (r: LabelResult) => void }) {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const abort = useRef<AbortController>(null);
  // Aynı etiketin ikinci fotoğrafı öncekinin eksiğini kapatır; bu sayfa kapanınca okumalar da gider
  const reads = useRef<string[]>([]);
  useEffect(
    () => () => {
      if (!abort.current) return;
      abort.current.abort();
      // Okuyucu bellekte kalmasın
      void import('../lib/ocr').then((m) => m.cancelRecognition());
    },
    [],
  );

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setState({ kind: 'busy', progress: 0 });
    try {
      const { scanLabel } = await import('../lib/ocr');
      const result = await scanLabel(file, {
        reads: reads.current,
        signal: ctl.signal,
        onProgress: (progress) => !ctl.signal.aborted && setState({ kind: 'busy', progress }),
      });
      if (ctl.signal.aborted) return;
      if (result.missing.length === FORM_FIELDS.length) {
        setState({ kind: 'error', message: t('Etiketteki değerler okunamadı. Tabloyu yakından, düz ve parlamadan bir kez daha çekin ya da değerleri elle yazın.') });
        return;
      }
      // Şüpheli sonucun sayıları forma yazılmaz: ölçümde bu grupta her 10 değerden 4'ü yanlıştı (docs/etiket-okuma.md)
      if (result.suspect) {
        setState({ kind: 'error', message: t('Etiket güvenilir okunamadı; yanlış sayı girmemek için forma bir şey yazılmadı. Bir fotoğraf daha çekin: iki fotoğraf birlikte okunur.') });
        return;
      }
      setState({ kind: 'done', result });
      onResult(result);
    } catch {
      if (ctl.signal.aborted) return;
      setState({
        kind: 'error',
        message: navigator.onLine
          ? t('Etiket okunamadı. Tekrar deneyin ya da değerleri elle yazın.')
          : t('Okuma dosyaları henüz inmemiş ve çevrimdışısınız. Değerleri elle yazabilirsiniz.'),
      });
    }
  }

  return (
    <fieldset className="label-reader">
      <legend>{t('Besin etiketinden doldur (deneysel)')}</legend>
      <div className="photo-pickers">
        <label className="btn btn-secondary file-btn">
          <IconCamera />{t('Etiketi çek')}<input type="file" name="label-camera" accept="image/*" capture="environment" disabled={state.kind === 'busy'} onChange={pick} aria-label={t('Besin etiketinin fotoğrafını çek')} />
        </label>
        <label className="btn btn-secondary file-btn">
          <IconImage />{t('Galeriden seç')}<input type="file" name="label-gallery" accept="image/*" disabled={state.kind === 'busy'} onChange={pick} aria-label={t('Galeriden besin etiketi fotoğrafı seç')} />
        </label>
      </div>
      <div role="status" style={{ marginTop: 8 }}>
        {state.kind === 'idle' && <p className="hint">{t('Fotoğraf cihazınızda okunur ve saklanmaz. İlk kullanımda okuma dosyaları bir kez iner.')}</p>}
        {state.kind === 'busy' && <p className="muted small" aria-busy="true">{t('Etiket okunuyor… %{0}', Math.round(state.progress * 100))}</p>}
        {state.kind === 'error' && (
          <p className="note warn">
            <IconAlert />
            <span>{state.message}</span>
          </p>
        )}
        {state.kind === 'done' && <LabelSummary result={state.result} />}
      </div>
    </fieldset>
  );
}

function LabelSummary({ result: r }: { result: LabelResult }) {
  const doubtful = r.doubtful.filter((f) => !r.missing.includes(f as MainField));
  const list = (l: LabelField[]) => l.map((f) => NAMES[f]).join(', ');
  const warn = r.missing.length > 0 || doubtful.length > 0;
  return (
    <p className={warn ? 'note warn' : 'note'}>
      {warn ? <IconAlert /> : <IconInfo />}
      <span>
        {t('Değerler forma yazıldı.')}{' '}
        {t('Kaydetmeden önce paketle karşılaştırın.')}
        {r.missing.length > 0 && <> {t('Okunamadı, siz yazın: {0}.', list(r.missing))}</>}
        {doubtful.length > 0 && <> {t('Özellikle bakın: {0}.', list(doubtful))}</>}
        {r.basis === 'serving' && <> {t('Etiket porsiyon için yazılmış; 100 g’a çevrildi.')}</>}
        {r.basis === '100ml' && <> {t('Değerler 100 ml için; 1 ml, 1 g sayılır.')}</>}
      </span>
    </p>
  );
}
