import { t } from '../lib/i18n';
import { useState } from 'react';
import { addMonths, monthGrid } from '../lib/dates';
import { fmt0, fmtDateLong, fmtKcal, fmtMonth, weekdayNames } from '../lib/format';
import { href } from '../lib/router';
import { IconChevronLeft, IconChevronRight } from './Icons';

export interface CalendarDay {
  kcal: number;
  meals: number;
}

/**
 * Ay görünümü: her gün bir tabaktır. Öğün kaydı olan günün altında alınan enerji yazar, hedef varsa kenarındaki halka hedefin ne
 * kadarının dolduğunu gösterir. Hedef aşılınca halka yalnız dolu kalır; ayrıca işaretlenmez.
 */
export function MonthCalendar({ today, days, target }: { today: string; days: Map<string, CalendarDay>; target?: number }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const isCurrent = month >= today.slice(0, 7);
  const weekdays = weekdayNames();

  return (
    <section className="calendar panel" aria-labelledby="cal-h">
      <div className="calendar-head">
        <button type="button" className="icon-btn" aria-label={t('Önceki ay')} onClick={() => setMonth((m) => addMonths(m, -1))}>
          <IconChevronLeft />
        </button>
        <h2 id="cal-h" aria-live="polite">
          {fmtMonth(month)}
        </h2>
        <button type="button" className="icon-btn" aria-label={t('Sonraki ay')} disabled={isCurrent} onClick={() => setMonth((m) => addMonths(m, 1))}>
          <IconChevronRight />
        </button>
      </div>
      <table>
        <thead>
          <tr>
            {weekdays.map((w) => (
              <th key={w.long} scope="col" abbr={w.long}>
                {w.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month).map((week) => (
            <tr key={week.find(Boolean)}>
              {week.map((date, i) => {
                if (!date) return <td key={i} />;
                const d = days.get(date);
                const day = Number(date.slice(8));
                if (date > today) {
                  return (
                    <td key={date}>
                      <span className="cal-day future">
                        <span className="cal-plate">{day}</span>
                      </span>
                    </td>
                  );
                }
                const label = `${fmtDateLong(date)}, ${d?.meals ? fmtKcal(d.kcal) : t('öğün kaydı yok')}`;
                return (
                  <td key={date}>
                    <a className={d?.meals ? 'cal-day logged' : 'cal-day'} href={href(date === today ? '/' : `/gun/${date}`)} aria-label={label} aria-current={date === today ? 'date' : undefined}>
                      <span className="cal-plate">
                        {d?.meals && target ? (
                          <svg viewBox="0 0 40 40" aria-hidden="true">
                            <circle cx="20" cy="20" r="18.2" />
                            <circle className="fill" cx="20" cy="20" r="18.2" pathLength="100" strokeDasharray={`${Math.min(100, (d.kcal / target) * 100).toFixed(1)} 100`} />
                          </svg>
                        ) : null}
                        {day}
                      </span>
                      {d?.meals ? <small>{fmt0(d.kcal)}</small> : null}
                    </a>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">{target ? t('Alttaki sayı: kcal. Halka: günlük hedefin dolan kısmı.') : t('Alttaki sayı: kcal')}</p>
    </section>
  );
}
