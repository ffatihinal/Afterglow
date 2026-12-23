import { getContext } from '@/server/context';
import { fail, jsonNoStore } from '@/server/http';
import { statsNow } from '@/server/metrics';
import { serviceUsage } from '@/server/services';
import { clientIp, rateLimitKey, WINDOW_MS, windowStart } from '@/server/rate-limit';
import { bearer, secretsEqual } from '@/server/tokens';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Attempts per IP and hour, counted before the password is compared, so guessing is capped. */
export const ADMIN_ATTEMPTS_PER_HOUR = 20;

/** Admin statistics (threat model T15): Bearer ADMIN_TOKEN, compared in constant time. */
export async function GET(request: Request) {
  const ctx = getContext();
  const token = ctx?.env.ADMIN_TOKEN;
  if (!ctx || !token) return fail(503, 'not_configured');
  const now = new Date();
  const hits = await ctx.db.hitRateLimit(
    rateLimitKey(clientIp(request.headers), `${ctx.env.RATE_LIMIT_SALT}:admin`, now),
    windowStart(now),
  );
  if (hits > ADMIN_ATTEMPTS_PER_HOUR) {
    const retry = Math.ceil((windowStart(now).getTime() + WINDOW_MS - now.getTime()) / 1000);
    return fail(429, 'rate_limited', { 'Retry-After': String(retry) });
  }
  if (!secretsEqual(bearer(request.headers.get('authorization')) ?? '', token)) {
    return fail(401, 'unauthorized');
  }
  try {
    const stats = await ctx.db.adminStats(statsNow().date);
    return jsonNoStore({ stats, services: serviceUsage(stats) });
  } catch (e) {
    console.error('admin stats failed', e instanceof Error ? e.message : 'unknown');
    return fail(502, 'database');
  }
}
