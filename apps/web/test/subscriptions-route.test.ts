// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerEnv } from '@/server/env';
import { hashToken } from '@/server/tokens';
import { FakeDb } from './fake-db';

const env: ServerEnv = {
  SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_xxxxxxxxxxxxxxxxxxxx',
  RATE_LIMIT_SALT: 's'.repeat(32),
  MAX_SUBSCRIPTIONS: 3,
  SUBSCRIBE_LIMIT_PER_HOUR: 2,
};
let db: FakeDb;
let configured = true;
vi.mock('@/server/context', () => ({ getContext: () => (configured ? { env, db } : null) }));

const { POST, GET, PATCH, DELETE } = await import('@/app/api/subscriptions/route');

const valid = (over: Record<string, unknown> = {}) => ({
  subscription: {
    endpoint: `https://fcm.googleapis.com/fcm/send/${Math.random().toString(36).slice(2)}`,
    keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) },
  },
  lat: 40.98765,
  lon: 29.03456,
  timezone: 'Europe/Istanbul',
  notifyHour: 12,
  threshold: 60,
  lang: 'tr',
  consent: true,
  ...over,
});

const req = (method: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request('https://afterglow.test/api/subscriptions', {
    method,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': '9.9.9.9', ...headers },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });

async function subscribe(over: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  const res = await POST(req('POST', valid(over), headers));
  return {
    res,
    body: (await res.json()) as {
      manageToken: string;
      icsToken: string;
      icsUrl: string;
      error?: string;
    },
  };
}

beforeEach(() => {
  db = new FakeDb();
  configured = true;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('POST /api/subscriptions', () => {
  it('creates a subscription and returns two distinct tokens exactly once, uncached', async () => {
    const { res, body } = await subscribe();
    expect(res.status).toBe(201);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(body.manageToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(body.icsToken).not.toBe(body.manageToken);
    expect(body.icsUrl).toBe(`https://afterglow.test/api/cal/${body.icsToken}.ics`);
  });

  it('T3: stores only token hashes, never raw tokens', async () => {
    const { body } = await subscribe();
    const stored = JSON.stringify(db.rows);
    expect(stored).not.toContain(body.manageToken);
    expect(stored).not.toContain(body.icsToken);
    expect(db.rows[0]?.manageHash).toBe(hashToken(body.manageToken).toString('hex'));
  });

  it('T4: stores the location rounded to ~10 km', async () => {
    await subscribe();
    expect([db.rows[0]?.lat, db.rows[0]?.lon]).toEqual([41.0, 29.0]);
  });

  it('requires explicit consent', async () => {
    const { res } = await subscribe({ consent: false });
    expect(res.status).toBe(400);
    expect(db.rows).toHaveLength(0);
  });

  it.each([
    [
      'T7 SSRF: non-push host',
      {
        subscription: {
          endpoint: 'https://169.254.169.254/x',
          keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) },
        },
      },
    ],
    [
      'T7 SSRF: http',
      {
        subscription: {
          endpoint: 'http://fcm.googleapis.com/x',
          keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) },
        },
      },
    ],
    ['unknown time zone', { timezone: 'Mars/Olympus' }],
    ['hour out of range', { notifyHour: 24 }],
    ['threshold out of range', { threshold: 101 }],
    ['unsupported language', { lang: 'de' }],
    ['latitude out of range', { lat: 91 }],
    ['unexpected extra field', { isAdmin: true }],
  ])('400 for %s', async (_name, over) => {
    const { res } = await subscribe(over);
    expect(res.status).toBe(400);
    expect(db.rows).toHaveLength(0);
  });

  it('rejects malformed JSON and oversized bodies', async () => {
    expect((await POST(req('POST', '{not json'))).status).toBe(400);
    expect((await POST(req('POST', JSON.stringify({ pad: 'x'.repeat(5000) })))).status).toBe(413);
    expect((await POST(req('POST', '{}', { 'content-length': '999999' }))).status).toBe(413);
  });

  it('T8: rate-limits per IP and says when to retry', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-02T12:30:00Z'), toFake: ['Date'] });
    expect((await subscribe()).res.status).toBe(201);
    expect((await subscribe()).res.status).toBe(201);
    const third = await subscribe();
    expect(third.res.status).toBe(429);
    expect(third.res.headers.get('retry-after')).toBe('1800');
    // another IP is unaffected
    expect((await subscribe({}, { 'x-forwarded-for': '8.8.8.8' })).res.status).toBe(201);
  });

  it('T8: fails closed at the global capacity', async () => {
    for (const ip of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) {
      expect((await subscribe({}, { 'x-forwarded-for': ip })).res.status).toBe(201);
    }
    const full = await subscribe({}, { 'x-forwarded-for': '4.4.4.4' });
    expect(full.res.status).toBe(503);
    expect(full.body.error).toBe('capacity');
  });

  it('re-subscribing the same device replaces its old row (old token stops working)', async () => {
    const v = valid();
    const first = (await (await POST(req('POST', v))).json()) as { manageToken: string };
    await POST(req('POST', v, { 'x-forwarded-for': '7.7.7.7' }));
    expect(db.rows).toHaveLength(1);
    const res = await GET(req('GET', undefined, { authorization: `Bearer ${first.manageToken}` }));
    expect(res.status).toBe(404);
  });

  it('answers 503 when the feature is not configured', async () => {
    configured = false;
    expect((await subscribe()).res.status).toBe(503);
  });
});

describe('manage: GET / PATCH / DELETE with the manage token', () => {
  it('reads settings without exposing endpoint, keys or token hashes', async () => {
    const { body } = await subscribe();
    const res = await GET(req('GET', undefined, { authorization: `Bearer ${body.manageToken}` }));
    const settings = (await res.json()) as Record<string, unknown>;
    expect(settings).toEqual({
      lat: 41,
      lon: 29,
      timezone: 'Europe/Istanbul',
      notifyHour: 12,
      threshold: 60,
      lang: 'tr',
    });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('updates only allowed fields and rounds coordinates', async () => {
    const { body } = await subscribe();
    const auth = { authorization: `Bearer ${body.manageToken}` };
    expect(
      (await PATCH(req('PATCH', { threshold: 75, lat: 38.4237, lon: 27.1428 }, auth))).status,
    ).toBe(204);
    expect(db.rows[0]).toMatchObject({ threshold: 75, lat: 38.4, lon: 27.1 });
    expect((await PATCH(req('PATCH', { lat: 38 }, auth))).status).toBe(400); // lat without lon
    expect((await PATCH(req('PATCH', {}, auth))).status).toBe(400);
    expect((await PATCH(req('PATCH', { endpoint: 'https://evil' }, auth))).status).toBe(400);
  });

  it('deletes the subscription', async () => {
    const { body } = await subscribe();
    const auth = { authorization: `Bearer ${body.manageToken}` };
    expect((await DELETE(req('DELETE', undefined, auth))).status).toBe(204);
    expect(db.rows).toHaveLength(0);
    expect((await DELETE(req('DELETE', undefined, auth))).status).toBe(404);
  });

  it.each([
    ['no header', {}],
    ['wrong scheme', { authorization: 'Basic abc' }],
    ['malformed token', { authorization: 'Bearer short' }],
    ['unknown token', { authorization: `Bearer ${'Z'.repeat(43)}` }],
  ])('T2: 404 (not 401/403) for %s, so existence is not revealed', async (_n, headers) => {
    await subscribe();
    for (const handler of [GET, PATCH, DELETE]) {
      const res = await handler(req('PATCH', { threshold: 1 }, headers));
      expect(res.status).toBe(404);
    }
    expect(db.rows[0]?.threshold).toBe(60);
  });

  it('T5: the calendar token cannot manage the subscription', async () => {
    const { body } = await subscribe();
    const res = await DELETE(
      req('DELETE', undefined, { authorization: `Bearer ${body.icsToken}` }),
    );
    expect(res.status).toBe(404);
    expect(db.rows).toHaveLength(1);
  });
});
