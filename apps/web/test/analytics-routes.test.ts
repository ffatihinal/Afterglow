// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminStats } from '@/server/db';
import { serviceUsage } from '@/server/services';
import { FakeDb } from './fake-db';
import { testEnv } from './test-env';

let db: FakeDb;
const ADMIN_TOKEN = 'a'.repeat(40);
let adminToken: string | undefined = ADMIN_TOKEN;
vi.mock('@/server/context', () => ({
  getContext: () => ({ env: { ...testEnv, ADMIN_TOKEN: adminToken }, db }),
}));

const track = await import('@/app/api/track/route');
const admin = await import('@/app/api/admin/stats/route');

const stats: AdminStats = {
  visitors: {
    total: 1,
    today: 1,
    week: 1,
    month: 1,
    returning: 0,
    newToday: 1,
    returningToday: 0,
    identified: 0,
  },
  queries: { total: 1, today: 1 },
  daily: [],
  topVisitors: [],
  places: [],
  devices: [],
  langs: [],
  counters: [{ metric: 'forecast', today: 10, month: 100, total: 100, totalMs: 5000 }],
  jobs: [],
  ratings: [],
  subscriptions: 0,
  databaseBytes: 10 * 2 ** 20,
};

const send = (body: unknown, agent = 'Mozilla/5.0 (iPhone)') =>
  track.POST(
    new Request('https://afterglow.test/api/track', {
      method: 'POST',
      headers: { 'user-agent': agent, 'x-forwarded-for': '203.0.113.7' },
      body: JSON.stringify(body),
    }),
  );

const view = { type: 'view', lang: 'tr', place: { name: 'Ankara', lat: 39.92, lon: 32.85 } };
const id = '3f2c1b0a-1111-4222-8333-444455556666';

beforeEach(() => {
  db = new FakeDb();
  adminToken = ADMIN_TOKEN;
});

describe('POST /api/track', () => {
  it('derives no identifier without agreement, only anonymous totals', async () => {
    expect((await send(view)).status).toBe(204);
    expect(db.events).toHaveLength(0);
    expect(db.counters.filter((c) => c.metric === 'pageview')).toHaveLength(1);
    expect(db.counters.filter((c) => c.metric === 'query_anon')).toHaveLength(1);
  });

  it('identifies a visitor with a lasting digest once an id is sent, at ~10 km', async () => {
    await send({ ...view, visitorId: id });
    const [e] = db.events;
    expect(e).toMatchObject({ persistent: true, device: 'mobile' });
    expect(e?.place).toEqual({ name: 'Ankara', lat: 39.9, lon: 32.9 });
    expect(e?.visitor.toString('hex')).not.toContain(id.replaceAll('-', ''));
    expect(JSON.stringify(e)).not.toContain('203.0.113.7');
    expect(db.counters.filter((c) => c.metric === 'pageview')).toHaveLength(1);
  });

  it('ignores bots and rejects unknown fields', async () => {
    await send(view, 'Googlebot/2.1');
    expect((await send({ ...view, extra: 1 })).status).toBe(400);
    expect(db.events).toHaveLength(0);
  });
});

describe('GET /api/admin/stats', () => {
  const get = (token?: string) =>
    admin.GET(
      new Request('https://afterglow.test/api/admin/stats', {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      }),
    );

  it('needs the admin token', async () => {
    db.stats = stats;
    expect((await get()).status).toBe(401);
    expect((await get('b'.repeat(40))).status).toBe(401);
    expect((await get(testEnv.CRON_SECRET)).status).toBe(401);
    expect((await get(ADMIN_TOKEN)).status).toBe(200);
  });

  it('stops guessing after too many attempts, even with the right password', async () => {
    db.stats = stats;
    for (let i = 0; i < 20; i++) expect((await get('wrong-guess')).status).toBe(401);
    expect((await get('wrong-guess')).status).toBe(429);
    expect((await get(ADMIN_TOKEN)).status).toBe(429);
  });

  it('is off without a configured token', async () => {
    adminToken = undefined;
    expect((await get(ADMIN_TOKEN)).status).toBe(503);
  });

  it('estimates weather API calls as seven per forecast', () => {
    expect(serviceUsage(stats)[0]?.meters.map((m) => m.used)).toEqual([70, 700]);
  });
});
