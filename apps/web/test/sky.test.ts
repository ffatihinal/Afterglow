import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { skyColors, skyGradient } from '@/lib/sky';

const HEX = /^#[0-9a-f]{6}$/;

describe('skyColors', () => {
  it('returns three valid hex colours at the extremes', () => {
    for (const s of [0, 100]) {
      const c = skyColors(s);
      expect(c).toHaveLength(3);
      for (const x of c) expect(x).toMatch(HEX);
    }
  });

  it('clamps out-of-range and non-finite scores instead of throwing', () => {
    expect(skyColors(-50)).toEqual(skyColors(0));
    expect(skyColors(500)).toEqual(skyColors(100));
    expect(skyColors(Number.NaN)).toEqual(skyColors(0));
    expect(skyColors(Number.POSITIVE_INFINITY)).toEqual(skyColors(0));
  });

  it('property: always valid hex for any finite score', () => {
    fc.assert(
      fc.property(fc.double({ min: -1000, max: 1000, noNaN: true }), (s) => {
        for (const c of skyColors(s)) expect(c).toMatch(HEX);
      }),
    );
  });

  it('a spectacular sky is warmer (more red) at the horizon than a dull one', () => {
    const red = (c: string) => parseInt(c.slice(1, 3), 16);
    expect(red(skyColors(95)[2])).toBeGreaterThan(red(skyColors(5)[2]));
  });

  it('builds a CSS gradient', () => {
    expect(skyGradient(50)).toMatch(
      /^linear-gradient\(180deg, #[0-9a-f]{6} 0%, #[0-9a-f]{6} 55%, #[0-9a-f]{6} 100%\)$/,
    );
  });
});
