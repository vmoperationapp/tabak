import { t } from '../lib/i18n';
import { useMemo, useState } from 'react';
import type { Food, MealItem } from '../lib/types';
import { itemName } from '../data/foodNames';
import { fmtKcal } from '../lib/format';
import { searchFoods } from '../lib/search';
import { useProfile } from '../hooks/useData';
import { Dish } from './Dish';
import { FieldError } from './Fields';
import { FitNote } from './FitNote';
import { IconSearch } from './Icons';
import { Sheet } from './Sheet';

/** Kalemin yemeğini düzeltme: olası öteki yemekler, listede arama ya da adı elle yazma */
export function SwapSheet({
  item,
  alternatives,
  pool,
  onSwap,
  onRename,
  onClose,
}: {
  item: MealItem | null;
  /** Fotoğraftan gelen öteki olasılıklar */
  alternatives: Food[];
  pool: Food[];
  onSwap: (food: Food) => void;
  onRename: (name: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!item} title={t('Bu hangi yemek?')} onClose={onClose}>
      {item && <SwapForm key={item.uid} item={item} alternatives={alternatives} pool={pool} onSwap={onSwap} onRename={onRename} />}
    </Sheet>
  );
}

function SwapForm({ item, alternatives, pool, onSwap, onRename }: { item: MealItem; alternatives: Food[]; pool: Food[]; onSwap: (food: Food) => void; onRename: (name: string) => void }) {
  const profile = useProfile();
  const [q, setQ] = useState('');
  const [name, setName] = useState(itemName(item));
  const [error, setError] = useState<string>();
  const results = useMemo(() => (q.trim() ? searchFoods(q, pool, 6) : []), [q, pool]);

  return (
    <>
      {alternatives.length > 0 && (
        <div className="chips" role="group" aria-label={t('Olası öteki yemekler')} style={{ marginBottom: 18 }}>
          {alternatives.map((f) => (
            <button key={f.id} type="button" className="chip" onClick={() => onSwap(f)}>
              <span>
                {f.name}
                <FitNote food={f} profile={profile} />
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="field">
        <label htmlFor="swap-search">{t('Doğru yemeği arayın')}</label>
        <div className="input-unit">
          <input id="swap-search" name="swap-search" type="search" autoComplete="off" autoCorrect="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Yemek ara: mercimek, pilav…')} />
          <span className="unit" aria-hidden="true">
            <IconSearch width={20} height={20} />
          </span>
        </div>
      </div>
      {results.length > 0 && (
        <ul className="list" style={{ marginTop: 6 }}>
          {results.map((f) => (
            <li key={f.id}>
              <button type="button" className="list-row" onClick={() => onSwap(f)}>
                <Dish id={f.id} name={f.name} d={44} />
                <span className="grow">
                  <span className="title">{f.name}</span>
                  <FitNote food={f} profile={profile} />
                </span>
                <span className="sub num">{t('100 g: {0}', fmtKcal(f.per100.kcal))}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="rename"
        onSubmit={(e) => {
          e.preventDefault();
          const v = name.trim();
          if (v.length < 2) setError(t('En az iki harfli bir ad yazın.'));
          else onRename(v);
        }}
      >
        <div className="inline-form">
          <div className="field">
            <label htmlFor="swap-name">{t('Ya da adını yazın')}</label>
            <input
              id="swap-name"
              name="swap-name"
              type="text"
              autoComplete="off"
              maxLength={100}
              value={name}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'swap-err' : 'swap-hint'}
              onChange={(e) => {
                setName(e.target.value);
                setError(undefined);
              }}
            />
          </div>
          <button type="submit" className="btn btn-secondary" disabled={name.trim() === itemName(item)}>{t('Adı kaydet')}</button>
        </div>
        <FieldError id="swap-err">{error}</FieldError>
        <p className="hint" id="swap-hint" style={{ marginTop: 8 }}>{t('Kalori aynı kalır; alerjen bilgisi taşınmaz.')}</p>
      </form>
    </>
  );
}
