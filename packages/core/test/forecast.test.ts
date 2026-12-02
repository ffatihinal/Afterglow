import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { forecastRequestSchema, forecastSunset, NoSunsetError } from '../src/index.js';

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const fakeFetch = vi.fn((url: string) =>
  Promise.resolve(
    new Response(
      fixture(url.includes('air-quality') ? 'istanbul-air.json' : 'istanbul-forecast.json'),
    ),
  ),
);

describe('forecastSunset (end-to-end on recorded data)', () => {
  it('produces a complete, explainable forecast for Istanbul', async () => {
    const f = await forecastSunset(
      { lat: '40.98', lon: '29.03', date: '2026-11-20' },
      { fetch: fakeFetch, retries: 0 },
    );
    expect(f.sun.sunset.toISOString()).toMatch(/^2026-11-20T14:4/);
    expect(f.samples).toHaveLength(6);
    expect(f.snapshots).toHaveLength(3);
    expect(f.result.score).toBeGreaterThanOrEqual(0);
    expect(f.result.score).toBeLessThanOrEqual(100);
    expect(f.result.perModel.length).toBeGreaterThan(0);
    expect(f.result.reasons.length).toBeGreaterThan(0);
    expect(f.warnings).toEqual([]);
    // Snapshot the outcome so any change to the algorithm is a *visible*, reviewed diff.
    expect({
      score: f.result.score,
      label: f.result.label,
      reasons: f.result.reasons,
    }).toMatchSnapshot();
  });

  it('rejects polar night with a typed error', async () => {
    await expect(
      forecastSunset({ lat: 78.2, lon: 15.6, date: '2026-12-21' }, { fetch: fakeFetch }),
    ).rejects.toThrow(NoSunsetError);
  });
});

describe('forecastRequestSchema (untrusted input)', () => {
  it.each([
    [{ lat: 91, lon: 0, date: '2026-01-01' }],
    [{ lat: 0, lon: -181, date: '2026-01-01' }],
    [{ lat: 'abc', lon: 0, date: '2026-01-01' }],
    [{ lat: 0, lon: 0, date: '01/01/2026' }],
    [{ lat: 0, lon: 0, date: '2026-13-45' }],
    [{ lat: 0, lon: 0 }],
    [{ lat: 'Infinity', lon: 0, date: '2026-01-01' }],
  ])('rejects %j', (input) => {
    expect(forecastRequestSchema.safeParse(input).success).toBe(false);
  });

  it('coerces numeric strings from query parameters', () => {
    expect(forecastRequestSchema.parse({ lat: '41.0', lon: '29', date: '2026-01-01' })).toEqual({
      lat: 41,
      lon: 29,
      date: '2026-01-01',
    });
  });
});
