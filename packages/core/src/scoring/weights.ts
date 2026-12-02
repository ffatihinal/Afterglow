/**
 * Every tunable number of the scoring model lives here, in one place, so that
 * (a) it is obvious what is a physical constant vs. a judgement call, and
 * (b) the calibration step (fitting to user ratings) only has to replace this object.
 *
 * The initial values are *heuristic priors* derived from the literature notes in
 * docs/algorithm.md — they are expected to change once real ratings exist.
 */
export interface ScoringWeights {
  /** Weights of the additive "quality" blend; they must sum to 1. */
  readonly blend: { readonly canvas: number; readonly clarity: number; readonly precip: number };
  /** How much mid-level cloud on the light path counts as blocking (low cloud counts 1). */
  readonly midBlockingFactor: number;
  /** Exponent shaping L = (1 − blockage)^k. Higher = harsher gate. */
  readonly lightPathExponent: number;
  /** Ideal mid+high coverage over the observer (0–1) and the width of the bell curve. */
  readonly canvasIdeal: number;
  readonly canvasWidth: number;
  /** Floor so a cloudless sky still scores some canvas (a clean gradient is still pleasant). */
  readonly canvasFloor: number;
  /** Maximum penalty from low cloud directly overhead. */
  readonly overheadMaxPenalty: number;
}

export const DEFAULT_WEIGHTS: ScoringWeights = {
  blend: { canvas: 0.7, clarity: 0.2, precip: 0.1 },
  midBlockingFactor: 0.4,
  lightPathExponent: 1.5,
  canvasIdeal: 0.5,
  canvasWidth: 0.25,
  canvasFloor: 0.3,
  overheadMaxPenalty: 0.9,
};

/** Relative importance of each distance (km) along the light path for blockage. */
export const LIGHT_PATH_DISTANCE_WEIGHTS: readonly (readonly [number, number])[] = [
  [0, 0],
  [25, 0.3],
  [50, 1],
  [100, 1.5],
  [200, 2],
  [300, 1.5],
  [400, 1],
];

/** Relative importance of each distance for the overhead "canvas". */
export const CANVAS_DISTANCE_WEIGHTS: readonly (readonly [number, number])[] = [
  [0, 2],
  [25, 1.5],
  [50, 1],
  [75, 0],
];
