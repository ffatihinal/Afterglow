import type { ModelSnapshot, PointConditions } from '@afterglow/core';
import { describe, expect, it } from 'vitest';
import { toMapPoints } from '@/lib/points';

const pt = (distanceKm: number, o: Partial<PointConditions> = {}): PointConditions => ({
  distanceKm,
  cloudLow: 0,
  cloudMid: 0,
  cloudHigh: 0,
  humidity: 0,
  visibilityM: 0,
  precipMm: 0,
  recentPrecipMm: 0,
  ...o,
});
const samples = [
  { lat: 1, lon: 2, distanceKm: 0 },
  { lat: 3, lon: 4, distanceKm: 100 },
];

describe('toMapPoints', () => {
  it('averages across models per sample point', () => {
    const snaps: ModelSnapshot[] = [
      { model: 'ecmwf_ifs025', points: [pt(0, { cloudLow: 20 }), pt(100, { cloudLow: 100 })] },
      { model: 'gfs_seamless', points: [pt(0, { cloudLow: 40 }), pt(100, { cloudLow: 50 })] },
    ];
    const out = toMapPoints(samples, snaps);
    expect(out[0]).toMatchObject({ lat: 1, lon: 2, distanceKm: 0, cloudLow: 30 });
    expect(out[1]).toMatchObject({ distanceKm: 100, cloudLow: 75 });
  });
  it('ignores null readings and reports null when no model has data', () => {
    const snaps: ModelSnapshot[] = [
      {
        model: 'ecmwf_ifs025',
        points: [pt(0, { cloudLow: null, cloudHigh: 10 }), pt(100, { cloudLow: null })],
      },
      {
        model: 'gfs_seamless',
        points: [pt(0, { cloudLow: 60, cloudHigh: null }), pt(100, { cloudLow: null })],
      },
    ];
    const out = toMapPoints(samples, snaps);
    expect(out[0]).toMatchObject({ cloudLow: 60, cloudHigh: 10 });
    expect(out[1]?.cloudLow).toBeNull();
  });
});
