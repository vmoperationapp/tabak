import { describe, expect, it } from 'vitest';
import { PETALS, platePetals } from '../../src/lib/plate';

const count = (l: (string | null)[], k: string | null) => l.filter((x) => x === k).length;

describe('gün tabağı', () => {
  it('hedef varsa her yaprak hedefin 1/36 payıdır; kalan yapraklar boştur', () => {
    const p = platePetals({ kahvalti: 500, ogle: 500 }, 2000);
    expect(p).toHaveLength(PETALS);
    expect([count(p, 'kahvalti'), count(p, 'ogle'), count(p, null)]).toEqual([9, 9, 18]);
    expect(p[0]).toBe('kahvalti'); // öğün sırasıyla dolar
  });

  it('hedef yoksa dolu tabak öğünlerin payını gösterir; boş günde hiçbir yaprak dolmaz', () => {
    const p = platePetals({ aksam: 300, ara: 100 });
    expect([count(p, 'aksam'), count(p, 'ara'), count(p, null)]).toEqual([27, 9, 0]);
    expect(count(platePetals({}), null)).toBe(PETALS);
    expect(count(platePetals({ ara: 0 }, 1800), null)).toBe(PETALS);
  });

  it('hedef aşılınca tabak yalnız dolar, fazlalık yaprakla vurgulanmaz', () => {
    const p = platePetals({ kahvalti: 1500, aksam: 1500 }, 1800);
    expect(p).toHaveLength(PETALS);
    expect([count(p, 'kahvalti'), count(p, 'aksam'), count(p, null)]).toEqual([18, 18, 0]);
  });

  it('küçük öğünlerin yuvarlaması toplamı bozmaz', () => {
    const p = platePetals({ kahvalti: 10, ogle: 10, aksam: 10, ara: 10 }, 2000);
    expect(PETALS - count(p, null)).toBe(Math.round((40 / 2000) * PETALS));
  });
});
