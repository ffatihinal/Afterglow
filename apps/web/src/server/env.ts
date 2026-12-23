import 'server-only';
import { z } from 'zod';

/**
 * Server configuration, validated once. Secrets come only from environment variables
 * (never NEXT_PUBLIC_*, which would ship them to the browser). When Phase 3 is not
 * configured (local dev, CI, forks) the feature routes answer 503 instead of crashing.
 */
const envSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SECRET_KEY: z.string().min(20),
  /** ≥ 32 random characters; rotates the rate-limit key space. */
  RATE_LIMIT_SALT: z.string().min(32),
  /** Shared secret for /api/cron (GitHub Actions sends it as a Bearer token). ≥ 32 chars. */
  CRON_SECRET: z.string().min(32),
  /** Web Push (VAPID) key pair, base64url. Generate with `npx web-push generate-vapid-keys`. */
  VAPID_PUBLIC_KEY: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
  VAPID_PRIVATE_KEY: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  VAPID_SUBJECT: z.string().regex(/^(https:\/\/|mailto:)/),
  /** Opens /admin (≥ 8 chars; wrong attempts are rate limited per IP). Optional: without a valid value the admin API stays off. */
  ADMIN_TOKEN: z.string().min(8).optional().catch(undefined),
  MAX_SUBSCRIPTIONS: z.coerce.number().int().positive().default(5000),
  SUBSCRIBE_LIMIT_PER_HOUR: z.coerce.number().int().positive().default(10),
});
export type ServerEnv = z.infer<typeof envSchema>;

export function readServerEnv(
  source: Record<string, string | undefined> = process.env,
): ServerEnv | null {
  const parsed = envSchema.safeParse(source);
  return parsed.success ? parsed.data : null;
}
