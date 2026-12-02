// @vitest-environment node
import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import type { SubscriptionRow } from '@/server/db';
import { localParts } from '@/server/local-time';
import {
  buildPayload,
  MAX_FAILURES,
  runNotifications,
  type Prediction,
  type SendResult,
} from '@/server/notify';
import { generateToken, hashToken } from '@/server/tokens';
import { FakeDb } from './fake-db';

// 2026-12-02 09:30 UTC = 12:30 in Istanbul (UTC+3). Sunset there is ~14:38 UTC.
const NOON_IST = new Date('2026-12-02T09:30:00Z');
const SUNSET = '2026-12-02T14:38:00.000Z';

async function addSub(
  db: FakeDb,
  over: Partial<{
    lat: number;
    lon: number;
    tz: string;
    hour: number;
    threshold: number;
    lang: 'tr' | 'en';
  }> = {},
) {
  return db.upsertSubscription({
    endpoint: `https://fcm.googleapis.com/fcm/send/${generateToken()}`,
    p256dh: 'p',
    auth: 'a',
    manageTokenHash: hashToken(generateToken()),
    icsTokenHash: hashToken(generateToken()),
    lat: over.lat ?? 41,
    lon: over.lon ?? 29,
    timezone: over.tz ?? 'Europe/Istanbul',
    notifyHour: over.hour ?? 12,
    threshold: over.threshold ?? 60,
    lang: over.lang ?? 'tr',
  });
}

function deps(
  db: FakeDb,
  opts: {
    now?: Date;
    score?: number;
    sunset?: string;
    send?: SendResult[];
    forecastFails?: boolean;
  } = {},
) {
  const sends: { id: string; body: string }[] = [];
  const results = [...(opts.send ?? [])];
  const forecast = vi.fn((_lat: number, _lon: number, _date: string): Promise<Prediction | null> =>
    opts.forecastFails
      ? Promise.reject(new Error('upstream down'))
      : Promise.resolve({
          score: opts.score ?? 80,
          label: 'spectacular',
          sunsetIso: opts.sunset ?? SUNSET,
        }),
  );
  const send = vi.fn((sub: SubscriptionRow, payload: { body: string }) => {
    sends.push({ id: sub.id, body: payload.body });
    return Promise.resolve<SendResult>(results.shift() ?? 'ok');
  });
  return { d: { db, now: opts.now ?? NOON_IST, forecast, send }, sends, forecast, send };
}

describe('runNotifications', () => {
  it('notifies a due subscriber once, with score and time but no location', async () => {
    const db = new FakeDb();
    await addSub(db);
    const { d, sends } = deps(db);
    const s = await runNotifications(d);
    expect(s).toMatchObject({ scanned: 1, due: 1, notified: 1 });
    expect(sends[0]?.body).toBe('Muhteşem (80/100) · Gün batımı 17:38');
    expect(sends[0]?.body).not.toMatch(/41|29|İstanbul/);
  });

  it('is idempotent: a second run the same day sends nothing (T10)', async () => {
    const db = new FakeDb();
    await addSub(db);
    await runNotifications(deps(db).d);
    const second = deps(db);
    const s = await runNotifications(second.d);
    expect(s.due).toBe(0);
    expect(second.sends).toHaveLength(0);
  });

  it('two overlapping runs (e.g. a delayed and a retried cron) still send once', async () => {
    const db = new FakeDb();
    await addSub(db);
    const a = deps(db);
    const b = deps(db);
    await Promise.all([runNotifications(a.d), runNotifications(b.d)]);
    expect(a.sends.length + b.sends.length).toBe(1);
  });

  it('waits for the chosen hour, but a late run still delivers', async () => {
    const db = new FakeDb();
    await addSub(db, { hour: 13 });
    expect((await runNotifications(deps(db).d)).due).toBe(0); // 12:30 local
    const late = deps(db, { now: new Date('2026-12-02T11:10:00Z') }); // 14:10 local
    expect((await runNotifications(late.d)).notified).toBe(1);
  });

  it('respects each subscriber’s own time zone', async () => {
    const db = new FakeDb();
    await addSub(db, { tz: 'Asia/Tokyo', hour: 12, lat: 35.7, lon: 139.7 }); // 18:30 in Tokyo → due
    await addSub(db, { tz: 'America/New_York', hour: 12, lat: 40.7, lon: -74 }); // 04:30 → not due
    const { d } = deps(db, { sunset: '2026-12-03T00:00:00Z' });
    expect((await runNotifications(d)).due).toBe(1);
  });

  it('below the threshold: claimed for the day, but no notification', async () => {
    const db = new FakeDb();
    await addSub(db, { threshold: 90 });
    const { d, sends } = deps(db, { score: 80 });
    expect((await runNotifications(d)).belowThreshold).toBe(1);
    expect(sends).toHaveLength(0);
    expect(db.rows[0]?.last_notified_on).toBe('2026-12-02');
  });

  it('weather failure: not claimed, so the next hourly run retries', async () => {
    const db = new FakeDb();
    await addSub(db);
    expect((await runNotifications(deps(db, { forecastFails: true }).d)).forecastErrors).toBe(1);
    expect(db.rows[0]?.last_notified_on).toBeNull();
    expect((await runNotifications(deps(db).d)).notified).toBe(1);
  });

  it('never notifies after sunset', async () => {
    const db = new FakeDb();
    await addSub(db);
    const { d, sends } = deps(db, { now: new Date('2026-12-02T15:00:00Z') });
    expect((await runNotifications(d)).tooLate).toBe(1);
    expect(sends).toHaveLength(0);
  });

  it('shares one forecast between subscribers in the same ~10 km cell', async () => {
    const db = new FakeDb();
    await addSub(db);
    await addSub(db);
    await addSub(db, { threshold: 10 });
    await addSub(db, { lat: 38.4, lon: 27.1 }); // another cell
    const { d, forecast } = deps(db);
    const s = await runNotifications(d);
    expect(s.notified).toBe(4);
    expect(forecast).toHaveBeenCalledTimes(2);
  });

  it('T13: removes subscriptions the push service says are gone (404/410)', async () => {
    const db = new FakeDb();
    await addSub(db);
    expect((await runNotifications(deps(db, { send: ['gone'] }).d)).removed).toBe(1);
    expect(db.rows).toHaveLength(0);
  });

  it('counts transient failures, removes after the limit, resets on success', async () => {
    const db = new FakeDb();
    const id = await addSub(db);
    await runNotifications(deps(db, { send: ['failed'] }).d);
    expect(db.rows[0]?.failure_count).toBe(1);

    db.rows[0]!.last_notified_on = null;
    await runNotifications(deps(db, { send: ['ok'] }).d);
    expect(db.rows[0]?.failure_count).toBe(0);

    db.rows[0]!.failure_count = MAX_FAILURES - 1;
    db.rows[0]!.last_notified_on = null;
    await runNotifications(deps(db, { send: ['failed'] }).d);
    expect(db.rows.find((r) => r.id === id)).toBeUndefined();
  });

  it('pages through all subscriptions', async () => {
    const db = new FakeDb();
    for (let i = 0; i < 5; i++) await addSub(db);
    const { d } = deps(db);
    expect((await runNotifications({ ...d, pageSize: 2 })).scanned).toBe(5);
  });

  it('property: across any sequence of hourly runs, at most one notification per subscriber per day', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            hour: fc.integer({ min: 0, max: 23 }),
            threshold: fc.integer({ min: 0, max: 100 }),
            tz: fc.constantFrom('Europe/Istanbul', 'Asia/Tokyo', 'America/New_York', 'UTC'),
          }),
          { minLength: 1, maxLength: 6 },
        ),
        fc.array(fc.integer({ min: 0, max: 23 }), { minLength: 1, maxLength: 30 }),
        fc.integer({ min: 0, max: 100 }),
        async (subs, runHours, score) => {
          const db = new FakeDb();
          for (const s of subs) await addSub(db, s);
          const sent = new Map<string, number>();
          for (const h of runHours) {
            const now = new Date(Date.UTC(2026, 11, 2, h, 5));
            const { d, sends } = deps(db, { now, score, sunset: '2026-12-03T23:59:00Z' });
            await runNotifications(d);
            for (const x of sends) {
              const key = `${x.id}@${localParts(now, db.rows.find((r) => r.id === x.id)!.timezone).date}`;
              sent.set(key, (sent.get(key) ?? 0) + 1);
            }
          }
          for (const n of sent.values()) expect(n).toBe(1);
        },
      ),
      { numRuns: 60 },
    );
  });
});

describe('buildPayload', () => {
  const sub = {
    id: 'x',
    endpoint: '',
    p256dh: '',
    auth: '',
    lat: 41,
    lon: 29,
    timezone: 'Europe/Istanbul',
    notify_hour: 12,
    threshold: 60,
    lang: 'en',
    last_notified_on: null,
    failure_count: 0,
  } satisfies SubscriptionRow;
  it('localises and limits TTL to the time left before sunset', () => {
    const p = buildPayload(
      sub,
      { score: 77, label: 'spectacular', sunsetIso: SUNSET },
      '2026-12-02',
      NOON_IST,
    );
    expect(p.body).toBe('Spectacular (77/100) · Sunset 17:38');
    expect(p.ttl).toBe(Math.floor((Date.parse(SUNSET) - NOON_IST.getTime()) / 1000));
    expect(p.tag).toBe('sunset-2026-12-02');
  });
  it('TTL never drops below a minute', () => {
    expect(
      buildPayload(
        sub,
        { score: 77, label: 'good', sunsetIso: SUNSET },
        'd',
        new Date('2027-01-01'),
      ).ttl,
    ).toBe(60);
  });
});

describe('localParts', () => {
  it('gives the wall-clock date and 0–23 hour in the zone', () => {
    expect(localParts(new Date('2026-12-02T21:30:00Z'), 'Europe/Istanbul')).toEqual({
      date: '2026-12-03',
      hour: 0,
    });
    expect(localParts(new Date('2026-12-02T21:30:00Z'), 'America/New_York')).toEqual({
      date: '2026-12-02',
      hour: 16,
    });
  });
});
