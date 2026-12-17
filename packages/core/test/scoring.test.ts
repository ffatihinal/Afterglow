import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  aerosolFactor,
  canvasFactor,
  combine,
  DEFAULT_WEIGHTS,
  explain,
  humidityFactor,
  InsufficientDataError,
  labelFor,
  lightPathBlockage,
  lightPathFactor,
  precipFactor,
  precipState,
  scoreEnsemble,
  scoreSnapshot,
  visibilityFactor,
  type ModelSnapshot,
  type PointConditions,
} from '../src/index.js';
import { CLEAN_AIR, point, snapshot } from './helpers.js';

const score = (s: Parameters<typeof snapshot>[0]) => scoreEnsemble([snapshot(s)], CLEAN_AIR);
const codes = (s: Parameters<typeof snapshot>[0]) => score(s).reasons.map((r) => r.code);

/* ------------------------------------------------------------------ */
/* Physical scenarios: the behaviour we *expect* from the literature. */
/* ------------------------------------------------------------------ */
describe('scenarios', () => {
  it('cloudless sky → better than most visible evenings, but not legendary', () => {
    const r = score({});
    expect(r.label).toBe('good');
    expect(codes({})).toContain('clear_sky');
  });

  it('~50% mid/high cloud overhead with a clear western path → spectacular', () => {
    const r = score({ near: { cloudMid: 30, cloudHigh: 30 } });
    expect(r.label).toBe('spectacular');
    expect(r.reasons.map((x) => x.code)).toEqual(
      expect.arrayContaining(['light_path_clear', 'canvas_ideal', 'afterglow_likely']),
    );
  });

  it('same canvas but low cloud along the western light path → not visible', () => {
    const r = score({ near: { cloudMid: 30, cloudHigh: 30 }, far: { cloudLow: 100 } });
    expect(r.label).toBe('hidden');
    expect(r.reasons[0]?.code).toBe('light_path_blocked');
  });

  it('total overcast → dull', () => {
    const r = score({
      near: { cloudLow: 100, cloudMid: 100 },
      far: { cloudLow: 100, cloudMid: 100 },
    });
    expect(r.score).toBeLessThan(10);
    expect(r.label).toBe('hidden');
  });

  it('rain at sunset is flagged and scores below the dry equivalent', () => {
    const dry = score({ near: { cloudHigh: 40 } }).rawScore;
    const wet = score({ near: { cloudHigh: 40 }, observer: { precipMm: 2 } });
    expect(wet.rawScore).toBeLessThan(dry);
    expect(wet.reasons[0]?.code).toBe('raining');
  });

  it('rain that stopped before sunset is a bonus', () => {
    const dry = score({ near: { cloudHigh: 40 } }).rawScore;
    const clearing = score({ near: { cloudHigh: 40 }, observer: { recentPrecipMm: 4 } });
    expect(clearing.rawScore).toBeGreaterThan(dry);
    expect(clearing.reasons.map((r) => r.code)).toContain('clean_air_after_rain');
  });

  it('heavy haze lowers the score and is explained', () => {
    const hazy = scoreEnsemble(
      [snapshot({ near: { cloudHigh: 40, humidity: 98 }, observer: { visibilityM: 3000 } })],
      { aod: 1.2, dust: 300, pm25: 80 },
    );
    expect(hazy.score).toBeLessThan(score({ near: { cloudHigh: 40 } }).score);
    expect(hazy.reasons.map((r) => r.code)).toContain('hazy');
  });

  it('low cloud right overhead hides the show', () => {
    const r = score({ near: { cloudHigh: 40 }, observer: { cloudLow: 90 } });
    expect(r.reasons.map((x) => x.code)).toContain('overhead_low_clouds');
    expect(r.label).toBe('dull');
  });

  it('heavy, thick canvas is flagged', () => {
    expect(codes({ near: { cloudMid: 95, cloudHigh: 95 } })).toContain('canvas_heavy');
    expect(codes({ near: { cloudHigh: 18 } })).toContain('canvas_thin');
  });

  it('partly blocked path is reported', () => {
    expect(codes({ near: { cloudHigh: 50 }, far: { cloudLow: 40 } })).toContain(
      'light_path_partly_blocked',
    );
  });
});

/* ------------------------------------------------------------------ */
/* Properties: invariants that must hold for ANY input.               */
/* ------------------------------------------------------------------ */
const pctArb = fc.double({ min: 0, max: 100, noNaN: true });
const nullablePct = fc.option(pctArb, { nil: null });
const pointArb = (distanceKm: number): fc.Arbitrary<PointConditions> =>
  fc.record({
    distanceKm: fc.constant(distanceKm),
    cloudLow: distanceKm === 0 ? pctArb : nullablePct,
    cloudMid: nullablePct,
    cloudHigh: nullablePct,
    humidity: nullablePct,
    visibilityM: fc.option(fc.double({ min: 0, max: 80_000, noNaN: true }), { nil: null }),
    precipMm: fc.option(fc.double({ min: 0, max: 30, noNaN: true }), { nil: null }),
    recentPrecipMm: fc.option(fc.double({ min: 0, max: 60, noNaN: true }), { nil: null }),
  });
const snapshotArb: fc.Arbitrary<ModelSnapshot> = fc
  .tuple(...[0, 25, 50, 100, 200, 300].map(pointArb))
  .map((points) => ({ model: 'ecmwf_ifs025', points }));
const airArb = fc.record({
  aod: fc.option(fc.double({ min: 0, max: 3, noNaN: true }), { nil: null }),
  dust: fc.constant(null),
  pm25: fc.constant(null),
});

describe('properties', () => {
  it('score is always a finite number in [0, 100]', () => {
    fc.assert(
      fc.property(snapshotArb, airArb, (s, air) => {
        const r = scoreSnapshot(s, air);
        expect(r).not.toBeNull();
        expect(Number.isFinite(r!.score)).toBe(true);
        expect(r!.score).toBeGreaterThanOrEqual(0);
        expect(r!.score).toBeLessThanOrEqual(100);
      }),
    );
  });

  it('more low cloud on the western light path never raises the score', () => {
    fc.assert(
      fc.property(snapshotArb, airArb, pctArb, (s, air, extra) => {
        const more: ModelSnapshot = {
          ...s,
          points: s.points.map((p) =>
            p.distanceKm >= 50 && p.cloudLow !== null
              ? { ...p, cloudLow: Math.min(100, p.cloudLow + extra) }
              : p,
          ),
        };
        expect(scoreSnapshot(more, air)!.score).toBeLessThanOrEqual(
          scoreSnapshot(s, air)!.score + 1e-9,
        );
      }),
    );
  });

  it('more low cloud overhead never raises the score', () => {
    fc.assert(
      fc.property(snapshotArb, airArb, pctArb, (s, air, extra) => {
        const [obs, ...rest] = s.points as [PointConditions, ...PointConditions[]];
        const more = {
          ...s,
          points: [{ ...obs, cloudLow: Math.min(100, obs.cloudLow! + extra) }, ...rest],
        };
        expect(scoreSnapshot(more, air)!.score).toBeLessThanOrEqual(
          scoreSnapshot(s, air)!.score + 1e-9,
        );
      }),
    );
  });

  it('higher humidity never raises the score', () => {
    fc.assert(
      fc.property(snapshotArb, airArb, pctArb, (s, air, rh) => {
        const [obs, ...rest] = s.points as [PointConditions, ...PointConditions[]];
        const base = obs.humidity ?? 0;
        const wetter = { ...s, points: [{ ...obs, humidity: Math.max(base, rh) }, ...rest] };
        const drier = { ...s, points: [{ ...obs, humidity: base }, ...rest] };
        expect(scoreSnapshot(wetter, air)!.score).toBeLessThanOrEqual(
          scoreSnapshot(drier, air)!.score + 1e-9,
        );
      }),
    );
  });

  it('ensemble score lies between the lowest and highest model score', () => {
    fc.assert(
      fc.property(fc.array(snapshotArb, { minLength: 1, maxLength: 3 }), airArb, (snaps, air) => {
        const r = scoreEnsemble(snaps, air);
        const s = r.perModel.map((m) => m.score);
        expect(r.score).toBeGreaterThanOrEqual(Math.floor(Math.min(...s)));
        expect(r.score).toBeLessThanOrEqual(Math.ceil(Math.max(...s)));
        expect(r.confidence).toBeGreaterThanOrEqual(0);
        expect(r.confidence).toBeLessThanOrEqual(1);
      }),
    );
  });

  it('the weights blend sums to 1, so a perfect day scores exactly 100', () => {
    const { canvas, clarity, precip } = DEFAULT_WEIGHTS.blend;
    expect(canvas + clarity + precip).toBeCloseTo(1, 12);
    expect(combine({ lightPath: 1, overhead: 0, canvas: 1, clarity: 1, precip: 1 })).toBeCloseTo(
      100,
    );
  });
});

/* ------------------------------------------------------------------ */
/* Ensemble behaviour, data gaps, and the small factor functions.     */
/* ------------------------------------------------------------------ */
describe('ensemble', () => {
  it('confidence drops when models disagree', () => {
    const agree = scoreEnsemble(
      [
        snapshot({ near: { cloudHigh: 50 } }),
        snapshot({ near: { cloudHigh: 50 } }, 'gfs_seamless'),
      ],
      CLEAN_AIR,
    );
    const disagree = scoreEnsemble(
      [snapshot({ near: { cloudHigh: 50 } }), snapshot({ far: { cloudLow: 100 } }, 'gfs_seamless')],
      CLEAN_AIR,
    );
    expect(agree.confidence).toBe(1);
    expect(disagree.confidence).toBeLessThan(0.5);
    expect(disagree.reasons.map((r) => r.code)).toContain('models_disagree');
  });

  it('skips models without observer cloud data and lowers confidence', () => {
    const missing = snapshot({ observer: { cloudLow: null } }, 'gfs_seamless');
    const r = scoreEnsemble([snapshot({ near: { cloudHigh: 50 } }), missing], CLEAN_AIR);
    expect(r.perModel).toHaveLength(1);
    expect(r.confidence).toBe(0.5);
  });

  it('throws InsufficientDataError when no model is usable', () => {
    expect(() => scoreEnsemble([snapshot({ observer: { cloudLow: null } })], CLEAN_AIR)).toThrow(
      InsufficientDataError,
    );
  });

  it('assumes a half-blocked path when the far points have no data', () => {
    const s = snapshot({ far: { cloudLow: null }, near: { cloudLow: null } });
    const obsOnly = {
      ...s,
      points: s.points.map((p) => (p.distanceKm === 0 ? { ...p, cloudLow: 0 } : p)),
    };
    const r = scoreSnapshot(obsOnly, CLEAN_AIR)!;
    expect(r.factors.blockage).toBeNull();
    expect(r.factors.lightPath).toBeCloseTo(lightPathFactor(0.5, DEFAULT_WEIGHTS));
  });

  it('a snapshot without an observer point is unusable', () => {
    expect(scoreSnapshot({ model: 'ecmwf_ifs025', points: [point(100)] }, CLEAN_AIR)).toBeNull();
  });

  it('flags unknown aerosol data', () => {
    const r = scoreEnsemble([snapshot({})], { aod: null, dust: null, pm25: null });
    expect(r.reasons.map((x) => x.code)).toContain('aerosol_unknown');
  });

  it('uses the wettest precipitation state across models', () => {
    const r = scoreEnsemble(
      [snapshot({}), snapshot({ observer: { precipMm: 3 } }, 'gfs_seamless')],
      CLEAN_AIR,
    );
    expect(r.factors.precipState).toBe('raining');
  });
});

describe('factor functions', () => {
  it('labelFor thresholds', () => {
    expect([0, 29, 30, 47, 48, 64, 65, 92, 93, 100].map(labelFor)).toEqual([
      'hidden',
      'hidden',
      'dull',
      'dull',
      'fair',
      'fair',
      'good',
      'good',
      'spectacular',
      'spectacular',
    ]);
  });
  it('canvas bell peaks at the ideal coverage', () => {
    expect(canvasFactor(0.5, DEFAULT_WEIGHTS)).toBe(1);
    expect(canvasFactor(0, DEFAULT_WEIGHTS)).toBeLessThan(0.35);
    expect(canvasFactor(0, DEFAULT_WEIGHTS)).toBeGreaterThanOrEqual(DEFAULT_WEIGHTS.canvasFloor);
  });
  it('clean air is best; tropospheric haze mutes colours (Corfidi)', () => {
    expect(aerosolFactor(0)).toBe(1);
    expect(aerosolFactor(0.15)).toBe(1);
    expect(aerosolFactor(0.4)).toBeCloseTo(0.75);
    expect(aerosolFactor(1.5)).toBe(0.4);
    expect(aerosolFactor(null)).toBe(0.85);
  });
  it('property: more aerosol never helps', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 3, noNaN: true }),
        fc.double({ min: 0, max: 3, noNaN: true }),
        (a, b) => {
          expect(aerosolFactor(Math.max(a, b))).toBeLessThanOrEqual(aerosolFactor(Math.min(a, b)));
        },
      ),
    );
  });
  it('humidity and visibility factors', () => {
    expect(humidityFactor(null)).toBe(1);
    expect(humidityFactor(100)).toBe(0.6);
    expect(visibilityFactor(null)).toBe(1);
    expect(visibilityFactor(1000)).toBe(0.3);
  });
  it('precipitation states', () => {
    expect(precipState(point(0, { precipMm: null }))).toBe('unknown');
    expect(precipState(point(0, { precipMm: 0.3 }))).toBe('drizzle');
    expect(precipState(point(0, { precipMm: 0, recentPrecipMm: null }))).toBe('dry');
    expect(precipFactor('drizzle')).toBe(0.5);
    expect(precipFactor('unknown')).toBe(precipFactor('dry'));
  });
  it('mid cloud counts partially as blocking', () => {
    const pts = [point(0), point(200, { cloudMid: 100 })];
    expect(lightPathBlockage(pts, DEFAULT_WEIGHTS)).toBeCloseTo(DEFAULT_WEIGHTS.midBlockingFactor);
  });
  it('explain puts rain first', () => {
    const f = scoreEnsemble([snapshot({ observer: { precipMm: 5 } })], CLEAN_AIR).factors;
    expect(explain(f, { disagree: false, aerosolKnown: true })[0]?.code).toBe('raining');
  });
});
