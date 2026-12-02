import 'server-only';
import { createSupabaseDb, type Db } from './db';
import { readServerEnv, type ServerEnv } from './env';

/**
 * The one place routes obtain their dependencies. Tests replace this module with
 * `vi.mock('@/server/context')` to inject an in-memory database and a fixed configuration.
 */
export interface Context {
  env: ServerEnv;
  db: Db;
}

let cached: Context | null | undefined;

export function getContext(): Context | null {
  if (cached === undefined) {
    const env = readServerEnv();
    cached = env
      ? { env, db: createSupabaseDb({ url: env.SUPABASE_URL, secretKey: env.SUPABASE_SECRET_KEY }) }
      : null;
  }
  return cached;
}
