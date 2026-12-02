// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readServerEnv } from '@/server/env';
import { generateToken, hashToken } from '@/server/tokens';
import { FakeDb } from './fake-db';
import { testEnv } from './test-env';

let db: FakeDb;
let configured = true;
vi.mock('@/server/context', () => ({
  getContext: () => (configured ? { env: testEnv, db } : null),
}));

const { forecastSunset, sendNotification } = vi.hoisted(() => ({
  forecastSunset: vi.fn(),
  sendNotification: vi.fn(),
}));
vi.mock('@afterglow/core', async () => ({
  ...(await vi.importActual<typeof import('@afterglow/core')>('@afterglow/core')),
  forecastSunset,
}));
vi.mock('web-push', async () => {
  // web-push is CommonJS: at runtime its functions also live on `default`, which the
  // published types do not declare. Keep them all, replace only sending.
  type WebPush = typeof import('web-push');
  const actual = await vi.importActual<WebPush & { default: WebPush }>('web-push');
  return { ...actual, default: { ...actual.default, sendNotification } };
});

const cron = await import('@/app/api/cron/route');
const cal = await import('@/app/api/cal/[token]/route');
const pub = await import('@/app/api/push/public-key/route');
const { createPushSender } = await import('@/server/push');
const { WebPushError } = await import('web-push');

const prediction = (score: number) => ({
  result: {
    score,
    label: score >= 75 ? 'spectacular' : 'fair',
    reasons: [{ code: 'light_path_clear', effect: 'positive' }],
  },
  sun: {
    sunset: new Date(Date.now() + 3 * 3600_000),
    goldenHourStart: new Date(Date.now() + 2 * 3600_000),
    civilDusk: new Date(Date.now() + 3.5 * 3600_000),
  },
});

let icsToken: string;
beforeEach(async () => {
  db = new FakeDb();
  configured = true;
  icsToken = generateToken();
  await db.upsertSubscription({
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    p256dh: 'p',
    auth: 'a',
    manageTokenHash: hashToken(generateToken()),
    icsTokenHash: hashToken(icsToken),
    lat: 41,
    lon: 29,
    timezone: 'UTC',
    notifyHour: 0,
    threshold: 60,
    lang: 'en',
  });
  forecastSunset.mockReset().mockResolvedValue(prediction(80));
  sendNotification.mockReset().mockResolvedValue({ statusCode: 201 });
});
afterEach(() => {
  vi.restoreAllMocks();
});

const cronCall = (auth?: string) =>
  cron.POST(
    new Request('https://afterglow.test/api/cron', {
      method: 'POST',
      headers: auth ? { authorization: auth } : {},
    }),
  );

describe('POST /api/cron (T1)', () => {
  it.each([
    ['no header', undefined],
    ['wrong secret', `Bearer ${'x'.repeat(40)}`],
    ['secret prefix only', `Bearer ${'c'.repeat(39)}`],
    ['wrong scheme', `Basic ${'c'.repeat(40)}`],
  ])('401 for %s, and nothing is sent', async (_n, auth) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const res = await cronCall(auth);
    expect(res.status).toBe(401);
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('runs the notification job with the right secret and reports counts only', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const res = await cronCall(`Bearer ${'c'.repeat(40)}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, number>;
    expect(body).toMatchObject({ scanned: 1, notified: 1 });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    // the push payload is sent encrypted to the device; check it carries no location
    const payload = String(sendNotification.mock.calls[0]?.[1]);
    expect(payload).not.toMatch(/41|29|lat|lon/);
    // logs contain counts only, no endpoints
    expect(JSON.stringify(log.mock.calls)).not.toContain('fcm.googleapis.com');
  });

  it('503 when not configured', async () => {
    configured = false;
    expect((await cronCall(`Bearer ${'c'.repeat(40)}`)).status).toBe(503);
  });
});

describe('GET /api/cal/<token>.ics (T4, T5)', () => {
  const get = (token: string) =>
    cal.GET(new Request(`https://afterglow.test/api/cal/${token}`), {
      params: Promise.resolve({ token }),
    });

  it('serves a calendar listing only evenings above the threshold, without location', async () => {
    forecastSunset.mockImplementation(({ date }: { date: string }) =>
      Promise.resolve(prediction(date.endsWith('2') || date.endsWith('5') ? 80 : 30)),
    );
    const res = await get(`${icsToken}.ics`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/calendar');
    const text = await res.text();
    expect(text).toContain('BEGIN:VCALENDAR');
    const events = text.match(/BEGIN:VEVENT/g)?.length ?? 0;
    expect(events).toBeGreaterThan(0);
    expect(events).toBeLessThan(7);
    expect(text).not.toMatch(/LOCATION|GEO:|41\.0|29\.0/);
    expect(forecastSunset).toHaveBeenCalledTimes(7);
  });

  it('a failed forecast for one day drops that day, not the whole feed', async () => {
    forecastSunset.mockRejectedValueOnce(new Error('down'));
    const res = await get(`${icsToken}.ics`);
    expect(res.status).toBe(200);
    expect((await res.text()).match(/BEGIN:VEVENT/g)?.length).toBe(6);
  });

  it.each(['nope.ics', `${'Z'.repeat(43)}.ics`, '../../etc/passwd'])('404 for %s', async (t) => {
    expect((await get(t)).status).toBe(404);
  });

  it('the manage token does not open the calendar (separate capabilities)', async () => {
    const manage = generateToken();
    await db.upsertSubscription({
      endpoint: 'https://fcm.googleapis.com/fcm/send/other',
      p256dh: 'p',
      auth: 'a',
      manageTokenHash: hashToken(manage),
      icsTokenHash: hashToken(generateToken()),
      lat: 41,
      lon: 29,
      timezone: 'UTC',
      notifyHour: 0,
      threshold: 60,
      lang: 'en',
    });
    expect((await get(`${manage}.ics`)).status).toBe(404);
  });
});

describe('GET /api/push/public-key', () => {
  it('returns only the public VAPID key', async () => {
    const body = (await pub.GET().json()) as Record<string, string>;
    expect(body).toEqual({ publicKey: testEnv.VAPID_PUBLIC_KEY });
    expect(JSON.stringify(body)).not.toContain(testEnv.VAPID_PRIVATE_KEY);
  });
});

describe('createPushSender (T7, T13)', () => {
  const send = createPushSender({
    publicKey: testEnv.VAPID_PUBLIC_KEY,
    privateKey: testEnv.VAPID_PRIVATE_KEY,
    subject: testEnv.VAPID_SUBJECT,
  });
  const sub = (endpoint = 'https://fcm.googleapis.com/fcm/send/abc') => ({
    ...db.rows[0]!,
    endpoint,
  });
  const payload = { title: 't', body: 'b', url: '/', tag: 'x', ttl: 600 };

  it('sends with the TTL and returns ok', async () => {
    expect(await send(sub(), payload)).toBe('ok');
    expect(sendNotification.mock.calls[0]?.[2]).toMatchObject({ TTL: 600 });
  });
  it.each([404, 410])('push service %i → gone', async (status) => {
    sendNotification.mockRejectedValue(new WebPushError('gone', status, {}, '', ''));
    expect(await send(sub(), payload)).toBe('gone');
  });
  it.each([429, 500])('push service %i → failed (retry another day)', async (status) => {
    sendNotification.mockRejectedValue(new WebPushError('x', status, {}, '', ''));
    expect(await send(sub(), payload)).toBe('failed');
  });
  it('network errors → failed', async () => {
    sendNotification.mockRejectedValue(new Error('ECONNRESET'));
    expect(await send(sub(), payload)).toBe('failed');
  });
  it('re-checks the endpoint allowlist before any request (defence in depth)', async () => {
    expect(await send(sub('https://169.254.169.254/x'), payload)).toBe('gone');
    expect(sendNotification).not.toHaveBeenCalled();
  });
});

describe('readServerEnv', () => {
  it('accepts a complete configuration and rejects partial or weak ones', () => {
    const asStrings = Object.fromEntries(Object.entries(testEnv).map(([k, v]) => [k, String(v)]));
    expect(readServerEnv(asStrings)).not.toBeNull();
    expect(readServerEnv({ ...asStrings, CRON_SECRET: 'short' })).toBeNull();
    expect(readServerEnv({ ...asStrings, VAPID_SUBJECT: 'http://insecure' })).toBeNull();
    expect(readServerEnv({ ...asStrings, VAPID_PRIVATE_KEY: undefined })).toBeNull();
    expect(readServerEnv({})).toBeNull();
  });
});

describe('POST /api/subscriptions/test (test notification to your own device)', () => {
  const testRoute = () => import('@/app/api/subscriptions/test/route');
  let manage: string;
  beforeEach(async () => {
    db = new FakeDb();
    manage = generateToken();
    await db.upsertSubscription({
      endpoint: 'https://fcm.googleapis.com/fcm/send/mine',
      p256dh: 'p',
      auth: 'a',
      manageTokenHash: hashToken(manage),
      icsTokenHash: hashToken(generateToken()),
      lat: 41,
      lon: 29,
      timezone: 'UTC',
      notifyHour: 0,
      threshold: 60,
      lang: 'tr',
    });
  });
  const call = async (token: string) =>
    (await testRoute()).POST(
      new Request('https://afterglow.test/api/subscriptions/test', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
      }),
    );

  it('sends a localised test push only to the caller’s own endpoint', async () => {
    const res = await call(manage);
    expect(res.status).toBe(200);
    expect(sendNotification).toHaveBeenCalledTimes(1);
    const [target, payload] = sendNotification.mock.calls[0] as [{ endpoint: string }, string];
    expect(target.endpoint).toBe('https://fcm.googleapis.com/fcm/send/mine');
    expect(payload).toContain('Afterglow deneme');
  });

  it('unknown token → 404 and nothing is sent', async () => {
    expect((await call(generateToken())).status).toBe(404);
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('is limited to 3 per hour per subscription', async () => {
    for (let i = 0; i < 3; i++) expect((await call(manage)).status).toBe(200);
    const fourth = await call(manage);
    expect(fourth.status).toBe(429);
    expect(fourth.headers.get('retry-after')).toBeTruthy();
    expect(sendNotification).toHaveBeenCalledTimes(3);
  });

  it('a dead endpoint (410) removes the subscription', async () => {
    sendNotification.mockRejectedValue(new WebPushError('gone', 410, {}, '', ''));
    expect((await call(manage)).status).toBe(410);
    expect(db.rows).toHaveLength(0);
  });

  it('a transient push failure → 502, subscription kept', async () => {
    sendNotification.mockRejectedValue(new WebPushError('busy', 503, {}, '', ''));
    expect((await call(manage)).status).toBe(502);
    expect(db.rows).toHaveLength(1);
  });
});
