import { describe, expect, it } from 'vitest';
import { clamp, lerp, mean, piecewise, stdDev, weightedMean } from '../src/util/math.js';

describe('math helpers', () => {
  it('clamp', () => {
    expect(clamp(-1)).toBe(0);
    expect(clamp(2)).toBe(1);
    expect(clamp(5, 0, 10)).toBe(5);
  });
  it('lerp', () => {
    expect(lerp(10, 20, 0.25)).toBe(12.5);
  });
  it('piecewise interpolates and clamps at both ends', () => {
    const pts = [
      [0, 0],
      [10, 1],
      [20, 0],
    ] as const;
    expect(piecewise(-5, pts)).toBe(0);
    expect(piecewise(5, pts)).toBe(0.5);
    expect(piecewise(15, pts)).toBe(0.5);
    expect(piecewise(25, pts)).toBe(0);
    expect(() => piecewise(1, [])).toThrow();
  });
  it('weightedMean', () => {
    expect(weightedMean([1, 3], [1, 3])).toBe(2.5);
    expect(weightedMean([], [])).toBeNaN();
    expect(() => weightedMean([1], [])).toThrow();
  });
  it('mean and stdDev', () => {
    expect(mean([])).toBeNaN();
    expect(mean([2, 4])).toBe(3);
    expect(stdDev([5])).toBe(0);
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2);
  });
});
