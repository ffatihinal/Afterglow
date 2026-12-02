import type { ModelSnapshot } from '@afterglow/core';

export interface MapPoint {
  lat: number;
  lon: number;
  distanceKm: number;
  /** Mean over models, % (null if no model had data). */
  cloudLow: number | null;
  cloudMid: number | null;
  cloudHigh: number | null;
}

const avg = (xs: readonly (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
};

/** Collapse per-model snapshots into one record per sample point for the map. */
export function toMapPoints(
  samples: readonly { lat: number; lon: number; distanceKm: number }[],
  snapshots: readonly ModelSnapshot[],
): MapPoint[] {
  return samples.map((s) => {
    const at = snapshots.flatMap((m) => m.points.filter((p) => p.distanceKm === s.distanceKm));
    return {
      lat: s.lat,
      lon: s.lon,
      distanceKm: s.distanceKm,
      cloudLow: avg(at.map((p) => p.cloudLow)),
      cloudMid: avg(at.map((p) => p.cloudMid)),
      cloudHigh: avg(at.map((p) => p.cloudHigh)),
    };
  });
}
