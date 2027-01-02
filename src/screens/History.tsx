import { t } from '../lib/i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '../lib/db';
import { itemName } from '../data/foodNames';
import { normalizeTr } from '../lib/search';
import { fmtDateLong, fmtG, fmtKcal, fmtKg, fmtMl } from '../lib/format';
import { dayNutrients } from '../lib/portions';
import { href } from '../lib/router';
import { IconChart, IconChevronRight, IconDrop, IconScale } from '../components/Icons';
import { DishStack } from '../components/Dish';
import { useProfile, useTargets } from '../hooks/useData';
import { MonthCalendar } from '../components/MonthCalendar';
import type { Meal, MealItem, Nutrients } from '../lib/types';

interface DayRow {
  date: string;
  n: Nutrients;
  meals: number;
  items: MealItem[];
  water: number;
  weight?: number;
}

const PAGE = 30;

export function HistoryScreen({ today }: { today: string }) {
  const [limit, setLimit] = useState(PAGE);
  const [query, setQuery] = useState('');
  const targets = useTargets(useProfile());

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
      .map(([date, v]) => ({ date, n: dayNutrients(v.meals), meals: v.meals.length, items: v.meals.flatMap((m) => m.items), water: v.water, weight: v.weight }));
  }, [data]);

  const calendarDays = useMemo(() => new Map(days.map((d) => [d.date, { kcal: d.n.kcal, meals: d.meals }])), [days]);
  const term = normalizeTr(query);
  const results = useMemo(() => {
    if (!term) return days.map(day => ({ day, matches: [] as string[] }));
    const words = term.split(' ');
    return days.flatMap(day => {
      const matches = [...new Set(day.items.filter(item => {
        const key = normalizeTr(itemName(item) + ' ' + item.name);
        return words.every(word => key.includes(word));
      }).map(itemName))];
      return matches.length ? [{ day, matches }] : [];
    });
  }, [days, term]);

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
          <a className="btn btn-primary" href={href('/ekle')}>{t('Öğün ekle')}</a>
        </div>
      ) : (
        <>
          <MonthCalendar today={today} days={calendarDays} target={targets?.targets?.kcal} />
          <a className="panel list-row link-card" href={href('/rapor')}>
            <span className="row-icon">
              <IconChart />
            </span>
            <span className="grow title">{t('Haftalık ve aylık rapor')}</span>
            <IconChevronRight className="chev" />
          </a>
          <h2 style={{ margin: '40px 0 14px' }}>{t('Kayıtlı günler')}</h2>
          <div className="field">
            <label htmlFor="history-food">{t('Geçmişte yemek ara')}</label>
            <input id="history-food" type="search" value={query} autoComplete="off"
              onChange={e => { setQuery(e.target.value); setLimit(PAGE); }} />
          </div>
          {term && <p role="status" className="muted" style={{ marginTop: 10 }}>{results.length
            ? t('{0} günde bulundu.', results.length) : t('Bu yemek geçmişte bulunamadı.')}</p>}
          <ul className="list" style={{ marginTop: 14 }}>
            {results.slice(0, limit).map(({ day: d, matches }) => (
              <li key={d.date}>
                <a className="list-row day-row" href={href(d.date === today ? '/' : `/gun/${d.date}`)}>
                  {d.items.length > 0 ? (
                    <DishStack items={d.items} d={44} max={2} />
                  ) : (
                    <span className="row-icon">{d.water > 0 ? <IconDrop /> : <IconScale />}</span>
                  )}
                  <span className="grow">
                    <span className="top">
                      <span className="title">{d.date === today ? t('Bugün, {0}', fmtDateLong(d.date)) : fmtDateLong(d.date, d.date.slice(0, 4) !== today.slice(0, 4))}</span>
                      {d.meals > 0 && <span className="end">{fmtKcal(d.n.kcal)}</span>}
                    </span>
                    {matches.length > 0 && <span className="sub">{matches.join(', ')}</span>}
                    <span className="sub num">
                      {d.meals > 0 ? t('P {0}, K {1}, Y {2}', fmtG(d.n.protein), fmtG(d.n.carb), fmtG(d.n.fat)) : t('Öğün yok')}
                      {d.water > 0 ? t('; su {0}', fmtMl(d.water)) : ''}
                      {d.weight ? `; ${fmtKg(d.weight)}` : ''}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {results.length > limit && (
            <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 12 }} onClick={() => setLimit((l) => l + PAGE)}>{t('Daha eski günleri göster')}</button>
          )}
        </>
      )}
    </>
  );
}
