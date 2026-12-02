import 'server-only';
import { createHash } from 'node:crypto';

/**
 * Fixed-window rate limiting keyed by a salted hash of the client IP (threat model T8).
 * The salt rotates daily (salt ‖ UTC date), so the stored key cannot be linked to an IP
 * across days, and raw IPs are never stored.
 */
export const WINDOW_MS = 60 * 60 * 1000;

export function windowStart(now: Date): Date {
  return new Date(Math.floor(now.getTime() / WINDOW_MS) * WINDOW_MS);
}

export function rateLimitKey(ip: string, salt: string, now: Date): Buffer {
  const day = now.toISOString().slice(0, 10);
  return createHash('sha256').update(`${salt}\u0000${day}\u0000${ip}`, 'utf8').digest();
}

/**
 * Best-effort client IP. On Vercel the platform sets x-forwarded-for; the left-most entry is
 * the client. Falls back to a shared bucket so a missing header cannot bypass the limit.
 */
export function clientIp(headers: Headers): string {
  const xff = headers.get('x-forwarded-for');
  const first = xff?.split(',')[0]?.trim();
  return first || headers.get('x-real-ip')?.trim() || 'unknown';
}
