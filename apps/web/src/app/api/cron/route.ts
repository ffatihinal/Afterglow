import { forecastSunset } from '@afterglow/core';
import { getContext } from '@/server/context';
import { fail, jsonNoStore } from '@/server/http';
import { measured, record } from '@/server/metrics';
import { runNotifications } from '@/server/notify';
import { createPushSender } from '@/server/push';
import { bearer, secretsEqual } from '@/server/tokens';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Hourly notification run, called by the GitHub Actions schedule (ADR 0004).
 * T1: only callers presenting CRON_SECRET may trigger it; compared in constant time.
 */
export async function POST(request: Request) {
  const ctx = getContext();
  if (!ctx) return fail(503, 'not_configured');
  if (!secretsEqual(bearer(request.headers.get('authorization')) ?? '', ctx.env.CRON_SECRET)) {
    return fail(401, 'unauthorized');
  }

  const summary = await runNotifications({
    db: ctx.db,
    now: new Date(),
    forecast: async (lat, lon, date) => {
      const f = await measured('forecast', () => forecastSunset({ lat, lon, date }));
      return {
        score: f.result.score,
        label: f.result.label,
        sunsetIso: f.sun.sunset.toISOString(),
      };
    },
    send: createPushSender({
      publicKey: ctx.env.VAPID_PUBLIC_KEY,
      privateKey: ctx.env.VAPID_PRIVATE_KEY,
      subject: ctx.env.VAPID_SUBJECT,
    }),
  });
  // Counts only: no identifiers or locations in the response or logs.
  console.warn('notify run', JSON.stringify(summary));
  record((db) => db.addJobRun({ ...summary }));
  return jsonNoStore(summary);
}
