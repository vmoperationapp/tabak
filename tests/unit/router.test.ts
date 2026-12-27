import { describe, expect, it } from 'vitest';
import { parseHash } from '../../src/lib/router';

describe('adres çözme', () => {
  it('bozuk adres hata atmaz', () => {
    expect(parseHash('#/gun/%E0%A4%A').segments).toEqual(['gun', '%E0%A4%A']);
    expect(parseHash('#/%').segments).toEqual(['%']);
  });
  it('Türkçe karakter ve sorgu çözülür', () => {
    const r = parseHash('#/tarif/%C3%B6zel-1?tarih=2026-12-27');
    expect(r.segments).toEqual(['tarif', 'özel-1']);
    expect(r.query.get('tarih')).toBe('2026-12-27');
  });
});
