import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { logError } from '../lib/errorLog';
import { fmt0 } from '../lib/format';
import type { LabelField, LabelResult, MainField } from '../lib/labelParser';
import { parseLabel } from '../lib/labelParser';
import type { OcrDownload } from '../lib/ocr';
import { DownloadBar } from './AiCard';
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

type State = { kind: 'idle' } | { kind: 'busy'; progress: number; download?: OcrDownload } | { kind: 'done'; result: LabelResult } | { kind: 'error'; message: string };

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
        onDownload: (download) => !ctl.signal.aborted && setState({ kind: 'busy', progress: 0, download: download.loaded < download.total ? download : undefined }),
        onProgress: (progress) => !ctl.signal.aborted && setState({ kind: 'busy', progress }),
      });
      if (ctl.signal.aborted) return;
      if (result.missing.length === FORM_FIELDS.length) {
        setState({ kind: 'error', message: t('Etiketteki değerler okunamadı. Tabloyu yakından ve düz çekin.') });
        return;
      }
      // Şüpheli sonucun sayıları forma yazılmaz: ölçümde bu grupta her 10 değerden 4'ü yanlıştı (docs/etiket-okuma.md)
      if (result.suspect) {
        setState({ kind: 'error', message: t('Etiket güvenilir okunamadı, forma bir şey yazılmadı. Bir fotoğraf daha çekin.') });
        return;
      }
      setState({ kind: 'done', result });
      onResult(result);
    } catch (e) {
      if (ctl.signal.aborted) return;
      void logError(e);
      setState({
        kind: 'error',
        message: (e as Error)?.name !== 'OcrFilesMissing'
          ? t('Etiket okunamadı. Yeniden deneyin ya da değerleri elle yazın.')
          : navigator.onLine
            ? t('İndirilemedi. Bağlantınızı kontrol edip yeniden deneyin.')
            : t('İnternet bağlantısı yok. Bağlanınca yeniden deneyin.'),
      });
    }
  }

  function cancel() {
    abort.current?.abort();
    setState({ kind: 'idle' });
  }

  return (
    <fieldset className="label-reader">
      <legend>{t('Besin etiketinden doldur')}</legend>
      <div className="photo-pickers">
        <label className="btn btn-secondary file-btn">
          <IconCamera />{t('Etiketi çek')}<input type="file" name="label-camera" accept="image/*" capture="environment" disabled={state.kind === 'busy'} onChange={pick} aria-label={t('Besin etiketinin fotoğrafını çek')} />
        </label>
        <label className="btn btn-secondary file-btn">
          <IconImage />{t('Galeriden seç')}<input type="file" name="label-gallery" accept="image/*" disabled={state.kind === 'busy'} onChange={pick} aria-label={t('Galeriden besin etiketi fotoğrafı seç')} />
        </label>
      </div>
      {state.kind === 'busy' && (
        <DownloadBar
          loaded={state.download?.loaded ?? state.progress}
          total={state.download?.total ?? 1}
          text={state.download ? t('Okuma dosyaları iniyor, {0} / {1} MB', fmt0(state.download.loaded / 1e6), fmt0(state.download.total / 1e6)) : t('Etiket okunuyor… %{0}', Math.round(state.progress * 100))}
          stopLabel={t('Vazgeç')}
          onStop={cancel}
        />
      )}
      <div role="status" style={{ marginTop: 8 }}>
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

export function LabelPaste({ onResult }: { onResult: (r: LabelResult) => void }) {
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [filled, setFilled] = useState<LabelResult>();
  function apply() {
    const r = parseLabel(text.replace(/[\f\t]/g, '    '));
    if (!r.verified || r.suspect || r.basis !== '100g') {
      setInvalid(true);
      return;
    }
    onResult(r);
    setFilled(r);
    setText('');
  }
  return (
    <details style={{ marginTop: 16 }}>
      <summary>{t('Besin tablosunu yapıştır')}</summary>
      <div className="field" style={{ marginBlock: 12 }}>
        <label htmlFor="nutrition-paste">{t('Besin tablosu metni')}</label>
        <small id="nutrition-hint">{t('100 g için enerji, yağ, karbonhidrat ve protein')}</small>
        <textarea id="nutrition-paste" aria-describedby="nutrition-hint" rows={5} maxLength={4000} value={text}
          onChange={e => { setText(e.target.value); setInvalid(false); setFilled(undefined); }} />
      </div>
      <button type="button" className="btn btn-secondary" disabled={!text.trim()} onClick={apply}>
        {t('Değerleri forma aktar')}
      </button>
      <div role="status">
        {invalid && <p className="note warn">{t('100 g değerleri doğrulanamadı. Form değişmedi.')}</p>}
        {filled && <LabelSummary result={filled} />}
      </div>
    </details>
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
        {r.basis === 'serving' && <> {t('Porsiyon değerleri 100 g’a çevrildi.')}</>}
        {r.basis === '100ml' && <> {t('Değerler 100 ml için.')}</>}
      </span>
    </p>
  );
}
