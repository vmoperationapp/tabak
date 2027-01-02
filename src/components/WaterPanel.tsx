import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../lib/db';
import { keepFocus } from '../lib/focus';
import { addWater, deleteWater } from '../lib/repo';
import { fmt0, fmtMl, parseDecimal } from '../lib/format';
import { DEFAULT_WATER_ML } from '../lib/nutrition';
import type { Profile } from '../lib/types';
import { useSave } from '../hooks/useSave';
import { href } from '../lib/router';
import { useToast } from './Toast';
import { Sheet } from './Sheet';
import { NumberField } from './Fields';
import { IconDrop, IconInfo, IconTrash } from './Icons';

const PRESETS = [100, 150, 250, 330, 750, 1000];
const GLASS_ML = 200;

/** 200 ml'lik bardaklar: içilen kadarı dolu. Hedefin tamamı sığmıyorsa bardaklar eşit paylara bölünür. */
function Glasses({ total, goal }: { total: number; goal: number }) {
  const count = Math.min(10, Math.max(4, Math.ceil(goal / GLASS_ML)));
  const each = goal / count;
  return (
    <div className="glasses" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const f = Math.min(1, Math.max(0, total / each - i));
        const y = 27 - 24 * f;
        const x = 2 + (3 * (y - 1)) / 27;
        return (
          <svg key={i} viewBox="0 0 24 29">
            {f > 0 && <path className="level" d={`M${x} ${y}H${24 - x}L19 28H5Z`} />}
            <path className="glass" d="M2 1L5 28H19L22 1" />
          </svg>
        );
      })}
    </div>
  );
}

export function WaterPanel({ date, profile }: { date: string; profile: Profile | null | undefined }) {
  const entries = useLiveQuery(() => db.water.where('date').equals(date).sortBy('createdAt'), [date]) ?? [];
  const toast = useToast();
  const save = useSave();
  const [busy, setBusy] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string>();

  const total = entries.reduce((s, e) => s + e.ml, 0);
  const settings = profile?.water;
  const goal = settings?.goalMl || DEFAULT_WATER_ML;
  const isDoctor = settings?.source === 'doctor';
  const isLimit = isDoctor && settings?.doctorKind === 'max';

  async function add(ml: number): Promise<boolean> {
    let id = '';
    const ok = await save(async () => {
      id = (await addWater(date, ml)).id;
    });
    if (ok) toast.show(t('{0} su eklendi.', fmtMl(ml)), { actionLabel: t('Geri al'), onAction: () => void save(() => deleteWater(id)) });
    return ok;
  }

  async function submitCustom() {
    if (busy) return;
    const v = parseDecimal(custom);
    if (!(v >= 10 && v <= 5000)) {
      // "2" ya da "1,5" yazan litreyi kastediyordur; 2 ml diye kaydedilmesin
      setError(v < 10 ? t('Miktarı mililitre yazın; 1 litre 1.000 ml’dir.') : t('10 ile 5.000 ml arasında bir miktar girin.'));
      return;
    }
    setBusy(true);
    const ok = await add(Math.round(v));
    setBusy(false);
    if (!ok) return;
    setCustomOpen(false);
    setCustom('');
    setError(undefined);
  }

  let goalText: string;
  if (isLimit) goalText = t('Hekim sınırı: en fazla {0}', fmtMl(goal));
  else if (isDoctor) goalText = t('Hekim hedefi: en az {0}', fmtMl(goal));
  else goalText = t('/ {0}', fmtMl(goal));

  return (
    <section className="section water" aria-labelledby="water-h">
      <div className="panel">
        <div className="water-head">
          <h2 id="water-h">{t('Su')}</h2>
          <p className="num">
            <strong>{fmtMl(total)}</strong> <span className="muted">{goalText}</span>
          </p>
        </div>
        <Glasses total={total} goal={goal} />
        {isLimit && total > goal && (
          <p className="note warn" style={{ marginTop: 10 }}>
            <IconInfo />
            <span>{t('Hekiminizin belirlediği sınırın {0} üzerindesiniz.', fmtMl(total - goal))}</span>
          </p>
        )}
        {isLimit && total <= goal && <p className="muted small" style={{ marginTop: 6 }}>{t('Sınıra kalan: {0}', fmtMl(goal - total))}</p>}

        <div className="water-buttons">
          <button type="button" className="btn" onClick={() => add(200)}>{t('+200 ml')}</button>
          <button type="button" className="btn" onClick={() => add(500)}>{t('+500 ml')}</button>
          <button type="button" className="btn" onClick={() => setCustomOpen(true)}>{t('Başka')}</button>
        </div>

        {entries.length > 0 && (
          <details className="explain">
            <summary>{t('Bu günün su kayıtları ({0})', entries.length)}</summary>
            <ul className="list" style={{ marginTop: 6 }}>
              {entries.map((e) => (
                <li key={e.id}>
                  <div className="list-row">
                    <IconDrop width={20} height={20} style={{ color: 'var(--water)' }} aria-hidden="true" />
                    <span className="grow num">
                      {e.time}, {fmtMl(e.ml)}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('{0} saatindeki {1} ml su kaydını sil', e.time, fmt0(e.ml))}
                      onClick={async (ev) => {
                        keepFocus(ev.currentTarget);
                        if (await save(() => deleteWater(e.id))) toast.show(t('Su kaydı silindi.'), { actionLabel: t('Geri al'), onAction: () => void save(() => db.water.put(e)) });
                      }}
                    >
                      <IconTrash />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <Sheet
        open={customOpen}
        title={t('Su miktarı')}
        onClose={() => {
          setCustomOpen(false);
          setError(undefined);
        }}
        footer={
          <button type="button" className="btn btn-primary" onClick={submitCustom} disabled={busy}>{t('Suyu ekle')}</button>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCustom();
          }}
        >
          <NumberField name="water-ml" label={t('Miktar')} unit="ml" value={custom} onChange={(v) => { setCustom(v); setError(undefined); }} inputMode="numeric" placeholder={t('ör. 300…')} error={error} />
          <div className="chips" style={{ marginTop: 12 }} role="group" aria-label={t('Hazır miktarlar')}>
            {PRESETS.map((p) => (
              <button key={p} type="button" className="chip" onClick={() => { setCustom(String(p)); setError(undefined); }}>
                {fmtMl(p)}
              </button>
            ))}
          </div>
          <p style={{ marginTop: 14 }}>
            <a href={href('/ayarlar/su')}>{t('Günlük hedefi değiştir')}</a>
          </p>
        </form>
      </Sheet>
    </section>
  );
}
