import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  cloudIlluminationLimitDeg,
  destination,
  EARTH_RADIUS_KM,
  haversineKm,
  initialBearing,
  normalizeLon,
  sampleAlongAzimuth,
  tangentRayDistanceKm,
} from '../src/index.js';

const quarter = (Math.PI * EARTH_RADIUS_KM) / 2;

describe('destination', () => {
  it('moves a quarter of the globe east along the equator', () => {
    const p = destination({ lat: 0, lon: 0 }, 90, quarter);
    expect(p.lat).toBeCloseTo(0, 6);
    expect(p.lon).toBeCloseTo(90, 6);
  });

  it('reaches the pole going north', () => {
    expect(destination({ lat: 0, lon: 10 }, 0, quarter).lat).toBeCloseTo(90, 6);
  });

  it('wraps across the antimeridian', () => {
    const p = destination({ lat: 0, lon: 179 }, 90, 222.39); // ~2° east
    expect(p.lon).toBeCloseTo(-179, 2);
  });

  it('property: distance and bearing round-trip through haversine/initialBearing', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -70, max: 70, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        fc.double({ min: 0, max: 359.9, noNaN: true }),
        fc.double({ min: 1, max: 1000, noNaN: true }),
        (lat, lon, bearing, d) => {
          const start = { lat, lon };
          const end = destination(start, bearing, d);
          expect(haversineKm(start, end)).toBeCloseTo(d, 6);
          const b = initialBearing(start, end);
          const diff = Math.abs(((b - bearing + 540) % 360) - 180);
          expect(diff).toBeLessThan(1e-6);
        },
      ),
    );
  });
});

describe('normalizeLon', () => {
  it.each([
    [190, -170],
    [-190, 170],
    [360, 0],
    [45, 45],
  ])('%d → %d', (input, expected) => {
    expect(normalizeLon(input)).toBeCloseTo(expected, 9);
  });
});

describe('atmospheric geometry', () => {
  it('a grazing ray reaches 10 km altitude ~357 km away', () => {
    expect(tangentRayDistanceKm(10)).toBeCloseTo(357, 0);
  });
  it('a 10 km cirrus deck stays lit until the sun is ~3.2° below the horizon', () => {
    expect(cloudIlluminationLimitDeg(10)).toBeCloseTo(3.2, 1);
  });
});

describe('sampleAlongAzimuth', () => {
  it('starts at the observer and spaces points at the requested distances', () => {
    const obs = { lat: 41, lon: 29 };
    const pts = sampleAlongAzimuth(obs, 270);
    expect(pts[0]).toEqual({ ...obs, distanceKm: 0 });
    for (const p of pts) expect(haversineKm(obs, p)).toBeCloseTo(p.distanceKm, 6);
    // Due west → longitude decreases
    expect(pts.at(-1)?.lon).toBeLessThan(29);
  });
  it('rejects invalid distances', () => {
    expect(() => sampleAlongAzimuth({ lat: 0, lon: 0 }, 0, [-1])).toThrow(RangeError);
    expect(() => sampleAlongAzimuth({ lat: 0, lon: 0 }, 0, [Number.NaN])).toThrow(RangeError);
  });
});
