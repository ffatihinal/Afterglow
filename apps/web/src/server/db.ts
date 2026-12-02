import 'server-only';
import type { FetchLike } from '@afterglow/core';
import { z } from 'zod';
import { toByteaHex } from './tokens';

/**
 * Data access for Phase 3, over Supabase's REST API (PostgREST) with the SECRET key.
 * Only server code may import this (`server-only`). Routes depend on the `Db` interface, so
 * tests can substitute an in-memory fake.
 */

export interface SubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  manageTokenHash: Buffer;
  icsTokenHash: Buffer;
  lat: number;
  lon: number;
  timezone: string;
  notifyHour: number;
  threshold: number;
  lang: 'tr' | 'en';
}

export const subscriptionRowSchema = z.object({
  id: z.string().uuid(),
  endpoint: z.string(),
  p256dh: z.string(),
  auth: z.string(),
  lat: z.coerce.number(),
  lon: z.coerce.number(),
  timezone: z.string(),
  notify_hour: z.number().int(),
  threshold: z.number().int(),
  lang: z.enum(['tr', 'en']),
  last_notified_on: z.string().nullable(),
  failure_count: z.number().int(),
});
export type SubscriptionRow = z.infer<typeof subscriptionRowSchema>;

/** Never select the token hashes back out; they have no use outside lookups. */
const ROW_COLUMNS = Object.keys(subscriptionRowSchema.shape).join(',');

export type SubscriptionPatch = Partial<
  Pick<SubscriptionInput, 'lat' | 'lon' | 'timezone' | 'notifyHour' | 'threshold' | 'lang'>
>;

export interface RatingInput {
  subscriptionId: string;
  localDate: string;
  rating: number;
  score: number;
  factors: Record<string, unknown>;
  lat: number;
  lon: number;
}

export interface Db {
  /** Inserts; an existing row with the same push endpoint is replaced (device re-subscribed). */
  upsertSubscription(input: SubscriptionInput): Promise<string>;
  findByManageHash(hash: Buffer): Promise<SubscriptionRow | null>;
  findByIcsHash(hash: Buffer): Promise<SubscriptionRow | null>;
  updateSubscription(id: string, patch: SubscriptionPatch): Promise<void>;
  deleteSubscription(id: string): Promise<boolean>;
  countSubscriptions(): Promise<number>;
  hitRateLimit(key: Buffer, windowStart: Date): Promise<number>;
  /** 'duplicate' when this subscription already rated that date. */
  insertRating(input: RatingInput): Promise<'ok' | 'duplicate'>;
  /** Atomically marks `localDate` as processed; false if that day or a later one already was. */
  claimNotification(id: string, localDate: string): Promise<boolean>;
  setFailureCount(id: string, count: number): Promise<void>;
  listSubscriptions(offset: number, limit: number): Promise<SubscriptionRow[]>;
}

export class DbError extends Error {
  override readonly name = 'DbError';
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export interface SupabaseDbOptions {
  url: string;
  secretKey: string;
  fetch?: FetchLike;
  timeoutMs?: number;
}

const pgErrorSchema = z.object({ code: z.string().optional(), message: z.string().optional() });

export function createSupabaseDb(opts: SupabaseDbOptions): Db {
  const doFetch = opts.fetch ?? fetch;
  const base = `${opts.url.replace(/\/$/, '')}/rest/v1`;
  const timeoutMs = opts.timeoutMs ?? 8000;

  async function call(
    method: string,
    path: string,
    init: { body?: unknown; prefer?: string; params?: Record<string, string> } = {},
  ): Promise<{ status: number; body: unknown; headers: Headers }> {
    const qs = init.params ? `?${new URLSearchParams(init.params).toString()}` : '';
    const headers: Record<string, string> = {
      apikey: opts.secretKey,
      accept: 'application/json',
    };
    if (init.body !== undefined) headers['content-type'] = 'application/json';
    if (init.prefer) headers.prefer = init.prefer;
    const res = await doFetch(`${base}/${path}${qs}`, {
      method,
      headers,
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    const body: unknown = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const pg = pgErrorSchema.safeParse(body);
      // Never echo the body: it may contain row data. Code + status are enough to act on.
      throw new DbError(`database request failed (${res.status})`, res.status, pg.data?.code);
    }
    return { status: res.status, body, headers: res.headers };
  }

  const rows = (body: unknown) => z.array(subscriptionRowSchema).parse(body);
  const eqHash = (h: Buffer) => `eq.${toByteaHex(h)}`;

  async function findOne(column: string, hash: Buffer) {
    const { body } = await call('GET', 'subscriptions', {
      params: { select: ROW_COLUMNS, [column]: eqHash(hash), limit: '1' },
    });
    return rows(body)[0] ?? null;
  }

  return {
    async upsertSubscription(i) {
      await call('DELETE', 'subscriptions', { params: { endpoint: `eq.${i.endpoint}` } });
      const { body } = await call('POST', 'subscriptions', {
        prefer: 'return=representation',
        params: { select: 'id' },
        body: {
          endpoint: i.endpoint,
          p256dh: i.p256dh,
          auth: i.auth,
          manage_token_hash: toByteaHex(i.manageTokenHash),
          ics_token_hash: toByteaHex(i.icsTokenHash),
          lat: i.lat,
          lon: i.lon,
          timezone: i.timezone,
          notify_hour: i.notifyHour,
          threshold: i.threshold,
          lang: i.lang,
        },
      });
      const [row] = z.array(z.object({ id: z.string().uuid() })).parse(body);
      if (!row) throw new DbError('insert returned no row', 500);
      return row.id;
    },

    findByManageHash: (h) => findOne('manage_token_hash', h),
    findByIcsHash: (h) => findOne('ics_token_hash', h),

    async updateSubscription(id, p) {
      const body: Record<string, unknown> = {};
      if (p.lat !== undefined) body.lat = p.lat;
      if (p.lon !== undefined) body.lon = p.lon;
      if (p.timezone !== undefined) body.timezone = p.timezone;
      if (p.notifyHour !== undefined) body.notify_hour = p.notifyHour;
      if (p.threshold !== undefined) body.threshold = p.threshold;
      if (p.lang !== undefined) body.lang = p.lang;
      if (Object.keys(body).length === 0) return;
      await call('PATCH', 'subscriptions', { params: { id: `eq.${id}` }, body });
    },

    async deleteSubscription(id) {
      const { body } = await call('DELETE', 'subscriptions', {
        prefer: 'return=representation',
        params: { id: `eq.${id}`, select: 'id' },
      });
      return z.array(z.unknown()).parse(body).length > 0;
    },

    async countSubscriptions() {
      const { headers } = await call('GET', 'subscriptions', {
        prefer: 'count=exact',
        params: { select: 'id', limit: '1' },
      });
      // Content-Range: "0-0/123" or "*/0"
      const total = /\/(\d+)$/.exec(headers.get('content-range') ?? '')?.[1];
      if (total === undefined) throw new DbError('missing content-range count', 500);
      return Number(total);
    },

    async hitRateLimit(key, windowStart) {
      const { body } = await call('POST', 'rpc/hit_rate_limit', {
        body: { p_key: toByteaHex(key), p_window_start: windowStart.toISOString() },
      });
      return z.number().int().parse(body);
    },

    async insertRating(r) {
      try {
        await call('POST', 'ratings', {
          body: {
            subscription_id: r.subscriptionId,
            local_date: r.localDate,
            rating: r.rating,
            score: r.score,
            factors: r.factors,
            lat: r.lat,
            lon: r.lon,
          },
        });
        return 'ok';
      } catch (e) {
        if (e instanceof DbError && e.code === '23505') return 'duplicate';
        throw e;
      }
    },

    async claimNotification(id, localDate) {
      const { body } = await call('PATCH', 'subscriptions', {
        prefer: 'return=representation',
        params: {
          id: `eq.${id}`,
          // Monotonic: only a LATER date can be claimed, so a run with an older clock (skew, a
          // very late cron) can never re-claim a day that was already processed.
          or: `(last_notified_on.is.null,last_notified_on.lt.${localDate})`,
          select: 'id',
        },
        body: { last_notified_on: localDate },
      });
      return z.array(z.unknown()).parse(body).length === 1;
    },

    async setFailureCount(id, count) {
      await call('PATCH', 'subscriptions', {
        params: { id: `eq.${id}` },
        body: { failure_count: count },
      });
    },

    async listSubscriptions(offset, limit) {
      const { body } = await call('GET', 'subscriptions', {
        params: { select: ROW_COLUMNS, order: 'id', offset: String(offset), limit: String(limit) },
      });
      return rows(body);
    },
  };
}
