import type { NextConfig } from 'next';

const isProd = process.env.NODE_ENV === 'production';

/**
 * Content-Security-Policy. Everything not listed is blocked.
 * Known limitation: Next.js injects inline bootstrap scripts, so `script-src` needs
 * 'unsafe-inline' unless nonces are added (which forces dynamic rendering). `object-src`,
 * `base-uri`, `frame-ancestors` and `connect-src` still contain most injection impact.
 * Dev mode needs 'unsafe-eval' for hot reload, so the policy is production-only.
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tiles.openfreemap.org",
  "font-src 'self' https://tiles.openfreemap.org",
  "connect-src 'self' https://tiles.openfreemap.org https://geocoding-api.open-meteo.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  // @afterglow/core ships TypeScript source (no build step), so Next must compile it.
  transpilePackages: ['@afterglow/core'],
  poweredByHeader: false,
  // The core package uses ESM-style `./file.js` specifiers that point at `.ts` sources.
  webpack(config: { resolve: { extensionAlias?: Record<string, string[]> } }) {
    config.resolve.extensionAlias = { '.js': ['.ts', '.tsx', '.js'] };
    return config;
  },
  headers() {
    return Promise.resolve([
      {
        source: '/(.*)',
        headers: [
          ...(isProd ? [{ key: 'Content-Security-Policy', value: csp }] : []),
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
        ],
      },
    ]);
  },
};

export default config;
