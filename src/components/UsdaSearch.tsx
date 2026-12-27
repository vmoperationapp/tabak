import { useMemo, useState, type ReactNode } from 'react';
import { logError } from '../lib/errorLog';
import { fnddsFood, loadFndds, searchFndds, type FnddsIndex } from '../lib/fndds';
import { t } from '../lib/i18n';
import type { Food } from '../lib/types';
import { IconSearch } from './Icons';

/** Katalogda bulunmayanlar için USDA'nın bütün yemek listesi. Liste uygulamayla gelir; arama cihazda yapılır. */
export function UsdaSearch({ query, render, hide }: { query: string; render: (f: Food) => ReactNode; hide: (f: Food) => boolean }) {
  const [index, setIndex] = useState<FnddsIndex>();
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const found = useMemo(() => (index ? searchFndds(query, index).map(fnddsFood) : []), [index, query]);

  async function open() {
    setState('loading');
    try {
      setIndex(await loadFndds());
      setState('idle');
    } catch (e) {
      void logError(e);
      setState('error');
    }
  }

  if (!index)
    return (
      <div style={{ marginTop: 10 }}>
        <button type="button" className="btn btn-secondary btn-block" onClick={() => void open()} disabled={state === 'loading'}>
          <IconSearch />{' '}{state === 'loading' ? t('USDA listesi açılıyor…') : t('USDA listesinde de ara (adları İngilizce)')}
        </button>
        {state === 'error' && <p className="hint" role="alert" style={{ marginTop: 6 }}>{t('Liste açılamadı. İnternete bağlanıp yeniden deneyin.')}</p>}
      </div>
    );
  const rows = found.filter((f) => !hide(f));
  return (
    <section style={{ marginTop: 16 }} aria-labelledby="usda-h">
      <h3 id="usda-h">{t('USDA listesi')}</h3>
      {rows.length ? (
        <ul className="list search-results" aria-label={t('USDA arama sonuçları')} style={{ marginTop: 6 }}>
          {rows.map((f) => (
            <li key={f.id}>{render(f)}</li>
          ))}
        </ul>
      ) : (
        <p className="muted" style={{ marginTop: 6 }}>{t('Bulunamadı. Tek kelime ya da İngilizcesini deneyin.')}</p>
      )}
    </section>
  );
}
