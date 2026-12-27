import { t } from '../lib/i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Food } from '../lib/types';
import type { VisionGuess } from '../lib/visionScore';
import { openChoices, type Part } from '../lib/visionParts';
import { classifyPhoto, prepareVision, visionMissing, type Progress } from '../lib/vision';
import type { Spot } from '../lib/visionCrop';
import { typicalPortion } from '../data/typical';
import { describePortion, makeItem, scaleNutrients } from '../lib/portions';
import { fmt0, fmtKcal } from '../lib/format';
import { PETALS } from '../lib/plate';
import { href } from '../lib/router';
import { IconCheck, IconChevronRight, IconPlus } from './Icons';
import { Dish } from './Dish';
import { Plate } from './Plate';

type State =
  | { kind: 'loading' }
  | { kind: 'missing'; mb: number }
  | { kind: 'done'; guesses: VisionGuess[]; whole?: VisionGuess; parts: Part[]; ms: number }
  | { kind: 'error'; message: string };

const mb = (b: number) => fmt0(b / 1e6);

/** Satırın başındaki yuvarlak resim; fotoğraftaki numara köşesinde yazar */
export function Pic({ mark, children }: { mark?: number; children: ReactNode }) {
  return (
    <span className="pic" aria-hidden="true">
      {children}
      {mark && <span className="part-no">{mark}</span>}
    </span>
  );
}

/** İnceleme sürerken dönen küçük tabağın yaprakları */
const LOOKING = Array.from({ length: PETALS }, (_, i) => (i < PETALS / 4 ? ('ara' as const) : null));

/**
 * Fotoğraftan olası yemek adlarını önerir. Hiçbir şeyi kendiliğinden eklemez: kullanıcı
 * tabağında olanları seçer (birden çok olabilir). Seçilen yemek tipik porsiyonla gelir; gram
 * fotoğraftan ölçülmez. Ekran olası kalori aralığını gösterir, kullanıcı "az, orta, bol" ya da gramla düzeltir.
 */
export function VisionSuggestions({
  blob,
  foods,
  selected,
  spot,
  picking,
  onPicking,
  onToggle,
  onFound,
  cut,
}: {
  blob: Blob;
  foods: Map<string, Food>;
  /** Öğünde olan yemek kimlikleri */
  selected: Set<string>;
  /** Fotoğrafta dokunulan yer; yoksa bütün fotoğraf incelenir */
  spot?: Spot;
  /** Fotoğraf dokunmaya açık mı */
  picking: boolean;
  onPicking: (on: boolean) => void;
  onToggle: (f: Food) => void;
  /** Tabakta ayrı ayrı bulunan yiyecekler (fotoğrafın üstünde aynı numarayla gösterilir) ve bütün fotoğrafın önerileri */
  onFound: (blob: Blob, parts: Part[], guesses: VisionGuess[]) => void;
  /** Yiyeceğin fotoğraftaki yerinden yuvarlak kesit */
  cut: (p: Part) => ReactNode;
}) {
  // Sonuç, ait olduğu fotoğraf ve dokunuşla birlikte tutulur: yeni bir yere dokunulunca önceki yerin önerileri bir an bile
  // görünmesin (o anda dokunan yanlış yemeği eklerdi)
  const [last, setLast] = useState<{ blob: Blob; spot?: Spot; state: State }>();
  const state: State = last && last.blob === blob && last.spot === spot ? last.state : { kind: 'loading' };

  const report = useRef(onFound);
  useEffect(() => {
    report.current = onFound;
  });

  const [download, setDownload] = useState<{ progress?: Progress; failed?: boolean }>();
  // İndirme bitince inceleme aynı fotoğrafla yeniden başlar
  const [attempt, setAttempt] = useState(0);
  const fetchModel = () => {
    setDownload({});
    prepareVision((progress) => setDownload({ progress }))
      .then(() => {
        setDownload(undefined);
        setLast(undefined);
        setAttempt((n) => n + 1);
      })
      .catch(() => setDownload({ failed: true }));
  };

  /** Bir öneri satırı; fotoğrafta aynı görünen yemekler (visionTwins) altında küçük düğmelerle sunulur */
  const suggestion = ({ id, twins = [] }: { id: string; twins?: string[] }, mark?: number, part?: Part) => {
    const others = twins.map((x) => foods.get(x)).filter((f) => f !== undefined);
    if (!others.length) return row(id, mark, part);
    return (
      <div key={id} className="guess-twins">
        {row(id, mark, part)}
        <div className="twins">
          <span className="small muted">{t('ya da')}</span>
          {others.map((f) => (
            <button key={f.id} type="button" className="chip" aria-pressed={selected.has(f.id)} onClick={() => onToggle(f)}>
              {f.name}
            </button>
          ))}
        </div>
      </div>
    );
  };

  /** Yeri belli ama adından emin olunmayan yiyecek: ad iddia edilmez, kullanıcı seçer */
  const question = (p: Part, mark: number, parts: Part[]) => {
    const list = openChoices(p, parts).map((x) => foods.get(x)).filter((f) => f !== undefined);
    if (!list.length) return null;
    return (
      <div key={`${mark}-${p.id}`} className="guess-ask" role="group" aria-label={t('{0} numaralı yiyecek hangisi?', mark)}>
        <Pic mark={mark}>{cut(p)}</Pic>
        <div className="grow">
          <p>{t('Bu hangisi olabilir?')}</p>
          <div className="twins">
            {list.map((f) => (
              <button key={f.id} type="button" className="chip" aria-pressed={selected.has(f.id)} onClick={() => onToggle(f)}>
                {f.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const row = (id: string, mark?: number, part?: Part) => {
    const f = foods.get(id);
    if (!f) return null;
    const p = typicalPortion(f);
    const item = makeItem(f, p.measure, p.quantity);
    return (
      <button key={id} type="button" className="guess" aria-pressed={selected.has(id)} onClick={() => onToggle(f)}>
        <Pic mark={mark}>{part ? cut(part) : <Dish id={id} name={f.name} d={52} />}</Pic>
        <span className="grow">
          <span className="name">{f.name}</span>
          <span className="sub num">{describePortion(item)}, {fmtKcal(scaleNutrients(item.per100, item.grams).kcal)}</span>
        </span>
        <span className="tick" aria-hidden="true">{selected.has(id) ? <IconCheck /> : <IconPlus />}</span>
      </button>
    );
  };

  const guessList = (list: VisionGuess[]) => (
    <div className="guess-list" role="group" aria-label={t('Olası yemekler')}>
      {list.map((g) => suggestion(g))}
    </div>
  );

  useEffect(() => {
    let alive = true;
    const setState = (s: State) => setLast({ blob, spot, state: s });
    // Model yoksa sormadan indirilmez: eski sürümde özelliği açmış kişinin mobil verisi habersiz harcanmasın
    visionMissing()
      .then(async (mb) => ({ mb, r: mb ? null : await classifyPhoto(blob, spot) }))
      .then(({ mb, r }) => {
        if (!alive) return;
        if (!r) {
          setState({ kind: 'missing', mb });
          return;
        }
        // Tek yiyecek görülüyorsa bütün fotoğrafın önerileri yeterli
        const parts = r.parts.length > 1 ? r.parts : [];
        const isPart = (id: string) => parts.some((p) => p.id === id || p.twins?.includes(id) || p.choices?.includes(id));
        // Tek yemek de parçalara ayrılmış olabilir (imam bayıldının üstündeki domates gibi): bütün fotoğrafın ilk tahmini katlanmaz
        const whole = parts.length && r.guesses[0] && !isPart(r.guesses[0].id) ? r.guesses[0] : undefined;
        setState({ kind: 'done', guesses: r.guesses.filter((g) => g !== whole && !isPart(g.id)), whole, parts, ms: r.ms });
        if (!spot) report.current(blob, parts, r.guesses);
      })
      .catch((e) => {
        console.warn(t('Görsel model hatası:'), e);
        if (!alive) return;
        setState({
          kind: 'error',
          message: t('Fotoğraf incelenemedi. Yemeği aşağıdan arayarak ekleyebilirsiniz.'),
        });
      });
    return () => {
      alive = false;
    };
  }, [blob, spot, attempt]);

  return (
    <div className="guesses" aria-live="polite" data-ms={state.kind === 'done' ? state.ms : undefined}>
      <h3>{spot ? t('Dokunduğunuz yerde görünenler') : t('Tabağınızda görünenler')}</h3>
      {state.kind === 'loading' && (
        <div className="looking">
          <Plate petals={LOOKING} label="">{null}</Plate>
          <p className="muted" aria-busy="true">{t('Fotoğraf bu cihazda inceleniyor…')}</p>
        </div>
      )}
      {state.kind === 'missing' && (
        <div className="model-missing">
          <p>{t('Fotoğrafı inceleyen model bu cihazda yok ya da yenilendi. Yaklaşık {0} MB indirilir, bir kez iner ve sonra çevrimdışı çalışır.', state.mb)}</p>
          {download?.failed && <p className="error-text" role="alert">{t('Model yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.')}</p>}
          {download && !download.failed ? (
            <div role="status">
              <div className="bar" aria-hidden="true">
                <span style={{ transform: `scaleX(${download.progress ? Math.min(1, download.progress.loaded / download.progress.total) : 0})` }} />
              </div>
              <p className="muted small" style={{ marginTop: 6 }}>
                {download.progress ? t('{0} / {1} MB indirildi', mb(download.progress.loaded), mb(download.progress.total)) : t('Model hazırlanıyor…')}
              </p>
            </div>
          ) : (
            <button type="button" className="btn btn-secondary btn-block" onClick={fetchModel}>{t('Modeli indir ({0} MB)', state.mb)}</button>
          )}
        </div>
      )}
      {state.kind === 'error' && <p style={{ marginTop: 6 }}>{state.message}</p>}
      {state.kind === 'done' &&
        (state.guesses.length + state.parts.length === 0 ? (
          <p style={{ marginTop: 6 }}>{spot ? t('Burada katalogdaki bir yemek tanınamadı. Başka bir yere dokunun ya da yemeği aşağıdan arayın.') : t('Fotoğrafta katalogdaki bir yemek tanınamadı. Yemeği aşağıdan arayarak ekleyin.')}</p>
        ) : (
          <>
            {state.whole && (
              <div className="guess-list" role="group" aria-label={t('Hepsi tek yemekse')}>
                <p className="guess-whole">{t('Hepsi tek yemekse')}</p>
                {suggestion(state.whole)}
              </div>
            )}
            {state.parts.length > 0 && (
              <div className="guess-list" role="group" aria-label={t('Tabakta ayrı ayrı görünenler')}>
                {state.whole && <p className="guess-whole">{t('Ayrı ayrı yiyeceklerse')}</p>}
                {state.parts.map((p, i) => (p.choices ? question(p, i + 1, state.parts) : suggestion(p, i + 1, p)))}
              </div>
            )}
            {state.guesses.length > 0 &&
              (state.parts.length > 0 ? (
                <details className="fold">
                  <summary>
                    {t('Başka öneriler')}
                    <IconChevronRight className="chev" />
                  </summary>
                  {guessList(state.guesses)}
                </details>
              ) : (
                guessList(state.guesses)
              ))}
            <p className="muted small" style={{ marginTop: 10 }}>
              {t('Tahmindir, yanlış olabilir. Tabağınızda olana dokunun; miktarı ekledikten sonra düzeltirsiniz.')}{' '}
              <a href={href('/ayarlar/gorsel')}>{t('Doğruluk ölçümü')}</a>
            </p>
          </>
        ))}
      {state.kind !== 'error' &&
        state.kind !== 'missing' &&
        (picking ? (
          <>
            {!spot && <p style={{ marginTop: 10 }}>{t('Yukarıdaki fotoğrafta bir yiyeceğin ortasına dokunun.')}</p>}
            <button type="button" className="btn btn-quiet btn-block" style={{ marginTop: 8 }} onClick={() => onPicking(false)}>{t('Bütün fotoğrafa dön')}</button>
          </>
        ) : (
          <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 10 }} onClick={() => onPicking(true)}>{t('Fotoğrafa dokunarak seç')}</button>
        ))}
    </div>
  );
}
