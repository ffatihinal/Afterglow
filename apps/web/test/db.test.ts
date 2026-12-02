// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createSupabaseDb, DbError } from '@/server/db';
import { hashToken } from '@/server/tokens';

interface Call {
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: unknown;
}

/** A fake fetch that records requests and replies from a queue. */
function fakeFetch(
  ...replies: { status?: number; body?: unknown; headers?: Record<string, string> }[]
) {
  const calls: Call[] = [];
  const fetch = (url: string, init?: RequestInit) => {
    calls.push({
      method: init?.method ?? 'GET',
      url: new URL(url),
      headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>)),
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    });
    const r = replies.shift() ?? { status: 200, body: [] };
    return Promise.resolve(
      // A 204 response must have a null body (not even an empty string).
      new Response(r.body === undefined ? null : JSON.stringify(r.body), {
        status: r.status ?? 200,
        headers: r.headers ?? {},
      }),
    );
  };
  return { fetch, calls };
}

const URL_ = 'https://proj.supabase.co';
const row = {
  id: '6f1c2a5e-8e2b-4d7a-9a51-2f0f6b6a9c11',
  endpoint: 'https://fcm.googleapis.com/fcm/send/x',
  p256dh: 'p',
  auth: 'a',
  lat: 41.0,
  lon: '29.0', // PostgREST may return numeric as string; the schema coerces.
  timezone: 'Europe/Istanbul',
  notify_hour: 12,
  threshold: 60,
  lang: 'tr',
  last_notified_on: null,
  failure_count: 0,
};

describe('createSupabaseDb', () => {
  it('sends the secret key only in the apikey header and targets /rest/v1', async () => {
    const { fetch, calls } = fakeFetch({ body: [row] });
    const db = createSupabaseDb({ url: `${URL_}/`, secretKey: 'sb_secret_x', fetch });
    await db.findByManageHash(hashToken('t'));
    const c = calls[0]!;
    expect(c.url.origin + c.url.pathname).toBe(`${URL_}/rest/v1/subscriptions`);
    expect(c.headers.apikey).toBe('sb_secret_x');
    expect(c.headers.authorization).toBeUndefined();
  });

  it('looks tokens up by hash and never selects the hash columns back', async () => {
    const { fetch, calls } = fakeFetch({ body: [row] });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    const found = await db.findByManageHash(hashToken('abc'));
    const p = calls[0]!.url.searchParams;
    expect(p.get('manage_token_hash')).toBe(
      'eq.\\xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(p.get('select')).not.toContain('hash');
    expect(found?.lon).toBe(29);
  });

  it('returns null when nothing matches', async () => {
    const { fetch } = fakeFetch({ body: [] });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    expect(await db.findByIcsHash(hashToken('nope'))).toBeNull();
  });

  it('upsert replaces a previous row for the same endpoint, then inserts with hex bytea', async () => {
    const { fetch, calls } = fakeFetch({ body: [] }, { status: 201, body: [{ id: row.id }] });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    const id = await db.upsertSubscription({
      endpoint: row.endpoint,
      p256dh: 'p'.repeat(87),
      auth: 'a'.repeat(22),
      manageTokenHash: hashToken('m'),
      icsTokenHash: hashToken('i'),
      lat: 41.0,
      lon: 29.0,
      timezone: 'Europe/Istanbul',
      notifyHour: 12,
      threshold: 60,
      lang: 'tr',
    });
    expect(id).toBe(row.id);
    expect(calls[0]!.method).toBe('DELETE');
    expect(calls[0]!.url.searchParams.get('endpoint')).toBe(`eq.${row.endpoint}`);
    expect(calls[1]!.method).toBe('POST');
    expect(calls[1]!.headers.prefer).toBe('return=representation');
    expect(calls[1]!.body).toMatchObject({
      manage_token_hash: expect.stringMatching(/^\\x[0-9a-f]{64}$/) as unknown,
      notify_hour: 12,
    });
  });

  it('claims a notification atomically with a conditional PATCH', async () => {
    const { fetch, calls } = fakeFetch({ body: [{ id: row.id }] }, { body: [] });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    expect(await db.claimNotification(row.id, '2026-12-02')).toBe(true);
    expect(await db.claimNotification(row.id, '2026-12-02')).toBe(false);
    const p = calls[0]!.url.searchParams;
    expect(calls[0]!.method).toBe('PATCH');
    expect(p.get('id')).toBe(`eq.${row.id}`);
    expect(p.get('or')).toBe('(last_notified_on.is.null,last_notified_on.neq.2026-12-02)');
    expect(calls[0]!.body).toEqual({ last_notified_on: '2026-12-02' });
  });

  it('counts with Prefer: count=exact and reads Content-Range', async () => {
    const { fetch, calls } = fakeFetch(
      { body: [], headers: { 'content-range': '*/0' } },
      { body: [{ id: 'x' }], headers: { 'content-range': '0-0/1234' } },
    );
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    expect(await db.countSubscriptions()).toBe(0);
    expect(await db.countSubscriptions()).toBe(1234);
    expect(calls[0]!.headers.prefer).toBe('count=exact');
  });

  it('fails loudly if the count header is missing', async () => {
    const { fetch } = fakeFetch({ body: [] });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    await expect(db.countSubscriptions()).rejects.toThrow(DbError);
  });

  it('calls the rate-limit RPC and validates the integer result', async () => {
    const { fetch, calls } = fakeFetch({ body: 3 }, { body: 'oops' });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    expect(await db.hitRateLimit(hashToken('ip'), new Date('2026-12-02T12:00:00Z'))).toBe(3);
    expect(calls[0]!.url.pathname).toBe('/rest/v1/rpc/hit_rate_limit');
    expect(calls[0]!.body).toMatchObject({ p_window_start: '2026-12-02T12:00:00.000Z' });
    await expect(db.hitRateLimit(hashToken('ip'), new Date())).rejects.toThrow();
  });

  it('maps a unique violation on ratings to "duplicate", other errors propagate', async () => {
    const { fetch } = fakeFetch(
      { status: 201 },
      { status: 409, body: { code: '23505', message: 'duplicate key' } },
      { status: 500, body: { code: 'XX000' } },
    );
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    const r = {
      subscriptionId: row.id,
      localDate: '2026-12-02',
      rating: 4,
      score: 70,
      factors: {},
      lat: 41,
      lon: 29,
    };
    expect(await db.insertRating(r)).toBe('ok');
    expect(await db.insertRating(r)).toBe('duplicate');
    await expect(db.insertRating(r)).rejects.toMatchObject({ status: 500, code: 'XX000' });
  });

  it('never puts response bodies (which may contain row data) into error messages', async () => {
    const { fetch } = fakeFetch({
      status: 400,
      body: { code: '22P02', message: 'secret row data 41.0,29.0' },
    });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    const err = (await db.deleteSubscription(row.id).then(
      () => null,
      (e: unknown) => e,
    )) as Error;
    expect(err.message).not.toContain('secret row data');
  });

  it('rejects rows that do not match the schema (e.g. an unknown language)', async () => {
    const { fetch } = fakeFetch({ body: [{ ...row, lang: 'de' }] });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    await expect(db.listSubscriptions(0, 10)).rejects.toThrow();
  });

  it('update sends only provided fields, mapped to column names, and skips empty patches', async () => {
    const { fetch, calls } = fakeFetch({ status: 204 });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    await db.updateSubscription(row.id, {});
    expect(calls).toHaveLength(0);
    await db.updateSubscription(row.id, { notifyHour: 9, lang: 'en' });
    expect(calls[0]!.body).toEqual({ notify_hour: 9, lang: 'en' });
  });

  it('delete reports whether a row existed', async () => {
    const { fetch } = fakeFetch({ body: [{ id: row.id }] }, { body: [] });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    expect(await db.deleteSubscription(row.id)).toBe(true);
    expect(await db.deleteSubscription(row.id)).toBe(false);
  });

  it('lists with stable ordering and paging', async () => {
    const { fetch, calls } = fakeFetch({ body: [row] });
    const db = createSupabaseDb({ url: URL_, secretKey: 'k', fetch });
    await db.listSubscriptions(1000, 500);
    const p = calls[0]!.url.searchParams;
    expect([p.get('order'), p.get('offset'), p.get('limit')]).toEqual(['id', '1000', '500']);
  });
});
