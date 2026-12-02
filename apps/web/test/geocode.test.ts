import { describe, expect, it, vi } from 'vitest';
import { parseGeocode, searchPlaces } from '@/lib/geocode';

const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)));

describe('parseGeocode', () => {
  it('maps results to places', () => {
    const [p] = parseGeocode({
      results: [
        {
          name: 'Kadıköy',
          latitude: 40.99,
          longitude: 29.03,
          timezone: 'Europe/Istanbul',
          admin1: 'İstanbul',
          country: 'Türkiye',
        },
      ],
    });
    expect(p).toEqual({
      name: 'Kadıköy',
      detail: 'İstanbul, Türkiye',
      lat: 40.99,
      lon: 29.03,
      timezone: 'Europe/Istanbul',
    });
  });
  it('treats a missing results field as "no matches"', () => {
    expect(parseGeocode({ generationtime_ms: 1 })).toEqual([]);
  });
  it('falls back to UTC when the API omits the time zone', () => {
    expect(parseGeocode({ results: [{ name: 'X', latitude: 1, longitude: 2 }] })[0]?.timezone).toBe(
      'UTC',
    );
  });
  it.each([
    [{ results: [{ name: 'Bad', latitude: 123, longitude: 0 }] }],
    [{ results: [{ name: 'Bad', latitude: 'x', longitude: 0 }] }],
    [{ results: 'nope' }],
  ])('rejects malformed payload %j', (body) => {
    expect(() => parseGeocode(body)).toThrow();
  });
});

describe('searchPlaces', () => {
  it('does not call the network for queries shorter than 2 characters', async () => {
    const fetchFn = vi.fn();
    expect(await searchPlaces(' a ', 'en', undefined, fetchFn)).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it('calls our own /api/geocode proxy (never the third party) with query and language', async () => {
    let captured = '';
    const fetchFn = (u: string) => {
      captured = u;
      return ok({ places: [] });
    };
    await searchPlaces('Çanakkale & co', 'tr', undefined, fetchFn as unknown as typeof fetch);
    const url = new URL(captured, 'http://localhost');
    expect(url.pathname).toBe('/api/geocode');
    expect(url.searchParams.get('q')).toBe('Çanakkale & co');
    expect(url.searchParams.get('lang')).toBe('tr');
    expect(captured).not.toContain('open-meteo');
  });
  it('validates the proxy response', async () => {
    const fetchFn = () =>
      ok({ places: [{ name: 'X', detail: '', lat: 999, lon: 0, timezone: 'UTC' }] });
    await expect(
      searchPlaces('Xx', 'en', undefined, fetchFn as unknown as typeof fetch),
    ).rejects.toThrow();
  });
  it('throws on HTTP errors', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response('', { status: 503 })));
    await expect(
      searchPlaces('Paris', 'en', undefined, fetchFn as unknown as typeof fetch),
    ).rejects.toThrow(/503/);
  });
});
