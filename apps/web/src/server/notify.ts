import type { ScoreLabel } from '@afterglow/core';
import { messages } from '@/lib/i18n';
import type { Db, SubscriptionRow } from './db';
import { localParts } from './local-time';

/**
 * The hourly notification run (called by /api/cron). Pure orchestration: every side effect
 * (database, weather, push) is injected, so the whole decision logic is unit-testable.
 *
 * Delivery is AT MOST ONCE per subscription per local day: the day is claimed atomically
 * *before* sending (threat model T10). A transient push failure therefore loses that day's
 * alert rather than risking a duplicate. A failed weather fetch does NOT claim, so the next
 * hourly run retries.
 */

export interface Prediction {
  score: number;
  label: ScoreLabel;
  sunsetIso: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
  /** Seconds the push service should keep trying: no point after sunset. */
  ttl: number;
}

export type SendResult = 'ok' | 'gone' | 'failed';

export interface NotifyDeps {
  db: Db;
  now: Date;
  forecast: (lat: number, lon: number, date: string) => Promise<Prediction | null>;
  send: (sub: SubscriptionRow, payload: PushPayload) => Promise<SendResult>;
  pageSize?: number;
}

export interface NotifySummary {
  scanned: number;
  due: number;
  forecasts: number;
  forecastErrors: number;
  alreadyClaimed: number;
  tooLate: number;
  belowThreshold: number;
  notified: number;
  removed: number;
  failed: number;
}

/** After this many consecutive non-404/410 failures an endpoint is considered dead. */
export const MAX_FAILURES = 5;

export function buildPayload(
  sub: SubscriptionRow,
  p: Prediction,
  date: string,
  now: Date,
): PushPayload {
  const t = messages[sub.lang];
  const time = new Intl.DateTimeFormat(sub.lang === 'tr' ? 'tr-TR' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: sub.timezone,
  }).format(new Date(p.sunsetIso));
  const ttl = Math.max(60, Math.floor((Date.parse(p.sunsetIso) - now.getTime()) / 1000));
  return {
    title: t.pushTitle,
    // Score and time only: no place name or coordinates in the payload (threat model T4).
    body: t.pushBody(p.score, t.labels[p.label], time),
    url: '/',
    tag: `sunset-${date}`,
    ttl,
  };
}

export async function runNotifications(deps: NotifyDeps): Promise<NotifySummary> {
  const s: NotifySummary = {
    scanned: 0,
    due: 0,
    forecasts: 0,
    forecastErrors: 0,
    alreadyClaimed: 0,
    tooLate: 0,
    belowThreshold: 0,
    notified: 0,
    removed: 0,
    failed: 0,
  };
  const pageSize = deps.pageSize ?? 500;
  const cache = new Map<string, Promise<Prediction | null>>();
  const predict = (lat: number, lon: number, date: string) => {
    const key = `${lat},${lon},${date}`;
    let p = cache.get(key);
    if (!p) {
      s.forecasts++;
      p = deps.forecast(lat, lon, date).catch(() => null);
      cache.set(key, p);
    }
    return p;
  };

  for (let offset = 0; ; offset += pageSize) {
    const page = await deps.db.listSubscriptions(offset, pageSize);
    for (const sub of page) {
      s.scanned++;
      const { date, hour } = localParts(deps.now, sub.timezone);
      // Due once the chosen hour has arrived (late cron runs still count), once per day.
      if (hour < sub.notify_hour) continue;
      if (sub.last_notified_on !== null && sub.last_notified_on >= date) continue;
      s.due++;

      const prediction = await predict(sub.lat, sub.lon, date);
      if (!prediction) {
        s.forecastErrors++;
        continue; // not claimed: the next run retries
      }
      if (!(await deps.db.claimNotification(sub.id, date))) {
        s.alreadyClaimed++;
        continue;
      }
      if (deps.now.getTime() >= Date.parse(prediction.sunsetIso)) {
        s.tooLate++;
        continue;
      }
      if (prediction.score < sub.threshold) {
        s.belowThreshold++;
        continue;
      }

      const result = await deps.send(sub, buildPayload(sub, prediction, date, deps.now));
      if (result === 'ok') {
        s.notified++;
        if (sub.failure_count > 0) await deps.db.setFailureCount(sub.id, 0);
      } else if (result === 'gone' || sub.failure_count + 1 >= MAX_FAILURES) {
        await deps.db.deleteSubscription(sub.id);
        s.removed++;
      } else {
        await deps.db.setFailureCount(sub.id, sub.failure_count + 1);
        s.failed++;
      }
    }
    if (page.length < pageSize) break;
  }
  return s;
}
