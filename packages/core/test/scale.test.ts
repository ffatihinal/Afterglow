import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DISPLAY_SCALE, toDisplayScore } from '../src/index.js';

const raw = fc.double({ min: 0, max: 100, noNaN: true });

describe('display scale', () => {
  it('maps the documented reference values', () => {
    expect([28, 44, 49, 52, 55, 68].map((x) => Math.round(toDisplayScore(x)))).toEqual([
      38, 63, 84, 89, 93, 99,
    ]);
  });

  it('has strictly increasing knots from 0 to 100', () => {
    DISPLAY_SCALE.slice(1).forEach(([x, y], i) => {
      const [px, py] = DISPLAY_SCALE[i] as readonly [number, number];
      expect(x).toBeGreaterThan(px);
      expect(y).toBeGreaterThan(py);
    });
    expect([toDisplayScore(0), toDisplayScore(100)]).toEqual([0, 100]);
  });

  it('property: stays in range and never reorders two evenings', () => {
    fc.assert(
      fc.property(raw, raw, (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(toDisplayScore(lo)).toBeGreaterThanOrEqual(0);
        expect(toDisplayScore(hi)).toBeLessThanOrEqual(100);
        expect(toDisplayScore(lo)).toBeLessThanOrEqual(toDisplayScore(hi) + 1e-9);
      }),
    );
  });
});
