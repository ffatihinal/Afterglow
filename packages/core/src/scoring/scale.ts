import { clamp, piecewise } from '../util/math.js';

/**
 * Display scale. The formula's raw result is compressed (half of all visible sunsets fall within
 * a few points of each other), so the shown score is a percentile: `30 + 70 · F(raw)`, where F is
 * the share of visible sunsets below `raw` in a one-year Istanbul backtest ending 2026-12-17
 * (245 visible days). Below the lowest visible raw value (17) it falls linearly to 0.
 *
 * Knots are [raw, shown] pairs, strictly increasing so ordering never changes. Regenerate them
 * from `pnpm backtest` (column `raw`) as described in docs/algorithm.md §6.
 */
export const DISPLAY_SCALE: readonly (readonly [number, number])[] = [
  [0, 0],
  [17, 30],
  [25, 34],
  [28, 38],
  [32, 41],
  [37, 47],
  [40, 52],
  [44, 63],
  [47, 76],
  [49, 84],
  [52, 89],
  [55, 93],
  [59, 97],
  [68, 99],
  [100, 100],
];

/** Raw formula result (0–100) → shown score (0–100, not rounded). */
export const toDisplayScore = (raw: number): number => piecewise(clamp(raw, 0, 100), DISPLAY_SCALE);
