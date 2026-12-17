import { forecastSunset, getSunsetInfo } from '@afterglow/core';
import { subscriptionFromRequest } from '@/server/auth';
import { getContext } from '@/server/context';
import { fail, jsonNoStore, readJsonBody } from '@/server/http';
import { measured } from '@/server/metrics';
import { ratingSchema } from '@/server/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HOUR = 3600_000;

/**
 * "Nasıldı?" — rate tonight's sunset 1–5 (threat model T9): needs a manage token, one rating
 * per subscription per local date, and only from 1 h before sunset to 24 h after it.
 * The rating is stored with what we predicted, which is what Phase 4 calibration needs.
 */
export async function POST(request: Request) {
  const ctx = getContext();
  if (!ctx) return fail(503, 'not_configured');
  const sub = await subscriptionFromRequest(request, ctx.db);
  if (!sub) return fail(404, 'not_found');

  const body = await readJsonBody(request, 1024);
  if (!body.ok) return body.response;
  const input = ratingSchema.safeParse(body.value);
  if (!input.success) return fail(400, 'invalid_request');
  const { date, rating } = input.data;

  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const sun = getSunsetInfo({ lat: sub.lat, lon: sub.lon }, { year: y, month: m, day: d });
  if (!sun) return fail(422, 'no_sunset');
  const now = Date.now();
  const sunset = sun.sunset.getTime();
  if (now < sunset - HOUR || now > sunset + 24 * HOUR) return fail(422, 'outside_window');

  let prediction;
  try {
    prediction = await measured('forecast', () =>
      forecastSunset({ lat: sub.lat, lon: sub.lon, date }),
    );
  } catch {
    return fail(502, 'upstream');
  }
  const result = await ctx.db.insertRating({
    subscriptionId: sub.id,
    localDate: date,
    rating,
    score: prediction.result.rawScore,
    factors: { ...prediction.result.factors, confidence: prediction.result.confidence },
    lat: sub.lat,
    lon: sub.lon,
  });
  if (result === 'duplicate') return fail(409, 'already_rated');
  return jsonNoStore({ ok: true }, 201);
}
