import webpush from 'web-push';
import type { ServerEnv } from '@/server/env';

// A fresh throwaway VAPID pair per test run: no key-shaped values are committed to the repo.
const vapid = webpush.generateVAPIDKeys();

/** A complete, valid configuration for route tests. Nothing here is used anywhere real. */
export const testEnv: ServerEnv = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SECRET_KEY: 'test-secret-key-not-real-0000',
  RATE_LIMIT_SALT: 's'.repeat(32),
  CRON_SECRET: 'c'.repeat(40),
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: 'https://afterglow.test',
  MAX_SUBSCRIPTIONS: 100,
  SUBSCRIBE_LIMIT_PER_HOUR: 100,
};
