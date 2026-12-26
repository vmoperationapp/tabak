import { t } from '../lib/i18n';
import { useEffect, useState } from 'react';
import type { Food } from '../lib/types';
import type { VisionGuess } from '../lib/visionScore';
import { classifyPhoto } from '../lib/vision';
import type { Spot } from '../lib/visionCrop';
import { fmt1 } from '../lib/format';
import { href } from '../lib/router';
import { IconCheck, IconInfo, IconPlus, IconSparkle } from './Icons';

type State =
  | { kind: 'loading' }
  | { kind: 'done'; guesses: VisionGuess[]; ms: number }
  | { kind: 'error'; message: string };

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
}) {
  // Sonuç, ait olduğu fotoğraf ve dokunuşla birlikte tutulur: yeni bir yere dokunulunca önceki yerin önerileri bir an bile
  // görünmesin (o anda dokunan yanlış yemeği eklerdi)
  const [last, setLast] = useState<{ blob: Blob; spot?: Spot; state: State }>();
  const state: State = last && last.blob === blob && last.spot === spot ? last.state : { kind: 'loading' };

  useEffect(() => {
    let alive = true;
    const setState = (s: State) => setLast({ blob, spot, state: s });
    classifyPhoto(blob, spot)
      .then((r) => alive && setState({ kind: 'done', guesses: r.guesses, ms: r.ms }))
      .catch((e) => {
        console.warn(t('Görsel model hatası:'), e);
        if (!alive) return;
        setState({
          kind: 'error',
          message: navigator.onLine
            ? t('Fotoğraf incelenemedi. Yemeği aşağıdan arayarak ekleyebilirsiniz.')
            : t('Model henüz bu cihaza indirilmemiş; ilk kullanım için internet gerekir. Yemeği aşağıdan arayarak ekleyebilirsiniz.'),
        });
      });
    return () => {
      alive = false;
    };
  }, [blob, spot]);

  return (
    <div className="panel" style={{ marginTop: 12 }} aria-live="polite">
      <h3 style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <IconSparkle width={20} height={20} aria-hidden="true" />{' '}{spot ? t('Dokunduğunuz yerdeki olası yemekler') : t('Fotoğraftan olası yemekler')}</h3>
      {state.kind === 'loading' && (
        <p className="muted" style={{ marginTop: 6 }} aria-busy="true">{t('Fotoğraf bu cihazda inceleniyor…')}</p>
      )}
      {state.kind === 'error' && <p style={{ marginTop: 6 }}>{state.message}</p>}
      {state.kind === 'done' &&
        (state.guesses.length === 0 ? (
          <p style={{ marginTop: 6 }}>{spot ? t('Burada katalogdaki bir yemek tanınamadı. Başka bir yere dokunun ya da yemeği aşağıdan arayın.') : t('Fotoğrafta katalogdaki bir yemek tanınamadı. Yemeği aşağıdan arayarak ekleyin.')}</p>
        ) : (
          <>
            <div className="chips" style={{ marginTop: 10 }} role="group" aria-label={t('Olası yemekler')}>
              {state.guesses.map((g) => {
                const f = foods.get(g.id);
                if (!f) return null;
                return (
                  <button key={g.id} type="button" className="chip" aria-pressed={selected.has(g.id)} onClick={() => onToggle(f)}>
                    {selected.has(g.id) ? <IconCheck /> : <IconPlus />}
                    {f.name}
                  </button>
                );
              })}
            </div>
            <p className="note" style={{ marginTop: 10 }}>
              <IconInfo />
              <span>{t('Bunlar modelin tahminidir ve yanlış olabilir. Tabağınızda olanları seçin; tipik porsiyonla eklenir. Gramı ve eklenen yağ/sosu aşağıdan düzeltin.')}{' '}<a href={href('/ayarlar/gorsel')}>{t('Doğruluk ölçümü')}</a>
              </span>
            </p>
            <p className="muted small" style={{ marginTop: 6 }}>{t('İnceleme {0} sn sürdü.', fmt1(state.ms / 1000))}</p>
          </>
        ))}
      {state.kind !== 'error' &&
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
