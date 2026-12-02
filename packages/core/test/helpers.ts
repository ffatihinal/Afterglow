import type { AirQuality, ModelSnapshot, PointConditions } from '../src/index.js';
import { DEFAULT_SAMPLE_DISTANCES_KM } from '../src/index.js';

/** Build a point with sensible "dry, no cloud" defaults; override what the test cares about. */
export function point(distanceKm: number, over: Partial<PointConditions> = {}): PointConditions {
  return {
    distanceKm,
    cloudLow: 0,
    cloudMid: 0,
    cloudHigh: 0,
    humidity: 50,
    visibilityM: 30_000,
    precipMm: 0,
    recentPrecipMm: 0,
    ...over,
  };
}

export interface Scenario {
  /** Over the observer and nearby (≤ 50 km) */
  near?: Partial<PointConditions>;
  /** Along the light path (≥ 100 km) */
  far?: Partial<PointConditions>;
  /** Observer only */
  observer?: Partial<PointConditions>;
}

export function snapshot(
  s: Scenario,
  model: ModelSnapshot['model'] = 'ecmwf_ifs025',
): ModelSnapshot {
  return {
    model,
    points: DEFAULT_SAMPLE_DISTANCES_KM.map((d) =>
      point(d, { ...(d <= 50 ? s.near : s.far), ...(d === 0 ? s.observer : {}) }),
    ),
  };
}

export const CLEAN_AIR: AirQuality = { aod: 0.15, dust: 5, pm25: 8 };
