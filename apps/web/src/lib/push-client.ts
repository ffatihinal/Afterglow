'use client';

import { z } from 'zod';
import { readJson, writeJson } from './storage';

/**
 * Browser side of sunset alerts: service worker registration, Web Push subscription and the
 * calls to our API. The manage token is kept only in this browser (ADR 0006).
 */

export const SUB_KEY = 'afterglow.subscription';

export const storedSubSchema = z.object({
  manageToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  icsUrl: z.string().url(),
  placeName: z.string().max(200),
});
export type StoredSub = z.infer<typeof storedSubSchema>;

export const settingsSchema = z.object({
  lat: z.number(),
  lon: z.number(),
  timezone: z.string(),
  notifyHour: z.number().int(),
  threshold: z.number().int(),
  lang: z.enum(['tr', 'en']),
});
export type Settings = z.infer<typeof settingsSchema>;

export type Support = 'supported' | 'needs-install' | 'unsupported';

/**
 * iOS/iPadOS only allows Web Push for apps added to the Home Screen (iOS 16.4+), so a Safari
 * tab there needs an "Add to Home Screen" hint rather than a subscribe button.
 */
export function pushSupport(nav: Navigator = navigator, win: Window = window): Support {
  const hasApis = 'serviceWorker' in nav && 'PushManager' in win && 'Notification' in win;
  if (hasApis) return 'supported';
  const ios = /iPad|iPhone|iPod/.test(nav.userAgent);
  return ios ? 'needs-install' : 'unsupported';
}

export function loadStoredSub(): StoredSub | undefined {
  return readJson(SUB_KEY, storedSubSchema);
}

function clearStoredSub() {
  try {
    window.localStorage.removeItem(SUB_KEY);
  } catch {
    /* ignore */
  }
}

/** base64url → Uint8Array, as PushManager.subscribe expects for applicationServerKey. */
export function urlBase64ToUint8Array(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const b64 = (base64url + pad).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export class PushFlowError extends Error {
  override readonly name = 'PushFlowError';
  constructor(readonly code: 'denied' | 'not_configured' | 'rate_limited' | 'capacity' | 'failed') {
    super(code);
  }
}

export interface SubscribeInput {
  lat: number;
  lon: number;
  timezone: string;
  placeName: string;
  notifyHour: number;
  threshold: number;
  lang: 'tr' | 'en';
}

const keyResponse = z.object({ publicKey: z.string().min(80) });
const subscribeResponse = z.object({
  manageToken: z.string(),
  icsToken: z.string(),
  icsUrl: z.string().url(),
});

export async function subscribeDevice(input: SubscribeInput): Promise<StoredSub> {
  const keyRes = await fetch('/api/push/public-key');
  if (keyRes.status === 503) throw new PushFlowError('not_configured');
  if (!keyRes.ok) throw new PushFlowError('failed');
  const { publicKey } = keyResponse.parse(await keyRes.json());

  // Must be called from a user gesture (the button click) for browsers to show the prompt.
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new PushFlowError('denied');

  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const pushSub = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });

  const res = await fetch('/api/subscriptions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      subscription: pushSub.toJSON(),
      lat: input.lat,
      lon: input.lon,
      timezone: input.timezone,
      notifyHour: input.notifyHour,
      threshold: input.threshold,
      lang: input.lang,
      consent: true,
    }),
  });
  if (!res.ok) {
    await pushSub.unsubscribe().catch(() => undefined);
    if (res.status === 429) throw new PushFlowError('rate_limited');
    if (res.status === 503) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new PushFlowError(body.error === 'capacity' ? 'capacity' : 'not_configured');
    }
    throw new PushFlowError('failed');
  }
  const created = subscribeResponse.parse(await res.json());
  const stored: StoredSub = {
    manageToken: created.manageToken,
    icsUrl: created.icsUrl,
    placeName: input.placeName,
  };
  writeJson(SUB_KEY, stored);
  return stored;
}

const auth = (s: StoredSub) => ({ authorization: `Bearer ${s.manageToken}` });

export async function fetchSettings(s: StoredSub): Promise<Settings | 'gone'> {
  const res = await fetch('/api/subscriptions', { headers: auth(s) });
  if (res.status === 404) {
    clearStoredSub();
    return 'gone';
  }
  if (!res.ok) throw new PushFlowError('failed');
  return settingsSchema.parse(await res.json());
}

export async function updateSettings(
  s: StoredSub,
  patch: Partial<Omit<Settings, 'lang'>> & { lang?: 'tr' | 'en' },
) {
  const res = await fetch('/api/subscriptions', {
    method: 'PATCH',
    headers: { ...auth(s), 'content-type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new PushFlowError('failed');
}

/** Deletes the server record (all personal data) and the browser's push subscription. */
export async function unsubscribeDevice(s: StoredSub) {
  const res = await fetch('/api/subscriptions', { method: 'DELETE', headers: auth(s) });
  if (!res.ok && res.status !== 404) throw new PushFlowError('failed');
  clearStoredSub();
  // The type says serviceWorker always exists, but it is absent in unsupported browsers.
  const reg =
    'serviceWorker' in navigator
      ? await navigator.serviceWorker.getRegistration('/sw.js')
      : undefined;
  const sub = await reg?.pushManager.getSubscription();
  await sub?.unsubscribe().catch(() => undefined);
}

export type RateResult = 'ok' | 'already' | 'outside_window' | 'failed';

export async function rateSunset(s: StoredSub, date: string, rating: number): Promise<RateResult> {
  const res = await fetch('/api/ratings', {
    method: 'POST',
    headers: { ...auth(s), 'content-type': 'application/json' },
    body: JSON.stringify({ date, rating }),
  });
  if (res.status === 201) return 'ok';
  if (res.status === 409) return 'already';
  if (res.status === 422) return 'outside_window';
  return 'failed';
}

/** Asks the server to send a test push to this device; returns false if it could not. */
export async function sendTestPush(s: StoredSub): Promise<boolean> {
  const res = await fetch('/api/subscriptions/test', { method: 'POST', headers: auth(s) });
  return res.ok;
}

/** webcal:// makes phones offer "subscribe to calendar" instead of downloading a file. */
export function webcalUrl(icsUrl: string): string {
  return icsUrl.replace(/^https?:/, 'webcal:');
}
