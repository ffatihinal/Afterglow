import { createHash } from 'node:crypto';
import { forecastSunset, type SunsetForecast } from '@afterglow/core';
import { addDays } from '@/lib/dates';
import { messages } from '@/lib/i18n';
import { getContext } from '@/server/context';
import { buildCalendar, type IcsEvent } from '@/server/ics';
import { localParts } from '@/server/local-time';
import { measured } from '@/server/metrics';
import { hashToken, tokenSchema } from '@/server/tokens';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DAYS = 7;

/**
 * Private calendar feed: `/api/cal/<ics_token>.ics`. Lists the coming evenings whose forecast
 * clears the subscriber's threshold. Exposes only times and scores, never a location (T4/T5).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const notFound = () =>
    new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const ctx = getContext();
  if (!ctx) return new Response('Not configured', { status: 503 });

  const raw = (await params).token.replace(/\.ics$/, '');
  const token = tokenSchema.safeParse(raw);
  if (!token.success) return notFound();
  const sub = await ctx.db.findByIcsHash(hashToken(token.data));
  if (!sub) return notFound();

  const t = messages[sub.lang];
  const now = new Date();
  const today = localParts(now, sub.timezone).date;
  // A stable, non-reversible per-subscription part for event UIDs.
  const uidPart = createHash('sha256').update(sub.id).digest('hex').slice(0, 12);

  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i));
  const forecasts = await Promise.all(
    days.map((date) =>
      measured('forecast', () => forecastSunset({ lat: sub.lat, lon: sub.lon, date })).catch(
        (): SunsetForecast | null => null,
      ),
    ),
  );

  const events: IcsEvent[] = [];
  forecasts.forEach((f, i) => {
    if (!f || f.result.score < sub.threshold) return;
    events.push({
      uid: `${days[i] ?? ''}-${uidPart}@afterglow`,
      start: f.sun.goldenHourStart,
      end: f.sun.civilDusk,
      summary: `🌅 ${t.labels[f.result.label]} ${f.result.score}/100`,
      description: f.result.reasons.map((r) => t.reasons[r.code]).join('\n'),
    });
  });

  return new Response(buildCalendar({ name: 'Afterglow', events, now }), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      // The URL itself is the secret; caching by URL is safe and spares the free weather quota.
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=21600',
    },
  });
}
