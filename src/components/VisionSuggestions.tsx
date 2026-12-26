import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { Food } from '../lib/types';
import type { VisionGuess } from '../lib/visionScore';
import type { Part } from '../lib/visionParts';
import { classifyPhoto, prepareVision, visionAvailable, type Progress } from '../lib/vision';
import { VISION_MODEL } from '../lib/visionConfig';
import type { Spot } from '../lib/visionCrop';
import { typicalPortion } from '../data/typical';
import { describePortion, makeItem, scaleNutrients } from '../lib/portions';
import { fmt0, fmt1, fmtKcal } from '../lib/format';
import { PETALS } from '../lib/plate';
import { href } from '../lib/router';
import { IconCheck, IconInfo, IconPlus } from './Icons';
import { Plate } from './Plate';

type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'done'; guesses: VisionGuess[]; parts: Part[]; ms: number }
  | { kind: 'error'; message: string };

const mb = (b: number) => fmt0(b / 1e6);

/** İnceleme sürerken dönen küçük tabağın yaprakları */
const LOOKING = Array.from({ length: PETALS }, (_, i) => (i < PETALS / 4 ? ('ara' as const) : null));

/**
 * Fotoğraftan olası yemek adlarını önerir. Hiçbir şeyi kendiliğinden eklemez: kullanıcı
 * tabağında olanları seçer (birden çok olabilir). Seçilen yemek tipik porsiyonla gelir ve
 * öyle işaretlenir; gram fotoğraftan tahmin edilmez, kullanıcı düzeltir.
 */
export function VisionSuggestions({
  blob,
  foods,
  selected,
  spot,
  picking,
  onPicking,
  onToggle,
  onParts,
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
  /** Tabakta ayrı ayrı bulunan yiyecekler: fotoğrafın üstünde aynı numarayla gösterilir */
  onParts: (blob: Blob, parts: Part[]) => void;
}) {
  // Sonuç, ait olduğu fotoğraf ve dokunuşla birlikte tutulur: yeni bir yere dokunulunca önceki yerin önerileri bir an bile
  // görünmesin (o anda dokunan yanlış yemeği eklerdi)
  const [last, setLast] = useState<{ blob: Blob; spot?: Spot; state: State }>();
  const state: State = last && last.blob === blob && last.spot === spot ? last.state : { kind: 'loading' };

  const report = useRef(onParts);
  useEffect(() => {
    report.current = onParts;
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
  const suggestion = ({ id, twins = [] }: { id: string; twins?: string[] }, mark?: number) => {
    const others = twins.map((x) => foods.get(x)).filter((f) => f !== undefined);
    if (!others.length) return row(id, mark);
    return (
      <div key={id} className="guess-twins">
        {row(id, mark)}
        <div className="twins">
          <span className="small muted">{t('Fotoğrafta aynı görünür:')}</span>
          {others.map((f) => (
            <button key={f.id} type="button" className="chip" aria-pressed={selected.has(f.id)} onClick={() => onToggle(f)}>
              {f.name}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const row = (id: string, mark?: number) => {
    const f = foods.get(id);
    if (!f) return null;
    const p = typicalPortion(f);
    const item = makeItem(f, p.measure, p.quantity);
    return (
      <button key={id} type="button" className="guess" aria-pressed={selected.has(id)} onClick={() => onToggle(f)}>
        {mark && <span className="part-no" aria-hidden="true">{mark}</span>}
        <span className="grow">
          <span className="name">{f.name}</span>
          <span className="sub num">{describePortion(item)}, {fmtKcal(scaleNutrients(item.per100, item.grams).kcal)}</span>
        </span>
        <span className="tick" aria-hidden="true">{selected.has(id) ? <IconCheck /> : <IconPlus />}</span>
      </button>
    );
  };

  useEffect(() => {
    let alive = true;
    const setState = (s: State) => setLast({ blob, spot, state: s });
    // Model yoksa sormadan indirilmez: eski sürümde özelliği açmış kişinin mobil verisi habersiz harcanmasın
    visionAvailable()
      .then((here) => (here ? classifyPhoto(blob, spot) : null))
      .then((r) => {
        if (!alive) return;
        if (!r) {
          setState({ kind: 'missing' });
          return;
        }
        // Tek yiyecek görülüyorsa bütün fotoğrafın önerileri yeterli
        const parts = r.parts.length > 1 ? r.parts : [];
        const isPart = (id: string) => parts.some((p) => p.id === id || p.twins?.includes(id));
        setState({ kind: 'done', guesses: r.guesses.filter((g) => !isPart(g.id)), parts, ms: r.ms });
        if (!spot) report.current(blob, parts);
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
    <div className="guesses" aria-live="polite">
      <h3>{spot ? t('Dokunduğunuz yerdeki olası yemekler') : t('Fotoğraftan olası yemekler')}</h3>
      {state.kind === 'loading' && (
        <div className="looking">
          <Plate petals={LOOKING} label="">{null}</Plate>
          <p className="muted" aria-busy="true">{t('Fotoğraf bu cihazda inceleniyor…')}</p>
        </div>
      )}
      {state.kind === 'missing' && (
        <div className="model-missing">
          <p>{t('Fotoğrafı inceleyen model bu cihazda yok ya da yenilendi. Yaklaşık {0} MB indirilir, bir kez iner ve sonra çevrimdışı çalışır.', VISION_MODEL.approxDownloadMb)}</p>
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
            <button type="button" className="btn btn-secondary btn-block" onClick={fetchModel}>{t('Modeli indir ({0} MB)', VISION_MODEL.approxDownloadMb)}</button>
          )}
        </div>
      )}
      {state.kind === 'error' && <p style={{ marginTop: 6 }}>{state.message}</p>}
      {state.kind === 'done' &&
        (state.guesses.length + state.parts.length === 0 ? (
          <p style={{ marginTop: 6 }}>{spot ? t('Burada katalogdaki bir yemek tanınamadı. Başka bir yere dokunun ya da yemeği aşağıdan arayın.') : t('Fotoğrafta katalogdaki bir yemek tanınamadı. Yemeği aşağıdan arayarak ekleyin.')}</p>
        ) : (
          <>
            {state.parts.length > 0 && (
              <>
                <p style={{ marginTop: 8 }}>{t('Tabakta ayrı ayrı görünenler (numaralar fotoğraftaki yeri gösterir):')}</p>
                <div className="guess-list" role="group" aria-label={t('Tabakta ayrı ayrı görünenler')}>
                  {state.parts.map((p, i) => suggestion(p, i + 1))}
                </div>
                {state.guesses.length > 0 && <p style={{ marginTop: 12 }}>{t('Bütün fotoğrafa göre:')}</p>}
              </>
            )}
            {state.guesses.length > 0 && (
              <div className="guess-list" role="group" aria-label={t('Olası yemekler')}>
                {state.guesses.map((g) => suggestion(g))}
              </div>
            )}
            <p className="note" style={{ marginTop: 10 }}>
              <IconInfo />
              <span>{t('Bunlar modelin tahminidir ve yanlış olabilir. Tabağınızda olanları seçin; tipik porsiyonla eklenir. Gramı ve eklenen yağ/sosu aşağıdan düzeltin.')}{' '}<a href={href('/ayarlar/gorsel')}>{t('Doğruluk ölçümü')}</a>
              </span>
            </p>
            <p className="muted small" style={{ marginTop: 6 }}>{t('İnceleme {0} sn sürdü.', fmt1(state.ms / 1000))}</p>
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
          <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 10 }} onClick={() => onPicking(true)}>{t('Tabaktaki yiyeceklere tek tek dokun')}</button>
        ))}
    </div>
  );
}
