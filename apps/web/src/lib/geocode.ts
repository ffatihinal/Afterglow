import { z } from 'zod';

export interface Place {
  readonly name: string;
  readonly detail: string;
  readonly lat: number;
  readonly lon: number;
  /** IANA time zone of the place, used to show local sunset times. */
  readonly timezone: string;
}

const responseSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        timezone: z.string().optional(),
        admin1: z.string().optional(),
        country: z.string().optional(),
      }),
    )
    .optional(),
});

export function parseGeocode(body: unknown): Place[] {
  const parsed = responseSchema.parse(body);
  return (parsed.results ?? []).map((r) => ({
    name: r.name,
    detail: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
    timezone: r.timezone ?? 'UTC',
  }));
}

/** Open-Meteo geocoding (free, no key, CORS-enabled). */
export async function searchPlaces(
  query: string,
  lang: string,
  signal?: AbortSignal,
  fetchFn: typeof fetch = fetch,
): Promise<Place[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', q);
  url.searchParams.set('count', '6');
  url.searchParams.set('language', lang);
  url.searchParams.set('format', 'json');
  const res = await fetchFn(url, signal ? { signal } : {});
  if (!res.ok) throw new Error(`geocoding HTTP ${res.status}`);
  return parseGeocode(await res.json());
}

export const DEFAULT_PLACE: Place = {
  name: 'İstanbul',
  detail: 'Türkiye',
  lat: 41.0138,
  lon: 28.9497,
  timezone: 'Europe/Istanbul',
};
