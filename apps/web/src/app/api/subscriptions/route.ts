import { subscriptionFromRequest } from '@/server/auth';
import { getContext } from '@/server/context';
import type { SubscriptionPatch } from '@/server/db';
import { fail, jsonNoStore, noContent, readJsonBody } from '@/server/http';
import { clientIp, rateLimitKey, WINDOW_MS, windowStart } from '@/server/rate-limit';
import { patchSchema, roundCoord, subscribeSchema } from '@/server/schemas';
import { generateToken, hashToken } from '@/server/tokens';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** "Bana haber ver": register this device for sunset alerts. */
export async function POST(request: Request) {
  const ctx = getContext();
  if (!ctx) return fail(503, 'not_configured');

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const input = subscribeSchema.safeParse(body.value);
  if (!input.success) return fail(400, 'invalid_request');

  // T8: per-IP rate limit, keyed by a salted, daily-rotating hash of the IP.
  const now = new Date();
  const hits = await ctx.db.hitRateLimit(
    rateLimitKey(clientIp(request.headers), ctx.env.RATE_LIMIT_SALT, now),
    windowStart(now),
  );
  if (hits > ctx.env.SUBSCRIBE_LIMIT_PER_HOUR) {
    const retry = Math.ceil((windowStart(now).getTime() + WINDOW_MS - now.getTime()) / 1000);
    return fail(429, 'rate_limited', { 'Retry-After': String(retry) });
  }
  // T8: global cap keeps free-tier usage bounded; fail closed.
  if ((await ctx.db.countSubscriptions()) >= ctx.env.MAX_SUBSCRIPTIONS)
    return fail(503, 'capacity');

  const manageToken = generateToken();
  const icsToken = generateToken();
  const v = input.data;
  await ctx.db.upsertSubscription({
    endpoint: v.subscription.endpoint,
    p256dh: v.subscription.keys.p256dh,
    auth: v.subscription.keys.auth,
    manageTokenHash: hashToken(manageToken),
    icsTokenHash: hashToken(icsToken),
    lat: roundCoord(v.lat),
    lon: roundCoord(v.lon),
    timezone: v.timezone,
    notifyHour: v.notifyHour,
    threshold: v.threshold,
    lang: v.lang,
  });

  const icsUrl = new URL(`/api/cal/${icsToken}.ics`, request.url).toString();
  // The raw tokens are returned exactly once; only their hashes are stored (T3).
  return jsonNoStore({ manageToken, icsToken, icsUrl }, 201);
}

/** "Bildirim ayarlarım": read current settings. */
export async function GET(request: Request) {
  const ctx = getContext();
  if (!ctx) return fail(503, 'not_configured');
  const sub = await subscriptionFromRequest(request, ctx.db);
  if (!sub) return fail(404, 'not_found');
  return jsonNoStore({
    lat: sub.lat,
    lon: sub.lon,
    timezone: sub.timezone,
    notifyHour: sub.notify_hour,
    threshold: sub.threshold,
    lang: sub.lang,
  });
}

export async function PATCH(request: Request) {
  const ctx = getContext();
  if (!ctx) return fail(503, 'not_configured');
  const sub = await subscriptionFromRequest(request, ctx.db);
  if (!sub) return fail(404, 'not_found');
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const patch = patchSchema.safeParse(body.value);
  if (!patch.success) return fail(400, 'invalid_request');
  const p = patch.data;
  // Copy only the fields that were sent (exactOptionalPropertyTypes: absent ≠ undefined).
  const update: SubscriptionPatch = {};
  if (p.lat !== undefined && p.lon !== undefined) {
    update.lat = roundCoord(p.lat);
    update.lon = roundCoord(p.lon);
  }
  if (p.timezone !== undefined) update.timezone = p.timezone;
  if (p.notifyHour !== undefined) update.notifyHour = p.notifyHour;
  if (p.threshold !== undefined) update.threshold = p.threshold;
  if (p.lang !== undefined) update.lang = p.lang;
  await ctx.db.updateSubscription(sub.id, update);
  return noContent();
}

/** "Bildirimleri kapat": deletes the subscription (ratings stay, detached and anonymous). */
export async function DELETE(request: Request) {
  const ctx = getContext();
  if (!ctx) return fail(503, 'not_configured');
  const sub = await subscriptionFromRequest(request, ctx.db);
  if (!sub) return fail(404, 'not_found');
  await ctx.db.deleteSubscription(sub.id);
  return noContent();
}
