import type { CSSProperties, ReactNode } from 'react';
import type { MealType } from '../lib/types';
import { PETALS } from '../lib/plate';

const n = (v: number) => v.toFixed(1);
/** Dilimli kenar (İznik tabaklarındaki yapraklı ağız) */
const EDGE = Array.from({ length: PETALS }, (_, i) => {
  const at = (deg: number, r: number) => `${n(Math.sin((deg * Math.PI) / 180) * r)} ${n(-Math.cos((deg * Math.PI) / 180) * r)}`;
  const step = 360 / PETALS;
  const from = (i - 0.5) * step;
  return `${i ? '' : `M${at(from, 190)}`}Q${at(from + step / 2, 203)} ${at(from + step, 190)}`;
}).join('') + 'Z';
const PETAL = 'M0-143C9-150 13-161 10-170C8-177 3-181 0-185C-3-181-8-177-10-170C-13-161-9-150 0-143Z';

/** Gün tabağı: ortasında sayı, kenarında öğünlerin rengiyle dolan yapraklar */
export function Plate({ petals, label, children }: { petals: (MealType | null)[]; label: string; children: ReactNode }) {
  return (
    <div className="plate">
      <svg viewBox="-200 -200 400 400" role="img" aria-label={label}>
        <path className="plate-body" d={EDGE} />
        <circle className="plate-line" r="135" />
        {petals.map((type, i) => (
          <path
            key={i}
            className={type ? `petal m-${type}` : 'petal'}
            d={PETAL}
            transform={`rotate(${(i + 0.5) * (360 / PETALS)})`}
            style={{ '--i': i } as CSSProperties}
          />
        ))}
      </svg>
      <div className="plate-center">{children}</div>
    </div>
  );
}

/** Öğün başlığının yanındaki küçük çiçek: tabaktaki yaprakların renk anahtarı */
export function MealMark({ type }: { type: MealType }) {
  return (
    <svg className={`meal-mark m-${type}`} viewBox="-24 -24 48 48" aria-hidden="true" focusable="false">
      {[0, 60, 120, 180, 240, 300].map((r) => (
        <path key={r} d="M0-3C6-8 8-14 6-18C4-21 2-22 0-23C-2-22-4-21-6-18C-8-14-6-8 0-3Z" transform={`rotate(${r})`} />
      ))}
    </svg>
  );
}
