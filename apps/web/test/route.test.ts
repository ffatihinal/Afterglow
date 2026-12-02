// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

class NoSunsetError extends Error {
  override readonly name = 'NoSunsetError';
}
class InsufficientDataError extends Error {
  override readonly name = 'InsufficientDataError';
}
class WeatherApiError extends Error {
  override readonly name = 'WeatherApiError';
  kind = 'http';
  status = 503;
}

const forecastSunset = vi.fn();
vi.mock('@afterglow/core', async () => {
  const actual = await vi.importActual<typeof import('@afterglow/core')>('@afterglow/core');
  return { ...actual, forecastSunset, NoSunsetError, InsufficientDataError, WeatherApiError };
});

const { GET } = await import('@/app/api/forecast/route');
const call = (qs: string) => GET(new Request(`http://x/api/forecast?${qs}`));
const VALID = 'lat=40.98&lon=29.03&date=2026-12-02';

const result = {
  sun: {
    sunset: new Date('2026-12-02T14:38:00Z'),
    azimuthDeg: 241,
    goldenHourStart: new Date('2026-12-02T13:55:00Z'),
    civilDusk: new Date('2026-12-02T15:08:00Z'),
  },
  samples: [{ lat: 40.98, lon: 29.03, distanceKm: 0 }],
  snapshots: [],
  result: { score: 70, label: 'good', confidence: 0.9, reasons: [], factors: {} },
  warnings: [],
};

beforeEach(() => {
  forecastSunset.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('GET /api/forecast', () => {
  it('returns the forecast with cache headers', async () => {
    forecastSunset.mockResolvedValue(result);
    const res = await call(VALID);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('s-maxage=1800');
    const body = (await res.json()) as { score: number; sunsetIso: string; points: unknown[] };
    expect(body.score).toBe(70);
    expect(body.sunsetIso).toBe('2026-12-02T14:38:00.000Z');
    expect(body.points).toHaveLength(1);
  });

  it('rounds coordinates to ~1 km before calling the engine (privacy + cache hits)', async () => {
    forecastSunset.mockResolvedValue(result);
    await call('lat=40.98765&lon=29.03456&date=2026-12-02');
    expect(forecastSunset).toHaveBeenCalledWith({ lat: 40.99, lon: 29.03, date: '2026-12-02' });
  });

  it.each([
    ['lat=999&lon=0&date=2026-12-02'],
    ['lat=0&lon=0&date=02-12-2026'],
    ['lat=abc&lon=0&date=2026-12-02'],
    ['lon=0&date=2026-12-02'],
    [''],
  ])('400 for invalid input: %s', async (qs) => {
    const res = await call(qs);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe('invalid_request');
    expect(forecastSunset).not.toHaveBeenCalled();
  });

  it.each([
    [new NoSunsetError('polar'), 422, 'no_sunset'],
    [new InsufficientDataError('none'), 503, 'no_data'],
    [new WeatherApiError('down'), 502, 'upstream'],
    [new Error('boom'), 500, 'internal'],
  ])('maps %o to HTTP %i', async (err, status, code) => {
    forecastSunset.mockRejectedValue(err);
    const res = await call(VALID);
    expect(res.status).toBe(status);
    expect(((await res.json()) as { error: string }).error).toBe(code);
  });

  it('never leaks internal error details to the client', async () => {
    forecastSunset.mockRejectedValue(new Error('secret db password hunter2'));
    const text = await (await call(VALID)).text();
    expect(text).not.toContain('hunter2');
  });
});
