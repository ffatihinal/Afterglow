// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/geocode/route';

afterEach(() => {
  vi.unstubAllGlobals();
});

const call = (qs: string) => GET(new Request(`https://afterglow.test/api/geocode?${qs}`));

describe('GET /api/geocode (privacy proxy)', () => {
  it('forwards only the query and language, returns normalised places with a long CDN cache', async () => {
    const upstream = vi.fn((_u: URL, _i?: RequestInit) =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            results: [
              {
                name: 'Moda',
                latitude: 40.98,
                longitude: 29.03,
                timezone: 'Europe/Istanbul',
                admin1: 'İstanbul',
                country: 'Türkiye',
              },
            ],
          }),
        ),
      ),
    );
    vi.stubGlobal('fetch', upstream);
    const res = await call('q=Moda&lang=tr');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      places: [
        {
          name: 'Moda',
          detail: 'İstanbul, Türkiye',
          lat: 40.98,
          lon: 29.03,
          timezone: 'Europe/Istanbul',
        },
      ],
    });
    expect(res.headers.get('cache-control')).toContain('s-maxage=86400');
    const [url, init] = upstream.mock.calls[0]!;
    expect(url.searchParams.get('name')).toBe('Moda');
    expect(url.searchParams.get('language')).toBe('tr');
    // No client headers (IP, cookies, user agent) are forwarded to the third party.
    expect(init?.headers).toBeUndefined();
  });

  it.each(['q=a', 'q=' + 'x'.repeat(65), 'lang=tr', 'q=Moda&lang=de'])('400 for %s', async (qs) => {
    vi.stubGlobal('fetch', vi.fn());
    expect((await call(qs)).status).toBe(400);
  });

  it('502 when the geocoder fails or returns garbage', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('nope', { status: 500 }))),
    );
    expect((await call('q=Moda')).status).toBe(502);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(JSON.stringify({ results: 'x' })))),
    );
    expect((await call('q=Moda')).status).toBe(502);
  });
});
