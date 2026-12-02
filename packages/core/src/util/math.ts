/** Small numeric helpers. Kept pure and dependency-free so they are trivial to test. */

export const clamp = (x: number, min = 0, max = 1): number => Math.min(max, Math.max(min, x));

/** Linear interpolation between a and b; t = 0 → a, t = 1 → b. */
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Piecewise-linear lookup. `points` must be sorted by x ascending.
 * Values outside the range are clamped to the first/last y.
 */
export function piecewise(x: number, points: readonly (readonly [number, number])[]): number {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) throw new Error('piecewise: at least one point required');
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i] as readonly [number, number];
    const [x0, y0] = points[i - 1] as readonly [number, number];
    if (x <= x1) return lerp(y0, y1, (x - x0) / (x1 - x0));
  }
  /* c8 ignore next */
  return last[1];
}

/** Weighted mean; ignores entries whose weight is 0. Returns NaN for empty input. */
export function weightedMean(values: readonly number[], weights: readonly number[]): number {
  if (values.length !== weights.length) throw new Error('weightedMean: length mismatch');
  let sum = 0;
  let wsum = 0;
  values.forEach((v, i) => {
    const w = weights[i] ?? 0;
    sum += v * w;
    wsum += w;
  });
  return wsum === 0 ? Number.NaN : sum / wsum;
}

export function mean(values: readonly number[]): number {
  if (values.length === 0) return Number.NaN;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function stdDev(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  return Math.sqrt(mean(values.map((v) => (v - m) ** 2)));
}

export const toRad = (deg: number): number => (deg * Math.PI) / 180;
export const toDeg = (rad: number): number => (rad * 180) / Math.PI;
