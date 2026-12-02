import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  buildAirQualityUrl,
  buildForecastUrl,
  fetchSunsetWeather,
  parseLocations,
  sampleAlongAzimuth,
  toSnapshots,
  WEATHER_MODELS,
  WeatherApiError,
} from '../src/index.js';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const meta = fixture('istanbul-meta.json') as {
  location: { lat: number; lon: number };
  sunset: string;
  azimuthDeg: number;
};
const sunset = new Date(meta.sunset);
const samples = sampleAlongAzimuth(meta.location, meta.azimuthDeg);

describe('URL builders', () => {
  it('requests all sample points and models in one call', () => {
    const url = new URL(buildForecastUrl(samples, sunset));
    expect(url.searchParams.get('latitude')?.split(',')).toHaveLength(samples.length);
    expect(url.searchParams.get('models')).toBe(WEATHER_MODELS.join(','));
    expect(url.searchParams.get('timezone')).toBe('GMT');
    expect(url.searchParams.get('start_date')).toBe('2026-11-20');
  });
  it('air quality is requested for the observer only', () => {
    const url = new URL(buildAirQualityUrl(meta.location, sunset));
    expect(url.searchParams.get('latitude')).toBe('40.98');
    expect(url.searchParams.get('hourly')).toContain('aerosol_optical_depth');
  });
});

describe('parseLocations', () => {
  it('accepts a recorded real response', () => {
    expect(parseLocations(fixture('istanbul-forecast.json'))).toHaveLength(samples.length);
  });
  it('wraps a single-location object into an array', () => {
    expect(parseLocations(fixture('istanbul-air.json'))).toHaveLength(1);
  });
  it('surfaces API error bodies', () => {
    expect(() => parseLocations({ error: true, reason: 'Latitude must be in range' })).toThrow(
      expect.objectContaining({ kind: 'api', message: 'Latitude must be in range' }) as Error,
    );
  });
  it.each([
    ['not an object', 'nope'],
    ['empty array', []],
    [
      'non-UTC offset',
      { latitude: 1, longitude: 1, utc_offset_seconds: 3600, hourly: { time: [] } },
    ],
    [
      'series length mismatch',
      {
        latitude: 1,
        longitude: 1,
        utc_offset_seconds: 0,
        hourly: { time: ['2026-01-01T00:00'], x: [1, 2] },
      },
    ],
    [
      'string where a number belongs',
      {
        latitude: 1,
        longitude: 1,
        utc_offset_seconds: 0,
        hourly: { time: ['2026-01-01T00:00'], x: ['5'] },
      },
    ],
  ])('rejects %s', (_name, body) => {
    expect(() => parseLocations(body)).toThrow(WeatherApiError);
  });
});

describe('toSnapshots (recorded Istanbul data)', () => {
  const snaps = toSnapshots(parseLocations(fixture('istanbul-forecast.json')), samples, sunset);

  it('produces one snapshot per model with one entry per sample point', () => {
    expect(snaps.map((s) => s.model)).toEqual([...WEATHER_MODELS]);
    for (const s of snaps) {
      expect(s.points.map((p) => p.distanceKm)).toEqual(samples.map((p) => p.distanceKm));
    }
  });

  it('yields cloud values within 0–100 and keeps missing fields as null', () => {
    for (const p of snaps.flatMap((s) => s.points)) {
      for (const v of [p.cloudLow, p.cloudMid, p.cloudHigh]) {
        expect(v).not.toBeNull();
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
    // ECMWF does not publish visibility on Open-Meteo — must be null, not 0.
    expect(snaps[0]?.points[0]?.visibilityM).toBeNull();
  });

  it('rejects a location count that does not match the samples', () => {
    expect(() => toSnapshots([], samples, sunset)).toThrow(WeatherApiError);
  });
});

describe('fetchSunsetWeather', () => {
  const okResponse = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)));
  const routes = (air: () => Promise<Response>) =>
    vi.fn((url: string) =>
      url.includes('air-quality') ? air() : okResponse(fixture('istanbul-forecast.json')),
    );
  const fast = { sleep: () => Promise.resolve(), retries: 0 };

  it('combines forecast and air quality', async () => {
    const fetch = routes(() => okResponse(fixture('istanbul-air.json')));
    const res = await fetchSunsetWeather(samples, sunset, { fetch, ...fast });
    expect(res.snapshots).toHaveLength(3);
    expect(res.air.aod).toBeGreaterThan(0);
    expect(res.warnings).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('degrades gracefully when air quality fails', async () => {
    const fetch = routes(() => Promise.reject(new TypeError('ECONNRESET')));
    const res = await fetchSunsetWeather(samples, sunset, { fetch, ...fast });
    expect(res.air).toEqual({ aod: null, dust: null, pm25: null });
    expect(res.warnings[0]).toMatch(/air quality unavailable/);
  });

  it('degrades gracefully when air quality returns garbage', async () => {
    const fetch = routes(() => okResponse({ hello: 'world' }));
    const res = await fetchSunsetWeather(samples, sunset, { fetch, ...fast });
    expect(res.air.aod).toBeNull();
    expect(res.warnings).toHaveLength(1);
  });

  it('fails when the main forecast fails', async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response('{}', { status: 500 })));
    await expect(fetchSunsetWeather(samples, sunset, { fetch, ...fast })).rejects.toThrow(
      WeatherApiError,
    );
  });

  it('requires at least one sample', async () => {
    await expect(fetchSunsetWeather([], sunset)).rejects.toThrow(RangeError);
  });
});
