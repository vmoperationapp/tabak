import { useEffect, useState } from 'react';
import type { Food } from '../lib/types';
import type { VisionGuess } from '../lib/visionScore';
import { classifyPhoto } from '../lib/vision';
import { fmt1 } from '../lib/format';
import { href } from '../lib/router';
import { IconInfo, IconSparkle } from './Icons';

type State =
  | { kind: 'loading' }
  | { kind: 'done'; guesses: VisionGuess[]; ms: number }
  | { kind: 'error'; message: string };

/**
 * Fotoğraftan olası yemek adlarını önerir. Hiçbir şeyi kendiliğinden eklemez: kullanıcı
 * yemeği seçer, porsiyonu ve ekleri girer; kalori yalnızca bu onaydan sonra hesaplanır.
 */
export function VisionSuggestions({ blob, foods, onPick }: { blob: Blob; foods: Map<string, Food>; onPick: (f: Food) => void }) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let alive = true;
    setState({ kind: 'loading' });
    classifyPhoto(blob)
      .then((r) => alive && setState({ kind: 'done', guesses: r.guesses, ms: r.ms }))
      .catch((e) => {
        console.warn('Görsel model hatası:', e);
        if (!alive) return;
        setState({
          kind: 'error',
          message: navigator.onLine
            ? 'Fotoğraf incelenemedi. Yemeği aşağıdan arayarak ekleyebilirsiniz.'
            : 'Model henüz bu cihaza indirilmemiş; ilk kullanım için internet gerekir. Yemeği aşağıdan arayarak ekleyebilirsiniz.',
        });
      });
    return () => {
      alive = false;
    };
  }, [blob]);

  return (
    <div className="panel" style={{ marginTop: 12 }} aria-live="polite">
      <h3 style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <IconSparkle width={20} height={20} aria-hidden="true" /> Fotoğraftan olası yemekler
      </h3>
      {state.kind === 'loading' && (
        <p className="muted" style={{ marginTop: 6 }} aria-busy="true">
          Fotoğraf bu cihazda inceleniyor…
        </p>
      )}
      {state.kind === 'error' && <p style={{ marginTop: 6 }}>{state.message}</p>}
      {state.kind === 'done' &&
        (state.guesses.length === 0 ? (
          <p style={{ marginTop: 6 }}>Fotoğrafta katalogdaki bir yemek tanınamadı. Yemeği aşağıdan arayarak ekleyin.</p>
        ) : (
          <>
            <div className="chips" style={{ marginTop: 10 }} role="group" aria-label="Olası yemekler">
              {state.guesses.map((g) => {
                const f = foods.get(g.id);
                if (!f) return null;
                return (
                  <button key={g.id} type="button" className="chip" onClick={() => onPick(f)}>
                    {f.name}
                  </button>
                );
              })}
            </div>
            <p className="note" style={{ marginTop: 10 }}>
              <IconInfo />
              <span>
                Bunlar modelin tahminidir ve yanlış olabilir. Doğru yemeği seçip porsiyonu ve eklenen yağ/sosları siz girin; kalori
                seçiminize göre hesaplanır. <a href={href('/ayarlar/gorsel')}>Doğruluk ölçümü</a>
              </span>
            </p>
            <p className="muted small" style={{ marginTop: 6 }}>
              İnceleme {fmt1(state.ms / 1000)} sn sürdü.
            </p>
          </>
        ))}
    </div>
  );
}
