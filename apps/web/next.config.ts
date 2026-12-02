import type { NextConfig } from 'next';

const config: NextConfig = {
  // @afterglow/core ships TypeScript source (no build step), so Next must compile it.
  transpilePackages: ['@afterglow/core'],
  poweredByHeader: false,
  // The core package uses ESM-style `./file.js` specifiers that point at `.ts` sources.
  webpack(config: { resolve: { extensionAlias?: Record<string, string[]> } }) {
    config.resolve.extensionAlias = { '.js': ['.ts', '.tsx', '.js'] };
    return config;
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
        ],
      },
    ];
  },
};

export default config;
