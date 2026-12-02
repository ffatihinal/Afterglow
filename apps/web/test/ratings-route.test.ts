// @vitest-environment node
import { getSunsetInfo } from '@afterglow/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerEnv } from '@/server/env';
import { generateToken, hashToken } from '@/server/tokens';
import { FakeDb } from './fake-db';

const env = {
  RATE_LIMIT_SALT: 's'.repeat(32),
  MAX_SUBSCRIPTIONS: 10,
  SUBSCRIBE_LIMIT_PER_HOUR: 10,
} as ServerEnv;
let db: FakeDb;
vi.mock('@/server/context', () => ({ getContext: () => ({ env, db }) }));

// vi.mock is hoisted above the imports, so the mock fn must be hoisted with it.
const { forecastSunset } = vi.hoisted(() => ({ forecastSunset: vi.fn() }));
vi.mock('@afterglow/core', async () => ({
  ...(await vi.importActual<typeof import('@afterglow/core')>('@afterglow/core')),
  forecastSunset,
}));

const { POST } = await import('@/app/api/ratings/route');

const DATE = '2026-12-02';
const sunset = getSunsetInfo(
  { lat: 41, lon: 29 },
  { year: 2026, month: 12, day: 2 },
)!.sunset.getTime();
let token: string;

const rate = (body: unknown, auth = token) =>
  POST(
    new Request('https://afterglow.test/api/ratings', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${auth}` },
      body: JSON.stringify(body),
    }),
  );
const at = (ms: number) => {
  vi.useFakeTimers({ now: new Date(ms), toFake: ['Date'] });
};

beforeEach(async () => {
  db = new FakeDb();
  token = generateToken();
  await db.upsertSubscription({
    endpoint: 'https://fcm.googleapis.com/x',
    p256dh: 'p',
    auth: 'a',
    manageTokenHash: hashToken(token),
    icsTokenHash: hashToken(generateToken()),
    lat: 41,
    lon: 29,
    timezone: 'Europe/Istanbul',
    notifyHour: 12,
    threshold: 60,
    lang: 'tr',
  });
  forecastSunset.mockReset().mockResolvedValue({
    result: { score: 72, confidence: 0.8, factors: { lightPath: 0.9, canvas: 1 } },
  });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('POST /api/ratings', () => {
  it('stores the rating together with what we predicted (calibration data)', async () => {
    at(sunset + 30 * 60_000);
    const res = await rate({ date: DATE, rating: 5 });
    expect(res.status).toBe(201);
    expect(db.ratings[0]).toMatchObject({
      localDate: DATE,
      rating: 5,
      score: 72,
      lat: 41,
      lon: 29,
      factors: { lightPath: 0.9, canvas: 1, confidence: 0.8 },
    });
  });

  it('T9: one rating per subscription per day', async () => {
    at(sunset + 60_000);
    expect((await rate({ date: DATE, rating: 4 })).status).toBe(201);
    expect((await rate({ date: DATE, rating: 1 })).status).toBe(409);
    expect(db.ratings).toHaveLength(1);
  });

  it.each([
    ['2 h before sunset', -2 * 3600_000, 422],
    ['59 min before sunset', -59 * 60_000, 201],
    ['23 h after sunset', 23 * 3600_000, 201],
    ['25 h after sunset', 25 * 3600_000, 422],
  ])('T9: rating window — %s → %i', async (_n, offset, status) => {
    at(sunset + offset);
    expect((await rate({ date: DATE, rating: 3 })).status).toBe(status);
  });

  it.each([
    [{ date: DATE, rating: 0 }],
    [{ date: DATE, rating: 6 }],
    [{ date: DATE, rating: 2.5 }],
    [{ date: '02/12/2026', rating: 3 }],
    [{ date: DATE, rating: 3, extra: 1 }],
  ])('400 for invalid body %j', async (body) => {
    at(sunset);
    expect((await rate(body)).status).toBe(400);
  });

  it('T2: unknown token → 404, nothing stored', async () => {
    at(sunset);
    expect((await rate({ date: DATE, rating: 3 }, generateToken())).status).toBe(404);
    expect(db.ratings).toHaveLength(0);
  });

  it('upstream weather failure → 502, nothing stored', async () => {
    at(sunset);
    forecastSunset.mockRejectedValue(new Error('down'));
    expect((await rate({ date: DATE, rating: 3 })).status).toBe(502);
    expect(db.ratings).toHaveLength(0);
  });
});
