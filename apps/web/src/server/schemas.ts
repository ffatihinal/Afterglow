import { z } from 'zod';
import { isAllowedPushEndpoint } from './push-endpoint';

const base64url = /^[A-Za-z0-9_-]+={0,2}$/;

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** ~10 km: what we store (migration 0002); the DB column enforces it too. */
export const roundCoord = (x: number) => Math.round(x * 10) / 10;

const lat = z.number().finite().min(-90).max(90);
const lon = z.number().finite().min(-180).max(180);
const timezone = z.string().min(1).max(64).refine(isValidTimeZone, 'unknown time zone');
const notifyHour = z.number().int().min(0).max(23);
const threshold = z.number().int().min(0).max(100);
const lang = z.enum(['tr', 'en']);

export const subscribeSchema = z
  .object({
    subscription: z.object({
      endpoint: z.string().max(1024).refine(isAllowedPushEndpoint, 'push endpoint not allowed'),
      keys: z.object({
        p256dh: z.string().min(16).max(200).regex(base64url),
        auth: z.string().min(8).max(100).regex(base64url),
      }),
    }),
    lat,
    lon,
    timezone,
    notifyHour,
    threshold,
    lang,
    /** Explicit consent to storing an approximate location (threat model §8). */
    consent: z.literal(true),
  })
  .strict();

export const patchSchema = z
  .object({
    lat: lat.optional(),
    lon: lon.optional(),
    timezone: timezone.optional(),
    notifyHour: notifyHour.optional(),
    threshold: threshold.optional(),
    lang: lang.optional(),
  })
  .strict()
  .refine((p) => (p.lat === undefined) === (p.lon === undefined), 'lat and lon change together')
  .refine((p) => Object.keys(p).length > 0, 'nothing to update');

export const ratingSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    rating: z.number().int().min(1).max(5),
  })
  .strict();

export const geocodeQuerySchema = z.object({
  q: z.string().trim().min(2).max(64),
  lang: lang.default('en'),
});
