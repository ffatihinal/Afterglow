/**
 * localStorage can throw (private mode, blocked cookies) or contain garbage written by an older
 * version, so every read is wrapped and validated; the app must work without it.
 */
import { z } from 'zod';

export function readJson<T>(key: string, schema: z.ZodType<T>): T | undefined {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return undefined;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore: persistence is a convenience */
  }
}

export const placeSchema = z.object({
  name: z.string().max(200),
  detail: z.string().max(200),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  timezone: z.string().max(64),
});

export const langSchema = z.enum(['tr', 'en']);
