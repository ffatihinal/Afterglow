import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/**
 * Capability tokens (ADR 0006): 32 random bytes from the OS CSPRNG, encoded as base64url
 * (43 characters, URL-safe, no padding). Only their SHA-256 digest is ever stored.
 */
export const TOKEN_BYTES = 32;
export const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'malformed token');

export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

export function hashToken(token: string): Buffer {
  return createHash('sha256').update(token, 'utf8').digest();
}

/** Hex form PostgREST accepts for `bytea` values: `\x` followed by lowercase hex. */
export function toByteaHex(buf: Buffer): string {
  return `\\x${buf.toString('hex')}`;
}

/**
 * Constant-time comparison of two secrets of any length (threat model T1).
 * Comparing equal-length digests avoids leaking the length or the position of the
 * first differing byte through timing.
 */
export function secretsEqual(a: string, b: string): boolean {
  const da = createHash('sha256').update(a, 'utf8').digest();
  const db = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(da, db);
}

/** Extracts a bearer token from an Authorization header value; undefined if absent or malformed. */
export function bearer(header: string | null): string | undefined {
  const m = /^Bearer ([^\s]+)$/.exec(header ?? '');
  return m?.[1];
}
