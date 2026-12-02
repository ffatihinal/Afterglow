// @vitest-environment node
/**
 * Runs the real database client against a real PostgREST (Supabase, or the CI service).
 * Skipped unless DB_IT_URL is set:
 *
 *   DB_IT_URL=https://<ref>.supabase.co DB_IT_KEY=<secret> pnpm --filter @afterglow/web test:integration
 *
 * Everything it creates is tagged and removed in `afterAll`, so it is safe on a real project.
 */
import { randomBytes } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createSupabaseDb } from '@/server/db';
import { generateToken, hashToken } from '@/server/tokens';

const url = process.env.DB_IT_URL;
const key = process.env.DB_IT_KEY ?? 'proxy-injected';
const tag = randomBytes(6).toString('hex');
const endpoint = `https://fcm.googleapis.com/fcm/send/afterglow-it-${tag}`;

/** Raw REST call, used only for cleanup of what this test created. */
async function rest(method: string, path: string) {
  const res = await fetch(`${url}/rest/v1/${path}`, { method, headers: { apikey: key } });
  return res.status;
}

describe.skipIf(!url)('db client against a real PostgREST', () => {
  const db = createSupabaseDb({ url: url ?? 'http://unused', secretKey: key });
  const manage = generateToken();
  const ics = generateToken();
  let id = '';

  afterAll(async () => {
    if (!url) return;
    await rest('DELETE', `ratings?factors->>itTag=eq.${tag}`);
    await rest('DELETE', `subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`);
  });

  it('creates a subscription and rounds the location to ~10 km in the database', async () => {
    id = await db.upsertSubscription({
      endpoint,
      p256dh: 'B'.repeat(87),
      auth: 'A'.repeat(22),
      manageTokenHash: hashToken(manage),
      icsTokenHash: hashToken(ics),
      lat: 41.0789, // deliberately unrounded: the column type must round it
      lon: 29.0234,
      timezone: 'Europe/Istanbul',
      notifyHour: 12,
      threshold: 60,
      lang: 'tr',
    });
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const row = await db.findByManageHash(hashToken(manage));
    expect(row).toMatchObject({ id, lat: 41.1, lon: 29.0, notify_hour: 12, lang: 'tr' });
  });

  it('finds by the calendar token too, and not by a wrong token', async () => {
    expect((await db.findByIcsHash(hashToken(ics)))?.id).toBe(id);
    expect(await db.findByManageHash(hashToken(generateToken()))).toBeNull();
  });

  it('updates only the given fields', async () => {
    await db.updateSubscription(id, { threshold: 75, lang: 'en' });
    expect(await db.findByManageHash(hashToken(manage))).toMatchObject({
      threshold: 75,
      lang: 'en',
      notify_hour: 12,
    });
  });

  it('claims a notification exactly once per local date', async () => {
    expect(await db.claimNotification(id, '2026-12-02')).toBe(true);
    expect(await db.claimNotification(id, '2026-12-02')).toBe(false);
    expect(await db.claimNotification(id, '2026-12-03')).toBe(true);
    // monotonic: an older day can never be re-claimed (clock skew, very late cron)
    expect(await db.claimNotification(id, '2026-12-02')).toBe(false);
  });

  it('counts subscriptions and rate-limit hits', async () => {
    expect(await db.countSubscriptions()).toBeGreaterThanOrEqual(1);
    const k = randomBytes(32);
    const w = new Date('2000-01-01T00:00:00Z');
    expect(await db.hitRateLimit(k, w)).toBe(1);
    expect(await db.hitRateLimit(k, w)).toBe(2);
    await rest('DELETE', `rate_limits?key=eq.\\x${k.toString('hex')}`);
  });

  it('accepts one rating per day and reports the duplicate', async () => {
    const r = {
      subscriptionId: id,
      localDate: '2026-12-02',
      rating: 4,
      score: 70,
      factors: { itTag: tag },
      lat: 41.1,
      lon: 29.0,
    };
    expect(await db.insertRating(r)).toBe('ok');
    expect(await db.insertRating(r)).toBe('duplicate');
  });

  it('deletes the subscription and it is gone', async () => {
    expect(await db.deleteSubscription(id)).toBe(true);
    expect(await db.findByManageHash(hashToken(manage))).toBeNull();
    expect(await db.deleteSubscription(id)).toBe(false);
  });
});
