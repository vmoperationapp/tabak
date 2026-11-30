import { describe, expect, it } from 'vitest';
import { addDays, dateKey, daysBetween, isValidDateKey, msUntilNextMidnight, timeKey } from '../../src/lib/dates';
import { fmtDateLong, fmt0, fmt1 } from '../../src/lib/format';

describe('yerel gün anahtarı', () => {
  it('gece yarısından önce ve sonra farklı gündür', () => {
    expect(dateKey(new Date(2026, 10, 30, 23, 59, 59, 999))).toBe('2026-11-30');
    expect(dateKey(new Date(2026, 11, 1, 0, 0, 0, 0))).toBe('2026-12-01');
  });

  it('UTC değil yerel saati kullanır (İstanbul UTC+3)', () => {
    // 2026-11-30 22:30 UTC = 2026-12-01 01:30 İstanbul
    expect(process.env.TZ).toBe('Europe/Istanbul');
    expect(dateKey(new Date(Date.UTC(2026, 10, 30, 22, 30)))).toBe('2026-12-01');
    expect(timeKey(new Date(Date.UTC(2026, 10, 30, 22, 30)))).toBe('01:30');
  });

  it('bir sonraki gece yarısına kalan süre', () => {
    expect(msUntilNextMidnight(new Date(2026, 10, 30, 23, 59, 30))).toBe(30_000);
    expect(msUntilNextMidnight(new Date(2026, 10, 30, 0, 0, 0))).toBe(86_400_000);
  });

  it('gün ekleme ay, yıl ve artık yıl sınırlarında doğru çalışır', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-11-24', '2026-11-30')).toBe(6);
  });

  it('geçersiz tarihleri reddeder', () => {
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(isValidDateKey('30.11.2026')).toBe(false);
    expect(isValidDateKey('2026-11-30')).toBe(true);
  });
});

describe('Türkçe biçimler', () => {
  it('sayılar nokta binlik ayırıcı ve virgül ondalık kullanır', () => {
    expect(fmt0(1240)).toBe('1.240');
    expect(fmt1(78.45)).toMatch(/^78,[45]$/);
  });
  it('tarih Türkçe ay ve gün adlarıyla yazılır', () => {
    expect(fmtDateLong('2026-11-30')).toBe('30 Kasım Pazartesi');
  });
});
