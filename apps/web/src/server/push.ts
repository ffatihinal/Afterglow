import 'server-only';
import webpush, { WebPushError } from 'web-push';
import type { SubscriptionRow } from './db';
import type { PushPayload, SendResult } from './notify';
import { isAllowedPushEndpoint } from './push-endpoint';

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  /** Contact for push services: an https URL or mailto: address. */
  subject: string;
}

/** Sends one Web Push message; classifies failures for the notification run (T13). */
export function createPushSender(vapid: VapidConfig) {
  return async (sub: SubscriptionRow, payload: PushPayload): Promise<SendResult> => {
    // Defence in depth for T7: endpoints were validated on subscribe; check again before we
    // make the server issue a request.
    if (!isAllowedPushEndpoint(sub.endpoint)) return 'gone';
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({
          title: payload.title,
          body: payload.body,
          url: payload.url,
          tag: payload.tag,
        }),
        { TTL: payload.ttl, urgency: 'normal', timeout: 10_000, vapidDetails: vapid },
      );
      return 'ok';
    } catch (e) {
      if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410))
        return 'gone';
      return 'failed';
    }
  };
}
