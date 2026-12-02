import { clamp, piecewise, weightedMean } from '../util/math.js';
import type { AirQuality, PointConditions } from '../weather/types.js';
import {
  CANVAS_DISTANCE_WEIGHTS,
  LIGHT_PATH_DISTANCE_WEIGHTS,
  type ScoringWeights,
} from './weights.js';

/** Each factor is a pure function returning a value in [0, 1]. */

const pct = (x: number | null): number | null => (x === null ? null : clamp(x / 100));

/**
 * Fraction of sunlight blocked on its way in from the west (0 = clear path, 1 = blocked).
 * Low cloud blocks fully; mid cloud partially. Returns null when no far point has data.
 */
export function lightPathBlockage(
  points: readonly PointConditions[],
  w: ScoringWeights,
): number | null {
  const values: number[] = [];
  const weights: number[] = [];
  for (const p of points) {
    const weight = piecewise(p.distanceKm, LIGHT_PATH_DISTANCE_WEIGHTS);
    const low = pct(p.cloudLow);
    if (weight === 0 || low === null) continue;
    const mid = pct(p.cloudMid) ?? 0;
    values.push(clamp(low + w.midBlockingFactor * mid));
    weights.push(weight);
  }
  const m = weightedMean(values, weights);
  return Number.isNaN(m) ? null : m;
}

/** L: light-path gate. Multiplies the whole score. */
export function lightPathFactor(blockage: number, w: ScoringWeights): number {
  return clamp((1 - clamp(blockage)) ** w.lightPathExponent);
}

/**
 * Mid+high cloud fraction near the observer, assuming the two layers overlap
 * randomly: 1 − (1 − mid)(1 − high). Returns null without data.
 */
export function canvasCoverage(points: readonly PointConditions[]): number | null {
  const values: number[] = [];
  const weights: number[] = [];
  for (const p of points) {
    const weight = piecewise(p.distanceKm, CANVAS_DISTANCE_WEIGHTS);
    const mid = pct(p.cloudMid);
    const high = pct(p.cloudHigh);
    if (weight === 0 || mid === null || high === null) continue;
    values.push(1 - (1 - mid) * (1 - high));
    weights.push(weight);
  }
  const m = weightedMean(values, weights);
  return Number.isNaN(m) ? null : m;
}

/** C: Gaussian bell around the ideal coverage, lifted by a floor. */
export function canvasFactor(coverage: number, w: ScoringWeights): number {
  const bell = Math.exp(-(((coverage - w.canvasIdeal) / w.canvasWidth) ** 2));
  return clamp(w.canvasFloor + (1 - w.canvasFloor) * bell);
}

/** O: penalty (0–max) for low cloud right overhead, which hides the show. */
export function overheadPenalty(observer: PointConditions, w: ScoringWeights): number {
  const low = pct(observer.cloudLow) ?? 0;
  return w.overheadMaxPenalty * low ** 2;
}

/**
 * Aerosol response. Tropospheric aerosol (haze, dust, pollution) MUTES sunset colours:
 * large particles scatter all wavelengths roughly equally and absorb light (Corfidi,
 * NOAA SPC). Clean air gives the most vivid skies. Note: the famous red "volcanic"
 * afterglows come from *stratospheric* aerosol, which surface AOD cannot distinguish,
 * so we deliberately do not reward high AOD. See docs/algorithm.md §4.
 */
export function aerosolFactor(aod: number | null): number {
  if (aod === null) return 0.85; // unknown → mildly conservative neutral
  return piecewise(aod, [
    [0.15, 1],
    [0.4, 0.75],
    [0.8, 0.4],
  ]);
}

/** High relative humidity swells aerosols into haze that washes colours out. */
export function humidityFactor(rh: number | null): number {
  if (rh === null) return 1;
  return piecewise(rh, [
    [70, 1],
    [100, 0.6],
  ]);
}

export function visibilityFactor(visibilityM: number | null): number {
  if (visibilityM === null) return 1;
  return piecewise(visibilityM, [
    [2_000, 0.3],
    [10_000, 0.8],
    [20_000, 1],
  ]);
}

/** A: overall air clarity, product of the three components. */
export function clarityFactor(observer: PointConditions, air: AirQuality): number {
  return clamp(
    aerosolFactor(air.aod) *
      humidityFactor(observer.humidity) *
      visibilityFactor(observer.visibilityM),
  );
}

export type PrecipState = 'raining' | 'drizzle' | 'clearing' | 'dry' | 'unknown';

export function precipState(observer: PointConditions): PrecipState {
  const now = observer.precipMm;
  if (now === null) return 'unknown';
  if (now >= 0.5) return 'raining';
  if (now > 0.1) return 'drizzle';
  if ((observer.recentPrecipMm ?? 0) >= 1) return 'clearing';
  return 'dry';
}

/** P: rain that has just stopped scrubs the air; rain at sunset ruins it. */
export function precipFactor(state: PrecipState): number {
  switch (state) {
    case 'raining':
      return 0.15;
    case 'drizzle':
      return 0.5;
    case 'clearing':
      return 1;
    case 'dry':
    case 'unknown':
      return 0.75;
  }
}
