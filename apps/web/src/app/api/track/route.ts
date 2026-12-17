import { createHash } from 'node:crypto';
import { z } from 'zod';
import { getContext } from '@/server/context';
import { fail, noContent, readJsonBody } from '@/server/http';
import { record, statsNow } from '@/server/metrics';
import { clientIp, rateLimitKey, windowStart } from '@/server/rate-limit';
import { roundCoord } from '@/server/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HITS_PER_HOUR = 200;

const eventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['client_error', 'subscribe_click']) }).strict(),
  z
    .object({
      type: z.literal('view'),
      lang: z.enum(['tr', 'en']),
      /** Random id from the browser; only sent after the visitor agreed to keep one. */
      visitorId: z.string().uuid().optional(),
      place: z
        .object({
          name: z.string().trim().min(1).max(80),
          lat: z.number().min(-90).max(90),
          lon: z.number().min(-180).max(180),
        })
        .strict()
        .optional(),
    })
    .strict(),
]);

const digest = (...parts: string[]) =>
  createHash('sha256').update(parts.join('\u0000'), 'utf8').digest();

/**
 * Visit and query counting (ADR 0007). Visitors are identified only after they agreed; everyone
 * else only moves anonymous totals. The IP and user agent are hashed here, never stored.
 */
export async function POST(request: Request) {
  const ctx = getContext();
  if (!ctx) return noContent();
  const agent = request.headers.get('user-agent') ?? '';
  if (/bot|crawl|spider|headless|preview/i.test(agent)) return noContent();

  const body = await readJsonBody(request, 1024);
  if (!body.ok) return body.response;
  const input = eventSchema.safeParse(body.value);
  if (!input.success) return fail(400, 'invalid_request');

  const now = new Date();
  const ip = clientIp(request.headers);
  const salt = ctx.env.RATE_LIMIT_SALT;
  try {
    const hits = await ctx.db.hitRateLimit(
      rateLimitKey(`track:${ip}`, salt, now),
      windowStart(now),
    );
    if (hits > HITS_PER_HOUR) return fail(429, 'rate_limited');
  } catch {
    return noContent(); // statistics are never worth an error in the visitor's console
  }

  const { date, hour } = statsNow(now);
  const event = input.data;
  if (event.type !== 'view') {
    record((db) => db.bumpCounter(date, event.type, 0));
    return noContent();
  }

  const { visitorId, place } = event;
  // Aggregate counts carry no identifier, so they are kept for everyone.
  record((db) => db.bumpCounter(date, 'pageview', 0));
  if (place) record((db) => db.bumpCounter(date, `hour_${String(hour).padStart(2, '0')}`, 0));

  // Without the visitor's agreement nothing identifying is derived from the request (ADR 0007).
  if (!visitorId) {
    if (place) record((db) => db.bumpCounter(date, 'query_anon', 0));
    return noContent();
  }

  const today = digest(salt, 'day', date, ip, agent);
  record((db) =>
    db.trackEvent({
      day: date,
      visitor: digest(salt, 'visitor', visitorId),
      persistent: true,
      replace: today,
      device: /Mobi|Android|iPhone|iPad/.test(agent) ? 'mobile' : 'desktop',
      lang: event.lang,
      place: place
        ? { name: place.name, lat: roundCoord(place.lat), lon: roundCoord(place.lon) }
        : null,
    }),
  );
  return noContent();
}
