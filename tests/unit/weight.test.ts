import { describe, expect, it } from 'vitest';
import { averageSeries, rollingAverage, weeklyChange } from '../../src/lib/weight';
import type { WeightEntry } from '../../src/lib/types';

const w = (date: string, kg: number): WeightEntry => ({ date, kg, createdAt: 0, updatedAt: 0 });

describe('7 günlük ortalama', () => {
  it('yeterli ölçüm yoksa ortalama vermez', () => {
    const e = [w('2026-11-29', 80), w('2026-11-30', 79.5)];
    expect(rollingAverage(e, '2026-11-30')).toBeNull();
  });

  it('[gün-6, gün] aralığındaki ölçümlerin ortalamasıdır', () => {
    const e = [w('2026-11-23', 90), w('2026-11-24', 81), w('2026-11-27', 80), w('2026-11-30', 79)];
    const r = rollingAverage(e, '2026-11-30')!;
    expect(r.count).toBe(3); // 23 Kasım pencere dışında
    expect(r.avg).toBeCloseTo(80, 5);
  });

  it('seri yalnız yeterli ölçüm olan günler için nokta üretir', () => {
    const e = [w('2026-11-01', 80), w('2026-11-02', 80.4), w('2026-11-03', 79.8), w('2026-11-20', 79)];
    const s = averageSeries(e);
    expect(s.map((p) => p.date)).toEqual(['2026-11-03']);
  });

  it('haftalık değişim ortalamalar arasındaki farktır', () => {
    const e = [
      w('2026-11-17', 81), w('2026-11-19', 80.6), w('2026-11-21', 80.8), w('2026-11-23', 80.6),
      w('2026-11-25', 80.2), w('2026-11-27', 80.4), w('2026-11-30', 79.9),
    ];
    const c = weeklyChange(e, '2026-11-30')!;
    expect(c.current.avg).toBeCloseTo((80.2 + 80.4 + 79.9) / 3, 5);
    expect(c.previous.avg).toBeCloseTo((81 + 80.6 + 80.8 + 80.6) / 4, 5);
    expect(c.diff).toBeLessThan(0);
  });
});
