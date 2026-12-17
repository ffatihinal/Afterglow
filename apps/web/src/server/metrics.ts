import 'server-only';
import { after } from 'next/server';
import { getContext } from './context';
import type { Db } from './db';
import { localParts } from './local-time';

/** "Today" on the admin page is the owner's day, not UTC. */
export const statsNow = (now: Date = new Date()) => localParts(now, 'Europe/Istanbul');

/**
 * Writes statistics without ever delaying or failing the request they describe: unconfigured
 * deployments skip it, and errors (for example a missing migration) are only logged.
 */
export function record(write: (db: Db) => Promise<void>): void {
  const ctx = getContext();
  if (!ctx) return;
  const task = () =>
    write(ctx.db).catch((e: unknown) => {
      console.warn('stats write failed', e instanceof Error ? e.message : 'unknown');
    });
  try {
    after(task);
  } catch {
    void task(); // outside a request scope (unit tests)
  }
}

/** Counts an upstream call and its duration; failures are counted as `<metric>_error`. */
export async function measured<T>(metric: string, call: () => Promise<T>): Promise<T> {
  const start = Date.now();
  const count = (name: string) => {
    const ms = Date.now() - start;
    record((db) => db.bumpCounter(statsNow().date, name, ms));
  };
  try {
    const result = await call();
    count(metric);
    return result;
  } catch (e) {
    count(`${metric}_error`);
    throw e;
  }
}
