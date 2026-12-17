import type { WeatherModel } from '../weather/types.js';
import type { PrecipState } from './factors.js';

/** `hidden`: the sunset is unlikely to be visible at all. */
export type ScoreLabel = 'hidden' | 'dull' | 'fair' | 'good' | 'spectacular';

export interface FactorBreakdown {
  /** L — light-path gate, 0–1 */
  readonly lightPath: number;
  /** Raw blockage 0–1 along the western path (null = no data) */
  readonly blockage: number | null;
  /** C — canvas factor 0–1 */
  readonly canvas: number;
  /** Raw mid+high coverage over the observer 0–1 (null = no data) */
  readonly coverage: number | null;
  /** O — overhead low-cloud penalty 0–1 */
  readonly overhead: number;
  /** A — air clarity 0–1 */
  readonly clarity: number;
  /** P — precipitation factor 0–1 */
  readonly precip: number;
  readonly precipState: PrecipState;
  /** High cloud fraction over the observer 0–1, drives the afterglow hint */
  readonly highCloud: number;
}

export interface ModelScore {
  readonly model: WeatherModel;
  /** 0–100 */
  readonly score: number;
  readonly factors: FactorBreakdown;
}

export type ReasonCode =
  | 'light_path_clear'
  | 'light_path_partly_blocked'
  | 'light_path_blocked'
  | 'canvas_ideal'
  | 'clear_sky'
  | 'canvas_thin'
  | 'canvas_heavy'
  | 'overhead_low_clouds'
  | 'hazy'
  | 'clean_air_after_rain'
  | 'raining'
  | 'afterglow_likely'
  | 'models_disagree'
  | 'aerosol_unknown';

export interface Reason {
  readonly code: ReasonCode;
  readonly effect: 'positive' | 'negative' | 'neutral';
}

export interface SunsetScore {
  /** Ensemble score on the display scale, 0–100 (integer) */
  readonly score: number;
  /** Ensemble mean of the formula before the display scale (integer); used for calibration. */
  readonly rawScore: number;
  readonly label: ScoreLabel;
  /** 0–1: agreement between models × share of models with usable data */
  readonly confidence: number;
  /** Factors averaged across usable models */
  readonly factors: FactorBreakdown;
  readonly perModel: readonly ModelScore[];
  /** Human-explainable reasons, most important first */
  readonly reasons: readonly Reason[];
}
