import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../lib/db';
import { addWater, deleteWater } from '../lib/repo';
import { fmt0, fmtMl, parseDecimal } from '../lib/format';
import { DEFAULT_WATER_ML } from '../lib/nutrition';
import type { Profile } from '../lib/types';
import { href } from '../lib/router';
import { useToast } from './Toast';
import { Sheet } from './Sheet';
import { NumberField } from './Fields';
import { IconDrop, IconInfo, IconTrash } from './Icons';

const PRESETS = [100, 150, 250, 330, 750, 1000];

export function WaterPanel({ date, profile }: { date: string; profile: Profile | null | undefined }) {
  const entries = useLiveQuery(() => db.water.where('date').equals(date).sortBy('createdAt'), [date]) ?? [];
  const toast = useToast();
  const [customOpen, setCustomOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string>();

  const total = entries.reduce((s, e) => s + e.ml, 0);
  const settings = profile?.water;
  const goal = settings?.goalMl || DEFAULT_WATER_ML;
  const isDoctor = settings?.source === 'doctor';
  const isLimit = isDoctor && settings?.doctorKind === 'max';
  const pct = Math.min(100, (total / goal) * 100);

  async function add(ml: number) {
    const e = await addWater(date, ml);
    toast.show(t('{0} su eklendi.', fmtMl(ml)), {
      actionLabel: t('Geri al'),
      onAction: () => void deleteWater(e.id),
    });
  }

  async function submitCustom() {
    const v = parseDecimal(custom);
    if (!(Math.round(v) >= 1 && v <= 5000)) {
      setError(t('1 ile 5.000 ml arasında bir miktar girin.'));
      return;
    }
    await add(Math.round(v));
    setCustomOpen(false);
    setCustom('');
    setError(undefined);
  }

  let goalText: string;
  if (isLimit) goalText = t('Hekim sınırı: en fazla {0}', fmtMl(goal));
  else if (isDoctor) goalText = t('Hekim hedefi: en az {0}', fmtMl(goal));
  else goalText = t('Hedef {0}', fmtMl(goal));

  return (
    <section className="section water" aria-labelledby="water-h">
      <div className="section-head">
        <h2 id="water-h">{t('Su')}</h2>
        <a className="meta" href={href('/ayarlar/su')}>{t('Hedefi değiştir')}</a>
      </div>
      <div className="panel">
        <p>
          <strong className="num" style={{ fontSize: '1.35rem' }}>
            {fmtMl(total)}
          </strong>{' '}
          <span className="muted">{goalText}</span>
        </p>
        <div className="bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${(pct) / 100})` }} />
        </div>
        {isLimit && total > goal && (
          <p className="note warn" style={{ marginTop: 10 }}>
            <IconInfo />
            <span>{t('Hekiminizin belirlediği sınırın {0} üzerindesiniz.', fmtMl(total - goal))}</span>
          </p>
        )}
        {isLimit && total <= goal && <p className="muted small" style={{ marginTop: 6 }}>{t('Sınıra kalan: {0}', fmtMl(goal - total))}</p>}
        {!isLimit && total < goal && <p className="muted small" style={{ marginTop: 6 }}>{t('Hedefe kalan: {0}', fmtMl(goal - total))}</p>}
        {!isLimit && total >= goal && <p className="muted small" style={{ marginTop: 6 }}>{t('Günlük hedefe ulaştınız.')}</p>}

        <div className="water-buttons">
          <button type="button" className="btn" onClick={() => add(200)}>
            <span>{t('+200 ml')}</span>
            <small>{t('Su bardağı')}</small>
          </button>
          <button type="button" className="btn" onClick={() => add(500)}>
            <span>{t('+500 ml')}</span>
            <small>{t('Küçük şişe')}</small>
          </button>
          <button type="button" className="btn" onClick={() => setCustomOpen(true)}>
            <span>{t('Başka')}</span>
            <small>{t('Miktar gir')}</small>
          </button>
        </div>

        {entries.length > 0 && (
          <details className="explain">
            <summary>{t('Bu günün su kayıtları ({0})', entries.length)}</summary>
            <ul className="list" style={{ marginTop: 6 }}>
              {entries.map((e) => (
                <li key={e.id}>
                  <div className="list-row">
                    <IconDrop width={20} height={20} style={{ color: 'var(--firuze)' }} aria-hidden="true" />
                    <span className="grow num">
                      {e.time}, {fmtMl(e.ml)}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('{0} saatindeki {1} ml su kaydını sil', e.time, fmt0(e.ml))}
                      onClick={async () => {
                        await deleteWater(e.id);
                        toast.show(t('Su kaydı silindi.'), { actionLabel: t('Geri al'), onAction: () => void db.water.add(e) });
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
          <button type="button" className="btn btn-primary" onClick={submitCustom}>{t('Suyu ekle')}</button>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitCustom();
          }}
        >
          <NumberField name="water-ml" label={t('Miktar')} unit="ml" value={custom} onChange={setCustom} inputMode="numeric" placeholder={t('ör. 300…')} error={error} />
          <div className="chips" style={{ marginTop: 12 }} role="group" aria-label={t('Hazır miktarlar')}>
            {PRESETS.map((p) => (
              <button key={p} type="button" className="chip" onClick={() => setCustom(String(p))}>
                {fmtMl(p)}
              </button>
            ))}
          </div>
        </form>
      </Sheet>
    </section>
  );
}
