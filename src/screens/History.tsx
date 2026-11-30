import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../lib/db';
import { fmtDateLong, fmtG, fmtKcal, fmtKg, fmtMl } from '../lib/format';
import { dayNutrients } from '../lib/portions';
import { href } from '../lib/router';
import { useProfile, useTargets } from '../hooks/useData';
import { IconChevronRight } from '../components/Icons';
import type { Meal, Nutrients } from '../lib/types';

interface DayRow {
  date: string;
  n: Nutrients;
  meals: number;
  water: number;
  weight?: number;
}

const PAGE = 30;

export function HistoryScreen({ today }: { today: string }) {
  const profile = useProfile();
  const targets = useTargets(profile);
  const [limit, setLimit] = useState(PAGE);

  const data = useLiveQuery(async () => {
    const [meals, water, weights] = await Promise.all([db.meals.toArray(), db.water.toArray(), db.weights.toArray()]);
    return { meals, water, weights };
  }, []);

  const days = useMemo<DayRow[]>(() => {
    if (!data) return [];
    const byDate = new Map<string, { meals: Meal[]; water: number; weight?: number }>();
    const get = (d: string) => {
      let v = byDate.get(d);
      if (!v) byDate.set(d, (v = { meals: [], water: 0 }));
      return v;
    };
    for (const m of data.meals) get(m.date).meals.push(m);
    for (const w of data.water) get(w.date).water += w.ml;
    for (const w of data.weights) get(w.date).weight = w.kg;
    return [...byDate.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, v]) => ({ date, n: dayNutrients(v.meals), meals: v.meals.length, water: v.water, weight: v.weight }));
  }, [data]);

  const target = targets?.targets?.kcal;

  return (
    <>
      <header className="screen-head">
        <h1>Geçmiş</h1>
      </header>
      {data === undefined ? (
        <p className="muted" aria-busy="true">
          Yükleniyor…
        </p>
      ) : days.length === 0 ? (
        <div className="empty">
          <strong>Henüz kayıt yok.</strong>
          <span>Öğün, su veya kilo ekledikçe günleriniz burada listelenir.</span>
          <a className="btn btn-primary" href={href('/ekle')}>
            Öğün ekle
          </a>
        </div>
      ) : (
        <>
          <p className="muted" style={{ marginBottom: 10 }}>
            Bir güne dokunarak öğünlerini görün, düzenleyin ya da o güne yeni kayıt ekleyin.
          </p>
          <ul className="list">
            {days.slice(0, limit).map((d) => (
              <li key={d.date}>
                <a className="list-row" href={href(d.date === today ? '/' : `/gun/${d.date}`)}>
                  <span className="grow">
                    <span className="title" style={{ display: 'block' }}>
                      {d.date === today ? `Bugün, ${fmtDateLong(d.date)}` : fmtDateLong(d.date, d.date.slice(0, 4) !== today.slice(0, 4))}
                    </span>
                    <span className="sub num">
                      {d.meals > 0 ? `P ${fmtG(d.n.protein)}, K ${fmtG(d.n.carb)}, Y ${fmtG(d.n.fat)}` : 'Öğün yok'}
                      {d.water > 0 ? `; su ${fmtMl(d.water)}` : ''}
                      {d.weight ? `; ${fmtKg(d.weight)}` : ''}
                    </span>
                  </span>
                  <span className="end">
                    {fmtKcal(d.n.kcal)}
                    {target ? (
                      <span className="sub" style={{ display: 'block', fontWeight: 500 }}>
                        hedef {fmtKcal(target)}
                      </span>
                    ) : null}
                  </span>
                  <IconChevronRight className="chev" />
                </a>
              </li>
            ))}
          </ul>
          {days.length > limit && (
            <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 12 }} onClick={() => setLimit((l) => l + PAGE)}>
              Daha eski günleri göster
            </button>
          )}
          {targets?.mode === 'auto' && (
            <p className="muted small" style={{ marginTop: 12 }}>
              Hedef sütunu güncel profilinize göredir; geçmiş günlerin hedefleri saklanmaz.
            </p>
          )}
        </>
      )}
    </>
  );
}
