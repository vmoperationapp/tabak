import { t } from '../lib/i18n';
import { fmt0, fmtDateLong, fmtDateShort, fmtKcal, weekdayNames } from '../lib/format';
import type { ReportDay } from '../lib/report';

const W = 340;
const H = 190;
const PAD = { l: 40, r: 6, t: 14, b: 26 };

/** Üst köşeleri yuvarlak, tabanı düz çubuk */
const column = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(4, w / 3, h);
  return `M${x} ${y + h}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y + h}Z`;
};

/** Günlük enerji çubukları; hedef kesikli çizgidir. Kayıtsız gün boş bırakılır, sıfır gibi çizilmez. */
export function DayBars({ days, target }: { days: ReportDay[]; target?: number }) {
  const max = Math.max(target ?? 0, ...days.map((d) => d.n.kcal), 500) * 1.08;
  const step = [250, 500, 1000, 2000].find((s) => max / s <= 5) ?? 5000;
  const ticks = Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);
  const slot = (W - PAD.l - PAD.r) / days.length;
  const bar = Math.min(22, slot * 0.66);
  const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
  const names = weekdayNames();
  const logged = days.filter((d) => d.logged);
  const label = t(
    'Günlük enerji grafiği, {0} ile {1} arası. {2} günde kayıt var{3}.',
    fmtDateShort(days[0].date),
    fmtDateShort(days[days.length - 1].date),
    logged.length,
    target ? t(', günlük hedef {0}', fmtKcal(target)) : '',
  );
  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <g className="grid">
          {ticks.map((v) => (
            <line key={v} x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
          ))}
        </g>
        <g className="axis">
          {ticks.map((v) => (
            <text key={v} x={PAD.l - 6} y={y(v) + 4} textAnchor="end">
              {fmt0(v)}
            </text>
          ))}
          {days.map((d, i) => {
            const show = days.length <= 7 || i === 0 || (i + 1) % 5 === 0;
            return (
              show && (
                <text key={d.date} x={PAD.l + slot * (i + 0.5)} y={H - 8} textAnchor="middle">
                  {days.length <= 7 ? names[i].short : i + 1}
                </text>
              )
            );
          })}
        </g>
        <g className="bars">
          {days.map((d, i) =>
            d.logged ? (
              <path key={d.date} d={column(PAD.l + slot * (i + 0.5) - bar / 2, y(d.n.kcal), bar, Math.max(1, y(0) - y(d.n.kcal)))}>
                <title>{`${fmtDateLong(d.date)}: ${fmtKcal(d.n.kcal)}`}</title>
              </path>
            ) : null,
          )}
        </g>
        {target ? <line className="target" x1={PAD.l} x2={W - PAD.r} y1={y(target)} y2={y(target)} /> : null}
      </svg>
      {target ? (
        <figcaption className="legend">
          <span>
            <span className="sw-bar" aria-hidden="true" /> {t('Alınan enerji')}
          </span>
          <span>
            <span className="sw-dash" aria-hidden="true" /> {t('Güncel hedef {0}', fmtKcal(target))}
          </span>
        </figcaption>
      ) : null}
    </figure>
  );
}
