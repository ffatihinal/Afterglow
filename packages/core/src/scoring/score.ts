import { clamp, mean, stdDev } from '../util/math.js';
import type { AirQuality, ModelSnapshot } from '../weather/types.js';
import {
  canvasCoverage,
  canvasFactor,
  clarityFactor,
  lightPathBlockage,
  lightPathFactor,
  overheadPenalty,
  precipFactor,
  precipState,
} from './factors.js';
import type { FactorBreakdown, ModelScore, Reason, ScoreLabel, SunsetScore } from './types.js';
import { toDisplayScore } from './scale.js';
import { DEFAULT_WEIGHTS, type ScoringWeights } from './weights.js';

/** Used when the far points have no data: assume a half-blocked path rather than a perfect one. */
const UNKNOWN_BLOCKAGE = 0.5;
const UNKNOWN_COVERAGE = 0;

export class InsufficientDataError extends Error {
  override readonly name = 'InsufficientDataError';
}

/** Combine factors into a 0–100 score. Exported separately so the formula itself is testable. */
export function combine(
  f: Pick<FactorBreakdown, 'lightPath' | 'overhead' | 'canvas' | 'clarity' | 'precip'>,
  w: ScoringWeights = DEFAULT_WEIGHTS,
): number {
  const quality =
    w.blend.canvas * f.canvas + w.blend.clarity * f.clarity + w.blend.precip * f.precip;
  return 100 * clamp(f.lightPath * (1 - f.overhead) * quality);
}

/** Score one model's snapshot on the raw formula scale. Returns null if the observer point has no cloud data. */
export function scoreSnapshot(
  snapshot: ModelSnapshot,
  air: AirQuality,
  w: ScoringWeights = DEFAULT_WEIGHTS,
): ModelScore | null {
  const observer = snapshot.points.find((p) => p.distanceKm === 0);
  if (!observer || observer.cloudLow === null) return null;

  const blockage = lightPathBlockage(snapshot.points, w);
  const coverage = canvasCoverage(snapshot.points);
  const state = precipState(observer);

  const factors: FactorBreakdown = {
    blockage,
    lightPath: lightPathFactor(blockage ?? UNKNOWN_BLOCKAGE, w),
    coverage,
    canvas: canvasFactor(coverage ?? UNKNOWN_COVERAGE, w),
    overhead: overheadPenalty(observer, w),
    clarity: clarityFactor(observer, air),
    precip: precipFactor(state),
    precipState: state,
    highCloud: clamp((observer.cloudHigh ?? 0) / 100),
  };
  return { model: snapshot.model, score: combine(factors, w), factors };
}

/** Label for a score on the display scale. */
export function labelFor(score: number): ScoreLabel {
  if (score < 30) return 'hidden';
  if (score < 48) return 'dull';
  if (score < 65) return 'fair';
  if (score < 93) return 'good';
  return 'spectacular';
}

/** Average of nullable numbers, ignoring nulls (null if all are null). */
const meanOrNull = (xs: readonly (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => x !== null);
  return v.length ? mean(v) : null;
};

function averageFactors(scores: readonly ModelScore[]): FactorBreakdown {
  const f = scores.map((s) => s.factors);
  const avg = (k: 'lightPath' | 'canvas' | 'overhead' | 'clarity' | 'precip' | 'highCloud') =>
    mean(f.map((x) => x[k]));
  // Precip state: take the "wettest" model's view — false "dry" is the costlier mistake.
  const order = ['raining', 'drizzle', 'clearing', 'dry', 'unknown'] as const;
  const precipStateWorst =
    order.find((s) => f.some((x) => x.precipState === s)) ?? ('unknown' as const);
  return {
    lightPath: avg('lightPath'),
    blockage: meanOrNull(f.map((x) => x.blockage)),
    canvas: avg('canvas'),
    coverage: meanOrNull(f.map((x) => x.coverage)),
    overhead: avg('overhead'),
    clarity: avg('clarity'),
    precip: avg('precip'),
    precipState: precipStateWorst,
    highCloud: avg('highCloud'),
  };
}

export function explain(
  f: FactorBreakdown,
  opts: { disagree: boolean; aerosolKnown: boolean },
): Reason[] {
  const r: Reason[] = [];
  if (f.precipState === 'raining') r.push({ code: 'raining', effect: 'negative' });

  if (f.lightPath >= 0.75) r.push({ code: 'light_path_clear', effect: 'positive' });
  else if (f.lightPath >= 0.35) r.push({ code: 'light_path_partly_blocked', effect: 'negative' });
  else r.push({ code: 'light_path_blocked', effect: 'negative' });

  if (f.overhead >= 0.3) r.push({ code: 'overhead_low_clouds', effect: 'negative' });

  const c = f.coverage ?? 0;
  if (c < 0.1) r.push({ code: 'clear_sky', effect: 'neutral' });
  else if (c < 0.25) r.push({ code: 'canvas_thin', effect: 'neutral' });
  else if (c <= 0.75) r.push({ code: 'canvas_ideal', effect: 'positive' });
  else r.push({ code: 'canvas_heavy', effect: 'negative' });

  if (f.precipState === 'clearing') r.push({ code: 'clean_air_after_rain', effect: 'positive' });
  if (f.clarity < 0.6) r.push({ code: 'hazy', effect: 'negative' });
  if (f.highCloud >= 0.2 && f.lightPath >= 0.5)
    r.push({ code: 'afterglow_likely', effect: 'positive' });
  if (opts.disagree) r.push({ code: 'models_disagree', effect: 'neutral' });
  if (!opts.aerosolKnown) r.push({ code: 'aerosol_unknown', effect: 'neutral' });
  return r;
}

/**
 * Score every model, then combine: the ensemble score is the mean, and confidence
 * falls as models disagree (std-dev) or drop out for lack of data.
 */
export function scoreEnsemble(
  snapshots: readonly ModelSnapshot[],
  air: AirQuality,
  w: ScoringWeights = DEFAULT_WEIGHTS,
): SunsetScore {
  const perModel = snapshots
    .map((s) => scoreSnapshot(s, air, w))
    .filter((s): s is ModelScore => s !== null);
  if (perModel.length === 0) {
    throw new InsufficientDataError('no weather model returned cloud data for this location');
  }
  const scores = perModel.map((s) => s.score);
  const spread = stdDev(scores);
  const availability = perModel.length / snapshots.length;
  const confidence = clamp(1 - spread / 30) * availability;
  // Average first, then rescale: the scale is monotonic, so the order of evenings is unchanged.
  const raw = mean(scores);
  const score = Math.round(toDisplayScore(raw));
  const factors = averageFactors(perModel);

  return {
    score,
    rawScore: Math.round(raw),
    label: labelFor(score),
    confidence: Math.round(confidence * 100) / 100,
    factors,
    perModel: perModel.map((m) => ({ ...m, score: toDisplayScore(m.score) })),
    reasons: explain(factors, { disagree: spread >= 15, aerosolKnown: air.aod !== null }),
  };
}
