import 'server-only';
import type { Db, SubscriptionRow } from './db';
import { bearer, hashToken, tokenSchema } from './tokens';

/**
 * Resolves the subscription that the `Authorization: Bearer <manage_token>` header
 * refers to. Unknown, malformed and missing tokens all yield null, so callers answer
 * 404 and never reveal whether a subscription exists (threat model T2).
 */
export async function subscriptionFromRequest(
  request: Request,
  db: Db,
): Promise<SubscriptionRow | null> {
  const token = tokenSchema.safeParse(bearer(request.headers.get('authorization')));
  if (!token.success) return null;
  return db.findByManageHash(hashToken(token.data));
}
