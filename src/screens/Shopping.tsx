import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { AISLE_LABELS, AISLE_ORDER } from '../data/ingredientFoods';
import { INGREDIENT_BY_ID, type Aisle } from '../data/ingredients';
import { db } from '../lib/db';
import { keepFocus } from '../lib/focus';
import { fmt0, fmt1 } from '../lib/format';
import { newId } from '../lib/ids';
import { shoppingName } from '../lib/plan';
import { normalizeTr } from '../lib/search';
import type { ShoppingItem } from '../lib/types';
import { href } from '../lib/router';
import { useProfile } from '../hooks/useData';
import { useSave } from '../hooks/useSave';
import { BackHead } from '../components/BackHead';
import { useToast } from '../components/Toast';
import { IconCalendar, IconPlus, IconTrash, IconUpload } from '../components/Icons';

/** "≈ 3 adet (360 g)", "1,2 kg", "250 g" */
export function shoppingAmount(s: Pick<ShoppingItem, 'id' | 'grams'>): string {
  if (!s.grams) return '';
  const piece = INGREDIENT_BY_ID.get(s.id.replace(/^plan:/, ''))?.piece;
  const weight = s.grams >= 1000 ? `${fmt1(s.grams / 1000)} kg` : `${fmt0(s.grams)} g`;
  return piece ? t('≈ {0} adet ({1})', fmt0(Math.max(1, Math.ceil(s.grams / piece - 0.1))), weight) : weight;
}

export function ShoppingScreen() {
  const toast = useToast();
  const profile = useProfile();
  const list = useLiveQuery(() => db.shopping.toArray(), []);
  const [text, setText] = useState('');
  const save = useSave();
  const [busy, setBusy] = useState(false);
  const [hideDone, setHideDone] = useState(false);

  if (list === undefined) return <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>;

  const pantry = (profile?.pantry ?? []).map(normalizeTr).filter((p) => p.length >= 2);
  const atHome = (name: string) => {
    const words = normalizeTr(name).split(' ');
    return pantry.some((p) => words.some((w) => w === p || (p.length >= 4 && w.startsWith(p))));
  };
  const name = (s: ShoppingItem) => shoppingName(s.id, s.name);
  const groups = AISLE_ORDER.map((a) => ({ aisle: a, items: list.filter((s) => (AISLE_LABELS[s.aisle as Aisle] ? s.aisle : 'diger') === a).sort((x, y) => Number(x.done) - Number(y.done) || name(x).localeCompare(name(y), 'tr')) })).filter((g) => g.items.length);
  const left = list.filter((s) => !s.done).length;

  async function add() {
    const names = text.split(/[;\n]|(?<!\d),|,(?!\d)/)
      .map((s) => s.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '').trim().slice(0, 100)).filter(Boolean);
    if (!names.length || busy) return;
    const now = Date.now();
    setBusy(true);
    const rows = names.map((n, i) => ({ id: newId(), name: n, aisle: 'diger', source: 'manual' as const, done: false, createdAt: now + i }));
    const ok = await save(() => db.transaction('rw', db.shopping, () => db.shopping.bulkAdd(rows)));
    setBusy(false);
    if (!ok) return;
    setText('');
    if (rows.length > 1) toast.show(t('{0} kalem eklendi.', rows.length), {
      actionLabel: t('Geri al'),
      onAction: () => void save(() => db.shopping.bulkDelete(rows.map((r) => r.id))),
    });
  }

  async function removeWhere(rows: ShoppingItem[], message: string) {
    if (!(await save(() => db.shopping.bulkDelete(rows.map((r) => r.id))))) return;
    toast.show(message, { actionLabel: t('Geri al'), onAction: () => void save(() => db.shopping.bulkPut(rows)) });
  }

  async function share() {
    const body = groups
      .map((g) => [`${AISLE_LABELS[g.aisle]}:`, ...g.items.filter((s) => !s.done).map((s) => `- ${name(s)}${s.grams ? ` ${shoppingAmount(s)}` : ''}`)])
      .filter((l) => l.length > 1)
      .map((l) => l.join('\n'))
      .join('\n\n');
    try {
      if (navigator.share) await navigator.share({ title: t('Alışveriş listesi'), text: body });
      else {
        await navigator.clipboard.writeText(body);
        toast.show(t('Liste panoya kopyalandı.'));
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') toast.show(t('Liste paylaşılamadı.'));
    }
  }

  return (
    <>
      <BackHead to="/" toLabel={t('Bugün')} title={t('Alışveriş listesi')} />
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <div className="field">
          <label htmlFor="shop-input">{t('Listeye ekle')}</label>
          <textarea id="shop-input" name="shopping" rows={Math.min(5, text.split('\n').length)} style={{ minHeight: 54 }}
            autoComplete="off" readOnly={busy} value={text} placeholder={t('ör. peçete, süt…')}
            onChange={(e) => setText(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-secondary" disabled={busy}>
          <IconPlus /> {t('Ekle')}
        </button>
      </form>

      {list.length === 0 ? (
        <div className="empty" style={{ marginTop: 18 }}>
          <strong>{t('Listeniz boş.')}</strong>
          <span>{t('Malzemeleri haftalık plandan aktarabilirsiniz.')}</span>
          <a className="btn btn-primary" href={href('/plan')}>
            <IconCalendar /> {t('Haftalık plana git')}
          </a>
        </div>
      ) : (
        <>
          <p className="muted" style={{ marginTop: 14 }} role="status">{left ? t('{0} kalem kaldı.', left) : t('Hepsi alındı.')}</p>
          {left < list.length && (
            <label className="choice">
              <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
              {t('Alınanları gizle')}
            </label>
          )}
          {groups.map((g) => hideDone ? { ...g, items: g.items.filter((s) => !s.done) } : g)
            .filter((g) => g.items.length > 0).map((g) => (
            <section key={g.aisle} className="section aisle" aria-labelledby={`a-${g.aisle}`}>
              <h2 id={`a-${g.aisle}`} className="h3">{AISLE_LABELS[g.aisle]}</h2>
              <ul className="list">
                {g.items.map((s) => (
                  <li key={s.id} className="list-row check-row">
                    <label className="grow">
                      <input type="checkbox" checked={s.done} onChange={(e) => {
                        const done = e.target.checked;
                        void save(() => db.shopping.update(s.id, { done }));
                      }} />
                      <span>
                        <span className={s.done ? 'title done' : 'title'}>{name(s)}</span>
                        {s.grams ? <span className="sub num" style={{ display: 'block' }}>{shoppingAmount(s)}</span> : null}
                      </span>
                      {!s.done && atHome(name(s)) && <span className="pill">{t('Evde var')}</span>}
                    </label>
                    <button type="button" className="icon-btn" aria-label={t('{0} kalemini sil', name(s))} onClick={(e) => {
                      keepFocus(e.currentTarget, '.aisle li');
                      void removeWhere([s], t('{0} silindi.', name(s)));
                    }}>
                      <IconTrash />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <div className="stack" style={{ marginTop: 22 }}>
            {left > 0 && (
              <button type="button" className="btn btn-secondary btn-block" onClick={share}>
                <IconUpload /> {t('Listeyi paylaş')}
              </button>
            )}
            {left < list.length && (
              <button type="button" className="btn btn-secondary btn-block" onClick={() => void removeWhere(list.filter((s) => s.done), t('Alınanlar silindi.'))}>
                {t('Alınanları sil')}
              </button>
            )}
            <button type="button" className="btn btn-danger-quiet btn-block" onClick={() => void removeWhere(list, t('Liste temizlendi.'))}>
              <IconTrash /> {t('Listeyi temizle')}
            </button>
          </div>
        </>
      )}
    </>
  );
}
