import { describe, expect, it } from 'vitest';
import { addDays, addMonths, dateKey, daysBetween, isValidDateKey, monthGrid, msUntilNextMidnight, timeKey } from '../../src/lib/dates';
import { fmtDateLong, fmt0, fmt1, fmtMonth, weekdayNames } from '../../src/lib/format';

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

describe('takvim', () => {
  it('haftalar pazartesi başlar ve ayın tüm günlerini bir kez içerir', () => {
    const g = monthGrid('2026-12'); // 1 Aralık 2026 salı
    expect(g[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(monthGrid('2028-02').flat().filter(Boolean)).toHaveLength(29);
  });
  it('ay ekleme yıl sınırını geçer', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
  });
  it('ay ve gün adları Türkçedir', () => {
    expect(fmtMonth('2026-12')).toBe('Aralık 2026');
    expect(weekdayNames()[0].long).toBe('Pazartesi');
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
