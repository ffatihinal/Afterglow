import { describe, expect, it } from 'vitest';
import { addDays, formatDay, formatTime, todayIn, weekFrom } from '@/lib/dates';

describe('todayIn', () => {
  // 2026-12-02 22:30 UTC is already the 3rd in Istanbul (UTC+3) but still the 2nd in New York.
  const now = new Date('2026-12-02T22:30:00Z');
  it('respects the observed place’s time zone, not the server’s', () => {
    expect(todayIn('Europe/Istanbul', now)).toBe('2026-12-03');
    expect(todayIn('America/New_York', now)).toBe('2026-12-02');
    expect(todayIn('Pacific/Auckland', now)).toBe('2026-12-03');
  });
});

describe('addDays / weekFrom', () => {
  it('handles month, year and leap-year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('builds consecutive days', () => {
    const w = weekFrom('2026-12-29');
    expect(w).toEqual([
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
    ]);
  });
});

describe('formatting', () => {
  it('shows sunset in the place’s local time', () => {
    expect(formatTime('2026-12-02T14:38:00Z', 'Europe/Istanbul', 'en')).toBe('17:38');
    expect(formatTime('2026-12-02T14:38:00Z', 'UTC', 'tr')).toBe('14:38');
  });
  it('formats weekday names per language', () => {
    expect(formatDay('2026-12-02', 'en')).toMatch(/Wed/);
    expect(formatDay('2026-12-02', 'tr')).toMatch(/Çar/);
  });
});
