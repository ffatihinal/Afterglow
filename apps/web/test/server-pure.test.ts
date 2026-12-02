// @vitest-environment node
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isAllowedPushEndpoint } from '@/server/push-endpoint';
import { clientIp, rateLimitKey, windowStart } from '@/server/rate-limit';
import {
  bearer,
  generateToken,
  hashToken,
  secretsEqual,
  toByteaHex,
  tokenSchema,
} from '@/server/tokens';

describe('tokens', () => {
  it('are 43-char base64url strings that pass the schema', () => {
    const t = generateToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenSchema.safeParse(t).success).toBe(true);
  });
  it('are unique (no collisions in 10k draws)', () => {
    const s = new Set(Array.from({ length: 10_000 }, generateToken));
    expect(s.size).toBe(10_000);
  });
  it('hash to 32 bytes and render as PostgREST bytea hex', () => {
    const h = hashToken('abc');
    expect(h).toHaveLength(32);
    expect(toByteaHex(h)).toBe(
      '\\xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
  it.each(['', 'short', 'x'.repeat(44), 'a'.repeat(42) + '=', 'a'.repeat(42) + '/'])(
    'schema rejects %j',
    (t) => {
      expect(tokenSchema.safeParse(t).success).toBe(false);
    },
  );
});

describe('secretsEqual (constant-time compare)', () => {
  it('matches only identical strings', () => {
    expect(secretsEqual('s3cret', 's3cret')).toBe(true);
    expect(secretsEqual('s3cret', 's3creT')).toBe(false);
    expect(secretsEqual('s3cret', 's3cret ')).toBe(false);
    expect(secretsEqual('', 'x')).toBe(false);
  });
  it('property: equals string equality for any input', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (a, b) => {
        expect(secretsEqual(a, b)).toBe(a === b);
      }),
    );
  });
});

describe('bearer', () => {
  it.each([
    ['Bearer abc', 'abc'],
    ['bearer abc', undefined],
    ['Bearer', undefined],
    ['Bearer a b', undefined],
    [null, undefined],
  ])('%j → %j', (h, expected) => {
    expect(bearer(h)).toBe(expected);
  });
});

describe('isAllowedPushEndpoint (SSRF guard)', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/QH2...',
    'https://db5p.notify.windows.com/w/?token=abc',
  ])('allows real push service %s', (u) => {
    expect(isAllowedPushEndpoint(u)).toBe(true);
  });
  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com.evil.com/x',
    'https://evilfcm.googleapis.com/x',
    'https://push.apple.com/x',
    'https://evil.com/.push.apple.com',
    'https://user:pw@fcm.googleapis.com/x',
    'https://fcm.googleapis.com:8443/x',
    'https://169.254.169.254/latest/meta-data',
    'https://localhost/x',
    'file:///etc/passwd',
    'not a url',
  ])('rejects %s', (u) => {
    expect(isAllowedPushEndpoint(u)).toBe(false);
  });
  it('property: any host outside the allowlist is rejected', () => {
    fc.assert(
      fc.property(fc.webUrl({ validSchemes: ['https'] }), (u) => {
        const host = new URL(u).hostname;
        const allowed =
          host === 'fcm.googleapis.com' ||
          host === 'updates.push.services.mozilla.com' ||
          (host.endsWith('.push.apple.com') && host.length > 14) ||
          (host.endsWith('.notify.windows.com') && host.length > 19);
        if (!allowed) expect(isAllowedPushEndpoint(u)).toBe(false);
      }),
    );
  });
});

describe('rate limiting helpers', () => {
  const now = new Date('2026-12-02T12:34:56Z');
  it('buckets requests into hourly windows', () => {
    expect(windowStart(now).toISOString()).toBe('2026-12-02T12:00:00.000Z');
  });
  it('keys are 32-byte digests that change with IP, salt and day (no stable IP linkage)', () => {
    const k = rateLimitKey('1.2.3.4', 'salt', now);
    expect(k).toHaveLength(32);
    expect(k.equals(rateLimitKey('1.2.3.4', 'salt', now))).toBe(true);
    expect(k.equals(rateLimitKey('1.2.3.5', 'salt', now))).toBe(false);
    expect(k.equals(rateLimitKey('1.2.3.4', 'other', now))).toBe(false);
    expect(k.equals(rateLimitKey('1.2.3.4', 'salt', new Date('2026-12-03T12:00:00Z')))).toBe(false);
    expect(k.toString('hex')).not.toContain(Buffer.from('1.2.3.4').toString('hex'));
  });
  it('takes the left-most forwarded IP, with safe fallbacks', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': '9.9.9.9, 10.0.0.1' }))).toBe('9.9.9.9');
    expect(clientIp(new Headers({ 'x-real-ip': '8.8.8.8' }))).toBe('8.8.8.8');
    expect(clientIp(new Headers())).toBe('unknown');
  });
});
