import { useEffect, useRef, useState } from 'react';
import { useProfile } from '../hooks/useData';
import { CloudError, lookOnline, type CloudFailure, type FoundFood } from '../lib/cloudPhoto';
import { logError } from '../lib/errorLog';
import { keepFocus } from '../lib/focus';
import { fmtG, fmtKcal } from '../lib/format';
import { t } from '../lib/i18n';
import { scaleNutrients } from '../lib/portions';
import type { Food } from '../lib/types';
import { Dish } from './Dish';
import { FitNote } from './FitNote';
import { IconCheck, IconPlus } from './Icons';
import { Looking } from './VisionSuggestions';

type State = { kind: 'loading' } | { kind: 'done'; list: FoundFood[] } | { kind: 'error'; reason: CloudFailure };

const FAILED: Record<CloudFailure, string> = {
  offline: t('İnternet bağlantısı yok. Yemeği aşağıdan arayın.'),
  quota: t('Bugünkü inceleme hakkı doldu. Yemeği aşağıdan arayın.'),
  failed: t('Fotoğraf incelenemedi. Yemeği aşağıdan arayın.'),
};

/** İnternette incelenen fotoğrafta bulunanlar. Hiçbiri kendiliğinden eklenmez: kişi tek tek ya da "Hepsini ekle" ile seçer. */
export function CloudFoods({
  blob,
  foods,
  selected,
  fallback,
  onFallback,
  onToggle,
  onAddAll,
}: {
  blob: Blob;
  foods: Map<string, Food>;
  /** Öğünde olan yemek kimlikleri */
  selected: Set<string>;
  /** Telefondaki model açık mı; açıksa ona geçilir, nedeni ekranda yazar */
  fallback: boolean;
  onFallback: (reason: CloudFailure) => void;
  onToggle: (found: FoundFood) => void;
  onAddAll: (list: FoundFood[]) => void;
}) {
  const profile = useProfile();
  const [attempt, setAttempt] = useState(0);
  const [last, setLast] = useState<{ blob: Blob; attempt: number; state: State }>();
  const state: State = last?.blob === blob && last.attempt === attempt ? last.state : { kind: 'loading' };

  const now = useRef({ foods, fallback, onFallback });
  useEffect(() => {
    now.current = { foods, fallback, onFallback };
  });

  useEffect(() => {
    let alive = true;
    const set = (s: State) => alive && setLast({ blob, attempt, state: s });
    lookOnline(blob, now.current.foods).then(
      (list) => set({ kind: 'done', list }),
      (e) => {
        const reason = e instanceof CloudError ? e.reason : 'failed';
        if (reason === 'failed') void logError(e);
        if (alive && now.current.fallback) now.current.onFallback(reason);
        else set({ kind: 'error', reason });
      },
    );
    return () => {
      alive = false;
    };
  }, [blob, attempt]);

  const left = state.kind === 'done' ? state.list.filter((x) => !selected.has(x.food.id)) : [];

  return (
    <section className="guesses" aria-live="polite" aria-label={t('Tabağınızda görünenler')}>
      <h3>{t('Tabağınızda görünenler')}</h3>
      {state.kind === 'loading' && <Looking />}
      {state.kind === 'error' && (
        <>
          <p style={{ marginTop: 6 }}>{FAILED[state.reason]}</p>
          {state.reason !== 'quota' && (
            <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 10 }} onClick={(e) => { keepFocus(e.currentTarget); setAttempt((n) => n + 1); }}>{t('Yeniden dene')}</button>
          )}
        </>
      )}
      {state.kind === 'done' && state.list.length === 0 && <p style={{ marginTop: 6 }}>{t('Yemek tanınamadı. Aşağıdan arayın.')}</p>}
      {state.kind === 'done' && state.list.length > 0 && (
        <>
          <div className="guess-list" role="group" aria-label={t('Tabakta ayrı ayrı görünenler')}>
            {state.list.map((x) => {
              const on = selected.has(x.food.id);
              return (
                <button key={x.food.id} type="button" className="guess" aria-pressed={on} onClick={() => onToggle(x)}>
                  <span className="pic" aria-hidden="true"><Dish id={x.food.id} name={x.food.name} d={52} /></span>
                  <span className="grow">
                    <span className="name">{x.food.name}</span>
                    <span className="sub num">{t('yaklaşık {0}', fmtG(x.grams))}, {fmtKcal(scaleNutrients(x.food.per100, x.grams).kcal)}</span>
                    <FitNote food={x.food} profile={profile} />
                  </span>
                  <span className="tick" aria-hidden="true">{on ? <IconCheck /> : <IconPlus />}</span>
                </button>
              );
            })}
          </div>
          {state.list.length > 1 && left.length > 0 && (
            <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 14 }} onClick={(e) => { keepFocus(e.currentTarget); onAddAll(left); }}>
              {left.length === state.list.length ? t('Hepsini ekle') : t('Kalanları ekle')}
            </button>
          )}
          <p className="muted small" style={{ marginTop: 10 }}>{t('Tahmindir, yanlış olabilir. Tabağınızda olana dokunun.')}</p>
        </>
      )}
    </section>
  );
}
