import type { CSSProperties, ReactNode } from 'react';
import type { MealType } from '../lib/types';
import { PETALS } from '../lib/plate';

const n = (v: number) => v.toFixed(1);
/** Dilimli kenar (İznik tabaklarındaki yapraklı ağız) */
const edge = (lobes: number, r: number, bulge: number) => {
  const at = (deg: number, k: number) => `${n(Math.sin((deg * Math.PI) / 180) * k)} ${n(-Math.cos((deg * Math.PI) / 180) * k)}`;
  const step = 360 / lobes;
  return (
    Array.from({ length: lobes }, (_, i) => {
      const from = (i - 0.5) * step;
      return `${i ? '' : `M${at(from, r)}`}Q${at(from + step / 2, r + bulge)} ${at(from + step, r)}`;
    }).join('') + 'Z'
  );
};
const EDGE = edge(PETALS, 190, 13);
const SMALL_EDGE = edge(12, 43, 11);

/** Tabağın kenarı küçük boyda: çekim düğmesi ve açık sekme aynı biçimi taşır */
export function Scallop() {
  return (
    <svg className="scallop" viewBox="-50 -50 100 100" aria-hidden="true" focusable="false">
      <path d={SMALL_EDGE} />
    </svg>
  );
}

const PETAL = 'M0-143C9-150 13-161 10-170C8-177 3-181 0-185C-3-181-8-177-10-170C-13-161-9-150 0-143Z';

/** Gün tabağı: ortasında sayı, kenarında öğünlerin rengiyle dolan yapraklar */
export function Plate({ petals, label, children }: { petals: (MealType | null)[]; label: string; children: ReactNode }) {
  return (
    <div className="plate">
      <svg viewBox="-200 -200 400 400" role="img" aria-label={label}>
        <path className="plate-body" d={EDGE} />
        <circle className="plate-line" r="136" />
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
