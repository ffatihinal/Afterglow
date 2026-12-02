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
  it('sends the query and language, URL-encoded', async () => {
    let captured = '';
    const fetchFn = (u: URL) => {
      captured = u.toString();
      return ok({ results: [] });
    };
    await searchPlaces('Çanakkale & co', 'tr', undefined, fetchFn as unknown as typeof fetch);
    const url = new URL(captured);
    expect(url.searchParams.get('name')).toBe('Çanakkale & co');
    expect(url.searchParams.get('language')).toBe('tr');
  });
  it('throws on HTTP errors', async () => {
    const fetchFn = vi.fn(() => Promise.resolve(new Response('', { status: 503 })));
    await expect(
      searchPlaces('Paris', 'en', undefined, fetchFn as unknown as typeof fetch),
    ).rejects.toThrow(/503/);
  });
});
