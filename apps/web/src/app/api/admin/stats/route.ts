import { getContext } from '@/server/context';
import { fail, jsonNoStore } from '@/server/http';
import { statsNow } from '@/server/metrics';
import { serviceUsage } from '@/server/services';
import { bearer, secretsEqual } from '@/server/tokens';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Admin statistics (threat model T15): Bearer ADMIN_TOKEN, compared in constant time. */
export async function GET(request: Request) {
  const ctx = getContext();
  const token = ctx?.env.ADMIN_TOKEN;
  if (!ctx || !token) return fail(503, 'not_configured');
  if (!secretsEqual(bearer(request.headers.get('authorization')) ?? '', token)) {
    return fail(401, 'unauthorized');
  }
  try {
    const stats = await ctx.db.adminStats(statsNow().date);
    return jsonNoStore({ stats, services: serviceUsage(stats) });
  } catch (e) {
    console.error('admin stats failed', e instanceof Error ? e.message : 'unknown');
    return fail(502, 'database');
  }
}
