import { getContext } from '@/server/context';
import { fail, jsonNoStore } from '@/server/http';

export const dynamic = 'force-dynamic';

/** The VAPID *public* key the browser needs to subscribe. Public by design. */
export function GET() {
  const ctx = getContext();
  if (!ctx) return fail(503, 'not_configured');
  return jsonNoStore({ publicKey: ctx.env.VAPID_PUBLIC_KEY });
}
