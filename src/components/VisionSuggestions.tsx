import { t } from '../lib/i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Food } from '../lib/types';
import type { VisionGuess } from '../lib/visionScore';
import { openChoices, type Part } from '../lib/visionParts';
import { classifyPhoto, visionMissing } from '../lib/vision';
import { useVisionSetup } from '../lib/visionSetup';
import type { Spot } from '../lib/visionCrop';
import { logError } from '../lib/errorLog';
import { useProfile } from '../hooks/useData';
import { askCount, typicalPortion } from '../data/typical';
import { describePortion, makeItem, scaleNutrients } from '../lib/portions';
import { fmtKcal } from '../lib/format';
import { PETALS } from '../lib/plate';
import { IconCheck, IconPlus } from './Icons';
import { AiDownload } from './AiCard';
import { Dish } from './Dish';
import { FitNote } from './FitNote';
import { DrinkCheck } from './DrinkCheck';
import { Plate } from './Plate';

type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'done'; guesses: VisionGuess[]; whole?: VisionGuess; parts: Part[]; ms: number }
  | { kind: 'error' };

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
export const Looking = () => (
  <div className="looking">
    <Plate petals={LOOKING} label="">{null}</Plate>
    <p className="muted" aria-busy="true">{t('Fotoğraf inceleniyor…')}</p>
  </div>
);

/**
 * Fotoğraftan olası yemek adlarını önerir. Hiçbir şeyi kendiliğinden eklemez: kullanıcı
 * tabağında olanları seçer (birden çok olabilir). Seçilen yemek tipik porsiyonla gelir; gram
 * fotoğraftan ölçülmez. Ekran olası kalori aralığını gösterir, kullanıcı "az, orta, bol" ya da gramla düzeltir.
 */
export function VisionSuggestions({
  blob,
  original,
  foods,
  selected,
  spot,
  picking,
  onPicking,
  pickSlot,
  onToggle,
  onFound,
  cut,
}: {
  blob: Blob;
  original?: Blob;
  foods: Map<string, Food>;
  /** Öğünde olan yemek kimlikleri */
  selected: Set<string>;
  /** Fotoğrafta dokunulan yer; yoksa bütün fotoğraf incelenir */
  spot?: Spot;
  /** Fotoğraf dokunmaya açık mı */
  picking: boolean;
  onPicking: (on: boolean) => void;
  /** Fotoğrafın hemen altındaki yer: dokunarak seçme düğmesi uzun öneri listesinin altında kalmasın */
  pickSlot: HTMLElement | null;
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

  const profile = useProfile();
  // İndirme bitince inceleme aynı fotoğrafla yeniden başlar
  const [attempt, setAttempt] = useState(0);
  const downloaded = useVisionSetup().kind === 'ready';
  const waiting = state.kind === 'missing';
  useEffect(() => {
    if (!downloaded || !waiting) return;
    setLast(undefined);
    setAttempt((n) => n + 1);
  }, [downloaded, waiting]);

  /** Yalnız adı yazan küçük düğme; alerjen ya da tercih uyarısı adın altında */
  const chip = (f: Food) => (
    <button key={f.id} type="button" className="chip" aria-pressed={selected.has(f.id)} onClick={() => onToggle(f)}>
      <span>
        {f.name}
        <FitNote food={f} profile={profile} />
      </span>
    </button>
  );

  /** Bir öneri satırı; fotoğrafta aynı görünen yemekler (visionTwins) altında küçük düğmelerle sunulur */
  const suggestion = ({ id, twins = [] }: { id: string; twins?: string[] }, mark?: number, part?: Part) => {
    const others = twins.map((x) => foods.get(x)).filter((f) => f !== undefined);
    if (!others.length) return row(id, mark, part);
    return (
      <div key={id} className="guess-twins">
        {row(id, mark, part)}
        <div className="twins">
          <span className="small muted">{t('ya da')}</span>
          {others.map(chip)}
        </div>
      </div>
    );
  };

  /** Yeri belli ama adından emin olunmayan yiyecek: ad iddia edilmez, kullanıcı seçer */
  const question = (p: Part, mark: number, parts: Part[]) => {
    const list = openChoices(p, parts, (x) => !!foods.get(x)?.pork).map((x) => foods.get(x)).filter((f) => f !== undefined);
    if (!list.length) return null;
    return (
      <div key={`${mark}-${p.id}`} className="guess-ask" role="group" aria-label={t('{0} numaralı yiyecek hangisi?', mark)}>
        <Pic mark={mark}>{cut(p)}</Pic>
        <div className="grow">
          <p>{t('Bu hangisi olabilir?')}</p>
          <div className="twins">{list.map(chip)}</div>
          {list[0]?.category === 'icecek' && (
            <DrinkCheck image={original ?? blob} part={p} foods={foods} chip={chip} />
          )}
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
          <span className="sub num">{askCount(f) ? t('Adedi gir') : <>{describePortion(item)}, {fmtKcal(scaleNutrients(item.per100, item.grams).kcal)}</>}</span>
          <FitNote food={f} profile={profile} />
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
      .then((mb) => (mb ? null : classifyPhoto(blob, spot)))
      .then((r) => {
        if (!alive) return;
        if (!r) {
          setState({ kind: 'missing' });
          return;
        }
        // Tek yiyecek görülüyorsa bütün fotoğrafın önerileri yeterli
        const parts = r.parts.length > 1 ? r.parts : [];
        const isPart = (id: string) => parts.some((p) => p.id === id || p.twins?.includes(id) || p.choices?.includes(id));
        // Tek yemek de parçalara ayrılmış olabilir (imam bayıldının üstündeki domates gibi): bütün fotoğrafın ilk tahmini katlanmaz
        const whole = parts.length === 2 && r.guesses[0] && !isPart(r.guesses[0].id) ? r.guesses[0] : undefined;
        setState({ kind: 'done', guesses: r.guesses.filter((g) => g !== whole && !isPart(g.id)), whole, parts, ms: r.ms });
        if (!spot) report.current(blob, parts, r.guesses);
      })
      .catch((e) => {
        void logError(e);
        if (alive) setState({ kind: 'error' });
      });
    return () => {
      alive = false;
    };
  }, [blob, spot, attempt]);

  const pick = picking ? (
    <>
      {!spot && <p>{t('Yukarıdaki fotoğrafta bir yiyeceğin ortasına dokunun.')}</p>}
      <button type="button" className="btn btn-quiet btn-block" onClick={() => onPicking(false)}>{t('Bütün fotoğrafa dön')}</button>
    </>
  ) : (
    state.kind !== 'error' && state.kind !== 'missing' && <button type="button" className="btn btn-secondary btn-block" onClick={() => onPicking(true)}>{t('Fotoğrafa dokunarak seç')}</button>
  );

  return (
    <>
    {pickSlot && createPortal(pick, pickSlot)}
    <div className="guesses" aria-live="polite" data-ms={state.kind === 'done' ? state.ms : undefined}>
      <h3>{spot ? t('Dokunduğunuz yerde görünenler') : t('Tabağınızda görünenler')}</h3>
      {state.kind === 'loading' && <Looking />}
      {state.kind === 'missing' && (
        <div className="model-missing">
          <p>{t('Yapay zekânın dosyaları eksik.')}</p>
          <AiDownload className="btn-secondary btn-block" />
        </div>
      )}
      {state.kind === 'error' && <p style={{ marginTop: 6 }}>{t('Fotoğraf incelenemedi. Yemeği aşağıdan arayın.')}</p>}
      {state.kind === 'done' &&
        (state.guesses.length + state.parts.length === 0 ? (
          <p style={{ marginTop: 6 }}>{spot ? t('Burada yemek tanınamadı. Başka bir yere dokunun ya da aşağıdan arayın.') : t('Yemek tanınamadı. Aşağıdan arayın.')}</p>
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
                <div>
                  <p className="guess-whole">{t('Başka öneriler')}</p>
                  {guessList(state.guesses)}
                </div>
              ) : (
                guessList(state.guesses)
              ))}
            <p className="muted small" style={{ marginTop: 10 }}>
              {t('Tahmindir, yanlış olabilir. Tabağınızda olana dokunun.')}
            </p>
          </>
        ))}
    </div>
    </>
  );
}
