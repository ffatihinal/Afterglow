import { messages } from '@/lib/i18n';
import { subscriptionFromRequest } from '@/server/auth';
import { getContext } from '@/server/context';
import { fail, jsonNoStore } from '@/server/http';
import { createPushSender } from '@/server/push';
import { hashToken } from '@/server/tokens';
import { WINDOW_MS, windowStart } from '@/server/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** At most this many test notifications per subscription per hour. */
export const TEST_LIMIT_PER_HOUR = 3;

/**
 * "Send a test notification" to the caller's own device, so the whole chain (VAPID keys,
 * push service, service worker) can be checked without waiting for a good sunset.
 * Requires the manage token; rate-limited per subscription; never targets anyone else.
 */
export async function POST(request: Request) {
  const ctx = getContext();
  if (!ctx) return fail(503, 'not_configured');
  const sub = await subscriptionFromRequest(request, ctx.db);
  if (!sub) return fail(404, 'not_found');

  const now = new Date();
  const hits = await ctx.db.hitRateLimit(hashToken(`test-push:${sub.id}`), windowStart(now));
  if (hits > TEST_LIMIT_PER_HOUR) {
    const retry = Math.ceil((windowStart(now).getTime() + WINDOW_MS - now.getTime()) / 1000);
    return fail(429, 'rate_limited', { 'Retry-After': String(retry) });
  }

  const t = messages[sub.lang];
  const send = createPushSender({
    publicKey: ctx.env.VAPID_PUBLIC_KEY,
    privateKey: ctx.env.VAPID_PRIVATE_KEY,
    subject: ctx.env.VAPID_SUBJECT,
  });
  const result = await send(sub, {
    title: t.testPushTitle,
    body: t.testPushBody,
    url: '/',
    tag: 'afterglow-test',
    ttl: 300,
  });
  if (result === 'gone') {
    await ctx.db.deleteSubscription(sub.id);
    return fail(410, 'gone');
  }
  if (result === 'failed') return fail(502, 'push_failed');
  return jsonNoStore({ ok: true });
}
