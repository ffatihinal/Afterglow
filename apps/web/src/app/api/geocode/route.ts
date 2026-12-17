import { NextResponse } from 'next/server';
import { parseGeocode } from '@/lib/geocode';
import { measured } from '@/server/metrics';
import { geocodeQuerySchema } from '@/server/schemas';

export const runtime = 'nodejs';

/**
 * Place-name search, proxied through our server so the user's IP address is not sent to a
 * third party (threat model §8). Results are cached by the CDN for a day: place names do
 * not change, and caching protects the free upstream quota.
 */
export async function GET(request: Request) {
  const parsed = geocodeQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  const { q, lang } = parsed.data;

  const upstream = new URL('https://geocoding-api.open-meteo.com/v1/search');
  upstream.searchParams.set('name', q);
  upstream.searchParams.set('count', '6');
  upstream.searchParams.set('language', lang);
  upstream.searchParams.set('format', 'json');

  try {
    const res = await measured('geocode', async () => {
      const r = await fetch(upstream, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error(`upstream ${r.status}`);
      return r;
    });
    const places = parseGeocode(await res.json());
    return NextResponse.json(
      { places },
      { headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } },
    );
  } catch {
    return NextResponse.json({ error: 'upstream' }, { status: 502 });
  }
}
