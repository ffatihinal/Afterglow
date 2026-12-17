/**
 * Visit counting from the browser (ADR 0007). A lasting random id exists only after the visitor
 * agrees; without it the server counts them for the current day only.
 */
import { z } from 'zod';
import type { Place } from './geocode';
import type { Lang } from './i18n';
import { readJson, writeJson } from './storage';

export type Consent = 'yes' | 'no';

const CONSENT = 'afterglow.consent';
const VISITOR = 'afterglow.visitor';

export const readConsent = (): Consent | undefined => readJson(CONSENT, z.enum(['yes', 'no']));

export function saveConsent(choice: Consent): void {
  writeJson(CONSENT, choice);
  if (choice === 'no') {
    try {
      window.localStorage.removeItem(VISITOR);
    } catch {
      /* storage unavailable: there is nothing to remove */
    }
  }
}

function visitorId(): string | undefined {
  if (readConsent() !== 'yes') return undefined;
  const existing = readJson(VISITOR, z.string().uuid());
  if (existing) return existing;
  const id = crypto.randomUUID();
  writeJson(VISITOR, id);
  return id;
}

function send(event: Record<string, unknown>): void {
  try {
    void fetch('/api/track', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* statistics must never break the page */
  }
}

/** `place` is given only when the visitor's own place is being looked up (one query). */
export function trackView(lang: Lang, place?: Place): void {
  const id = visitorId();
  send({
    type: 'view',
    lang,
    ...(id ? { visitorId: id } : {}),
    ...(place ? { place: { name: place.name.slice(0, 80), lat: place.lat, lon: place.lon } } : {}),
  });
}

export function trackSubscribeClick(): void {
  send({ type: 'subscribe_click' });
}

/** Reports that an uncaught error happened (a count only, no message). Returns the cleanup. */
export function trackClientErrors(): () => void {
  let left = 3;
  const report = () => {
    if (left-- > 0) send({ type: 'client_error' });
  };
  window.addEventListener('error', report);
  window.addEventListener('unhandledrejection', report);
  return () => {
    window.removeEventListener('error', report);
    window.removeEventListener('unhandledrejection', report);
  };
}
