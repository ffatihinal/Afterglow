import type { ServerEnv } from '@/server/env';

/**
 * A complete, valid configuration for route tests. The VAPID pair is a throwaway key
 * generated for tests only; it is not used anywhere real.
 */
export const testEnv: ServerEnv = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_test_xxxxxxxxxxxx',
  RATE_LIMIT_SALT: 's'.repeat(32),
  CRON_SECRET: 'c'.repeat(40),
  VAPID_PUBLIC_KEY:
    'BBJ4wXGboIsTeombbR84bR55JynC7rNh7FxDpJSXqQhL5fPjxCEkcCydbQT6nGUkrxPRAjdE_4tGwZxMgJ7rBag',
  VAPID_PRIVATE_KEY: 'gQcG0ZRM-HpIhwqsMYvH5pej1KlFb_2ZjlgD_XVRPZI',
  VAPID_SUBJECT: 'https://afterglow.test',
  MAX_SUBSCRIPTIONS: 100,
  SUBSCRIBE_LIMIT_PER_HOUR: 100,
};
