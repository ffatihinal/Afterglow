import {
  forecastRequestSchema,
  forecastSunset,
  InsufficientDataError,
  NoSunsetError,
  WeatherApiError,
} from '@afterglow/core';
import { NextResponse } from 'next/server';
import type { ApiError, ForecastDto } from '@/lib/api';
import { toMapPoints } from '@/lib/points';
import { measured } from '@/server/metrics';

export const runtime = 'nodejs';

/** Rounding coordinates to ~1 km keeps the CDN cache effective and avoids storing precise locations. */
const round2 = (x: number) => Math.round(x * 100) / 100;

function fail(status: number, error: string, message: string) {
  return NextResponse.json<ApiError>({ error, message }, { status });
}

export async function GET(request: Request) {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = forecastRequestSchema.safeParse(params);
  if (!parsed.success) {
    return fail(400, 'invalid_request', parsed.error.issues.map((i) => i.message).join('; '));
  }
  const { lat, lon, date } = parsed.data;

  try {
    const f = await measured('forecast', () =>
      forecastSunset({ lat: round2(lat), lon: round2(lon), date }),
    );
    const body: ForecastDto = {
      date,
      sunsetIso: f.sun.sunset.toISOString(),
      azimuthDeg: f.sun.azimuthDeg,
      goldenHourIso: f.sun.goldenHourStart.toISOString(),
      civilDuskIso: f.sun.civilDusk.toISOString(),
      score: f.result.score,
      label: f.result.label,
      confidence: f.result.confidence,
      reasons: f.result.reasons,
      factors: f.result.factors,
      points: toMapPoints(f.samples, f.snapshots),
      warnings: f.warnings,
    };
    // Forecasts change slowly: let the CDN reuse one for 30 min, serve stale for 2 h while revalidating.
    return NextResponse.json(body, {
      headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=7200' },
    });
  } catch (err) {
    if (err instanceof NoSunsetError) return fail(422, 'no_sunset', err.message);
    if (err instanceof InsufficientDataError) return fail(503, 'no_data', err.message);
    if (err instanceof WeatherApiError) {
      console.error('weather upstream error', err.kind, err.status);
      return fail(502, 'upstream', 'weather provider is unavailable');
    }
    console.error('unexpected error', err);
    return fail(500, 'internal', 'unexpected error');
  }
}
