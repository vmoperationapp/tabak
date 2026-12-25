import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../lib/db';
import { fmtDateLong, fmtG, fmtKcal, fmtKg, fmtMl } from '../lib/format';
import { dayNutrients } from '../lib/portions';
import { href } from '../lib/router';
import { useProfile, useTargets } from '../hooks/useData';
import { IconChart, IconChevronRight } from '../components/Icons';
import { MonthCalendar } from '../components/MonthCalendar';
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

  const calendarDays = useMemo(() => new Map(days.map((d) => [d.date, { kcal: d.n.kcal, meals: d.meals }])), [days]);
  const target = targets?.targets?.kcal;

  return (
    <>
      <header className="screen-head">
        <h1>{t('Geçmiş')}</h1>
      </header>
      {data === undefined ? (
        <p className="muted" aria-busy="true">{t('Yükleniyor…')}</p>
      ) : days.length === 0 ? (
        <div className="empty">
          <strong>{t('Henüz kayıt yok.')}</strong>
          <span>{t('Öğün, su veya kilo ekledikçe günleriniz burada listelenir.')}</span>
          <a className="btn btn-primary" href={href('/ekle')}>{t('Öğün ekle')}</a>
        </div>
      ) : (
        <>
          <a className="btn btn-secondary btn-block" style={{ marginBottom: 16 }} href={href('/rapor')}>
            <IconChart /> {t('Haftalık ve aylık rapor')}
          </a>
          <MonthCalendar today={today} days={calendarDays} />
          <h2 style={{ marginBottom: 6 }}>{t('Kayıtlı günler')}</h2>
          <p className="muted" style={{ marginBottom: 10 }}>{t('Bir güne dokunarak öğünlerini görün, düzenleyin ya da o güne yeni kayıt ekleyin.')}</p>
          <ul className="list">
            {days.slice(0, limit).map((d) => (
              <li key={d.date}>
                <a className="list-row" href={href(d.date === today ? '/' : `/gun/${d.date}`)}>
                  <span className="grow">
                    <span className="title" style={{ display: 'block' }}>
                      {d.date === today ? t('Bugün, {0}', fmtDateLong(d.date)) : fmtDateLong(d.date, d.date.slice(0, 4) !== today.slice(0, 4))}
                    </span>
                    <span className="sub num">
                      {d.meals > 0 ? t('P {0}, K {1}, Y {2}', fmtG(d.n.protein), fmtG(d.n.carb), fmtG(d.n.fat)) : t('Öğün yok')}
                      {d.water > 0 ? t('; su {0}', fmtMl(d.water)) : ''}
                      {d.weight ? `; ${fmtKg(d.weight)}` : ''}
                    </span>
                  </span>
                  <span className="end">
                    {fmtKcal(d.n.kcal)}
                    {target ? (
                      <span className="sub" style={{ display: 'block', fontWeight: 500 }}>{t('hedef {0}', fmtKcal(target))}</span>
                    ) : null}
                  </span>
                  <IconChevronRight className="chev" />
                </a>
              </li>
            ))}
          </ul>
          {days.length > limit && (
            <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 12 }} onClick={() => setLimit((l) => l + PAGE)}>{t('Daha eski günleri göster')}</button>
          )}
          {targets?.mode === 'auto' && (
            <p className="muted small" style={{ marginTop: 12 }}>{t('Hedef sütunu güncel profilinize göredir; geçmiş günlerin hedefleri saklanmaz.')}</p>
          )}
        </>
      )}
    </>
  );
}
