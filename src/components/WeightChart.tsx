import { t } from '../lib/i18n';
import { daysBetween } from '../lib/dates';
import { fmt1, fmtDateShort, fmtKg, kgInUnit } from '../lib/format';
import type { AvgPoint } from '../lib/weight';
import type { WeightEntry } from '../lib/types';

const W = 340;
const H = 210;
const PAD = { l: 40, r: 12, t: 12, b: 28 };

function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const start = Math.ceil(min / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

export function WeightChart({
  entries: kgEntries,
  averages: kgAverages,
  from,
  to,
}: {
  entries: WeightEntry[];
  averages: AvgPoint[];
  from: string;
  to: string;
}) {
  // Eksen seçili birimde yuvarlak sayılara oturur
  const entries = kgEntries.map((e) => ({ date: e.date, kg: kgInUnit(e.kg) }));
  const averages = kgAverages.map((a) => ({ date: a.date, avg: kgInUnit(a.avg) }));
  const values = [...entries.map((e) => e.kg), ...averages.map((a) => a.avg)];
  const lo = Math.floor((Math.min(...values) - 0.5) * 2) / 2;
  const hi = Math.ceil((Math.max(...values) + 0.5) * 2) / 2;
  const totalDays = Math.max(1, daysBetween(from, to));
  const x = (d: string) => PAD.l + (daysBetween(from, d) / totalDays) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const ticks = niceTicks(lo, hi);
  const path = averages.map((a, i) => `${i ? 'L' : 'M'}${x(a.date).toFixed(1)},${y(a.avg).toFixed(1)}`).join(' ');

  const last = kgEntries[kgEntries.length - 1];
  const lastAvg = kgAverages[kgAverages.length - 1];
  const label = t('Kilo grafiği, {0} ile {1} arası. {2} ölçüm{3}{4}.', fmtDateShort(from), fmtDateShort(to), entries.length, last ? t(', son ölçüm {0}', fmtKg(last.kg)) : '', lastAvg ? t(', son 7 günlük ortalama {0}', fmtKg(lastAvg.avg)) : '');

  return (
    <figure style={{ margin: 0 }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <g className="grid">
          {ticks.map((t) => (
            <line key={t} x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
          ))}
        </g>
        <g className="axis">
          {ticks.map((t) => (
            <text key={t} x={PAD.l - 6} y={y(t) + 4} textAnchor="end">
              {fmt1(t)}
            </text>
          ))}
          <text x={PAD.l} y={H - 8} textAnchor="start">
            {fmtDateShort(from)}
          </text>
          <text x={W - PAD.r} y={H - 8} textAnchor="end">
            {fmtDateShort(to)}
          </text>
        </g>
        {path && <path className="avg" d={path} />}
        <g className="pts">
          {entries.map((e) => (
            <circle key={e.date} cx={x(e.date)} cy={y(e.kg)} r={4} />
          ))}
        </g>
      </svg>
      <figcaption className="legend">
        <span>
          <span className="sw-dot" aria-hidden="true" />{' '}{t('Günlük ölçüm')}</span>
        <span>
          <span className="sw-line" aria-hidden="true" />{' '}{t('7 günlük ortalama')}</span>
      </figcaption>
    </figure>
  );
}
