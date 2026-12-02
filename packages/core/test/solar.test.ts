import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { getSunsetInfo, suncalcAzimuthToBearing } from '../src/index.js';

const istanbul = { lat: 41.01, lon: 28.98 };
const minutes = (a: Date, b: Date) => Math.abs(a.getTime() - b.getTime()) / 60_000;

/*
 * Reference values: published sunset tables for Istanbul (NOAA Solar Calculator,
 * gml.noaa.gov/grad/solcalc), rounded to the minute.
 * Tolerances: 3 minutes and 1.5° — enough to catch timezone/sign/unit bugs,
 * which are off by hours or tens of degrees.
 */
describe('getSunsetInfo', () => {
  it('summer solstice in Istanbul: ~17:39 UTC (20:39 local), azimuth ~302°', () => {
    const s = getSunsetInfo(istanbul, { year: 2026, month: 6, day: 21 });
    expect(s).not.toBeNull();
    expect(minutes(s!.sunset, new Date('2026-06-21T17:39:00Z'))).toBeLessThan(3);
    expect(s!.azimuthDeg).toBeGreaterThan(300.5);
    expect(s!.azimuthDeg).toBeLessThan(303.5);
  });

  it('winter solstice in Istanbul: ~14:41 UTC (17:41 local), azimuth ~238°', () => {
    const s = getSunsetInfo(istanbul, { year: 2026, month: 12, day: 21 });
    expect(minutes(s!.sunset, new Date('2026-12-21T14:41:00Z'))).toBeLessThan(3);
    expect(s!.azimuthDeg).toBeGreaterThan(236.5);
    expect(s!.azimuthDeg).toBeLessThan(239.5);
  });

  it('orders twilight phases correctly', () => {
    const s = getSunsetInfo(istanbul, { year: 2026, month: 3, day: 20 })!;
    expect(s.goldenHourStart.getTime()).toBeLessThan(s.sunset.getTime());
    expect(s.sunset.getTime()).toBeLessThan(s.civilDusk.getTime());
    expect(s.civilDusk.getTime()).toBeLessThan(s.nauticalDusk.getTime());
  });

  it('returns the sunset of the LOCAL date even far from Greenwich', () => {
    // Auckland (UTC+13 in December): local evening is the morning in UTC.
    const s = getSunsetInfo({ lat: -36.85, lon: 174.76 }, { year: 2026, month: 12, day: 2 })!;
    expect(s.sunset.toISOString().slice(0, 10)).toBe('2026-12-02');
    // Honolulu (UTC−10): local evening is the next UTC day.
    const h = getSunsetInfo({ lat: 21.31, lon: -157.86 }, { year: 2026, month: 12, day: 2 })!;
    expect(h.sunset.toISOString().slice(0, 10)).toBe('2026-12-03');
  });

  it('returns null during polar night', () => {
    expect(
      getSunsetInfo({ lat: 78.22, lon: 15.65 }, { year: 2026, month: 12, day: 21 }),
    ).toBeNull();
  });

  it('property: at non-polar latitudes the sun always sets in the western half of the sky', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -60, max: 60, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
        (lat, lon, month, day) => {
          const s = getSunsetInfo({ lat, lon }, { year: 2026, month, day });
          expect(s).not.toBeNull();
          expect(s!.azimuthDeg).toBeGreaterThan(180);
          expect(s!.azimuthDeg).toBeLessThan(360);
        },
      ),
    );
  });
});

describe('suncalcAzimuthToBearing', () => {
  it('converts south-based radians to compass degrees', () => {
    expect(suncalcAzimuthToBearing(0)).toBe(180); // south
    expect(suncalcAzimuthToBearing(Math.PI / 2)).toBe(270); // west
    expect(suncalcAzimuthToBearing(-Math.PI / 2)).toBe(90); // east
  });
});
