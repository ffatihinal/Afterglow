import { describe, expect, it } from 'vitest';
import { hourAccumulation, parseHourlyTime, valueAt } from '../src/weather/series.js';

const t = (h: number) => Date.UTC(2026, 0, 1, h);
const times = [t(10), t(11), t(12), t(13)];

describe('parseHourlyTime', () => {
  it('treats Open-Meteo GMT timestamps as UTC', () => {
    expect(parseHourlyTime('2026-01-01T10:00')).toBe(t(10));
  });
});

describe('valueAt', () => {
  const values = [0, 10, null, 40];
  it('returns exact hourly values', () => {
    expect(valueAt(times, values, t(11))).toBe(10);
    expect(valueAt(times, values, t(13))).toBe(40);
  });
  it('interpolates linearly between hours', () => {
    expect(valueAt(times, values, t(10) + 30 * 60_000)).toBe(5);
  });
  it('falls back to the non-null neighbour', () => {
    expect(valueAt(times, values, t(11) + 30 * 60_000)).toBe(10);
    expect(valueAt(times, values, t(12) + 30 * 60_000)).toBe(40);
    expect(valueAt(times, [null, null, null, null], t(11))).toBeNull();
  });
  it('returns null outside the series', () => {
    expect(valueAt(times, values, t(9))).toBeNull();
    expect(valueAt(times, values, t(14))).toBeNull();
    expect(valueAt([], [], t(9))).toBeNull();
  });
});

describe('hourAccumulation', () => {
  // value at label hh = rain during the preceding hour
  const rain = [0.2, 1, 2, 0.5];
  it('uses the bucket labelled with the NEXT full hour', () => {
    expect(hourAccumulation(times, rain, t(11) + 20 * 60_000, 1)).toBe(2); // 11:20 → bucket 12:00
  });
  it('sums several buckets and supports skipping', () => {
    expect(hourAccumulation(times, rain, t(13), 3)).toBe(3.5);
    expect(hourAccumulation(times, rain, t(13), 2, 1)).toBe(3);
  });
  it('is null when a bucket is missing', () => {
    expect(hourAccumulation(times, rain, t(13), 6)).toBeNull();
    expect(hourAccumulation(times, [0, null, 1, 1], t(13), 3)).toBeNull();
  });
});
