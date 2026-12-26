import { t } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import type { Food } from '../lib/types';
import type { VisionGuess } from '../lib/visionScore';
import type { Part } from '../lib/visionParts';
import { classifyPhoto } from '../lib/vision';
import type { Spot } from '../lib/visionCrop';
import { fmt1 } from '../lib/format';
import { href } from '../lib/router';
import { IconCheck, IconInfo, IconPlus, IconSparkle } from './Icons';

type State =
  | { kind: 'loading' }
  | { kind: 'done'; guesses: VisionGuess[]; parts: Part[]; ms: number }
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

  const chip = (id: string, mark?: number) => {
    const f = foods.get(id);
    return (
      f && (
        <button key={id} type="button" className="chip" aria-pressed={selected.has(id)} onClick={() => onToggle(f)}>
          {mark && <span className="part-no" aria-hidden="true">{mark}</span>}
          {selected.has(id) ? <IconCheck /> : <IconPlus />}
          {f.name}
        </button>
      )
    );
  };

  useEffect(() => {
    let alive = true;
    const setState = (s: State) => setLast({ blob, spot, state: s });
    classifyPhoto(blob, spot)
      .then((r) => {
        if (!alive) return;
        // Tek yiyecek görülüyorsa bütün fotoğrafın önerileri yeterli
        const parts = r.parts.length > 1 ? r.parts : [];
        setState({ kind: 'done', guesses: r.guesses.filter((g) => !parts.some((p) => p.id === g.id)), parts, ms: r.ms });
        if (!spot) report.current(blob, parts);
      })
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
        (state.guesses.length + state.parts.length === 0 ? (
          <p style={{ marginTop: 6 }}>{spot ? t('Burada katalogdaki bir yemek tanınamadı. Başka bir yere dokunun ya da yemeği aşağıdan arayın.') : t('Fotoğrafta katalogdaki bir yemek tanınamadı. Yemeği aşağıdan arayarak ekleyin.')}</p>
        ) : (
          <>
            {state.parts.length > 0 && (
              <>
                <p style={{ marginTop: 8 }}>{t('Tabakta ayrı ayrı görünenler (numaralar fotoğraftaki yeri gösterir):')}</p>
                <div className="chips" style={{ marginTop: 8 }} role="group" aria-label={t('Tabakta ayrı ayrı görünenler')}>
                  {state.parts.map((p, i) => chip(p.id, i + 1))}
                </div>
                {state.guesses.length > 0 && <p style={{ marginTop: 12 }}>{t('Bütün fotoğrafa göre:')}</p>}
              </>
            )}
            {state.guesses.length > 0 && (
              <div className="chips" style={{ marginTop: state.parts.length ? 8 : 10 }} role="group" aria-label={t('Olası yemekler')}>
                {state.guesses.map((g) => chip(g.id))}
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
