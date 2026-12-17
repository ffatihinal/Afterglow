'use client';

import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import type { Place } from '@/lib/geocode';
import type { Lang, Messages } from '@/lib/i18n';
import {
  fetchSettings,
  loadStoredSub,
  PushFlowError,
  pushSupport,
  sendTestPush,
  SUB_KEY,
  subscribeDevice,
  unsubscribeDevice,
  updateSettings,
  webcalUrl,
  type Settings,
  type StoredSub,
  type Support,
} from '@/lib/push-client';
import { trackSubscribeClick } from '@/lib/analytics';
import { writeJson } from '@/lib/storage';

interface Props {
  t: Messages;
  lang: Lang;
  place: Place;
  onSubscriptionChange?: (sub: StoredSub | undefined) => void;
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 8); // 08:00 … 19:00
const THRESHOLDS = ['40', '60', '75'] as const;
const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;

/**
 * "Bana haber ver": opt-in to daily sunset alerts for the current place.
 * The subscribe button is disabled until the user ticks the explicit consent box
 * (threat model §8); turning alerts off deletes the server record.
 */
export function NotifyPanel({ t, lang, place, onSubscriptionChange }: Props) {
  const [support, setSupport] = useState<Support | undefined>(undefined);
  const [sub, setSub] = useState<StoredSub | undefined>(undefined);
  const [settings, setSettings] = useState<Settings | undefined>(undefined);
  const [hour, setHour] = useState(12);
  const [threshold, setThreshold] = useState<(typeof THRESHOLDS)[number]>('60');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PushFlowError['code'] | undefined>(undefined);
  const [testSent, setTestSent] = useState(false);
  const consentId = useId();

  // Browser-only checks after hydration.
  useEffect(() => {
    setSupport(pushSupport());
    const stored = loadStoredSub();
    setSub(stored);
    if (stored) {
      fetchSettings(stored)
        .then((s) => {
          if (s === 'gone') setSub(undefined);
          else setSettings(s);
        })
        .catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    onSubscriptionChange?.(sub);
  }, [sub, onSubscriptionChange]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof PushFlowError ? e.code : 'failed');
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () =>
    run(async () => {
      const stored = await subscribeDevice({
        lat: place.lat,
        lon: place.lon,
        timezone: place.timezone,
        placeName: place.name,
        notifyHour: hour,
        threshold: Number(threshold),
        lang,
      });
      setSub(stored);
      setSettings({
        lat: place.lat,
        lon: place.lon,
        timezone: place.timezone,
        notifyHour: hour,
        threshold: Number(threshold),
        lang,
      });
    });

  const testPush = () =>
    run(async () => {
      if (!sub) return;
      setTestSent(false);
      if (!(await sendTestPush(sub))) throw new PushFlowError('failed');
      setTestSent(true);
    });

  const turnOff = () =>
    run(async () => {
      if (sub) await unsubscribeDevice(sub);
      setSub(undefined);
      setSettings(undefined);
      setConsent(false);
    });

  const moveHere = () =>
    run(async () => {
      if (!sub) return;
      await updateSettings(sub, { lat: place.lat, lon: place.lon, timezone: place.timezone });
      const next = { ...sub, placeName: place.name };
      setSub(next);
      writeJson(SUB_KEY, next);
    });

  if (support === undefined) return null; // before hydration: render nothing rather than guess

  return (
    <section className="panel notify" aria-labelledby="notify-title">
      <h2 id="notify-title">🔔 {t.notifyTitle}</h2>

      {support === 'needs-install' && <p>{t.needsInstall}</p>}
      {support === 'unsupported' && <p>{t.unsupported}</p>}

      {support === 'supported' && !sub && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            trackSubscribeClick();
            void turnOn();
          }}
        >
          <p>{t.notifyIntro(place.name)}</p>
          <ul>
            {t.notifyHow.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className="notify-fields">
            <label>
              {t.notifyHourLabel}
              <select
                value={hour}
                onChange={(e) => {
                  setHour(Number(e.target.value));
                }}
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {pad(h)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t.notifyThresholdLabel}
              <select
                value={threshold}
                onChange={(e) => {
                  // Accept only known options instead of casting whatever the DOM gives us.
                  const v = THRESHOLDS.find((x) => x === e.target.value);
                  if (v) setThreshold(v);
                }}
              >
                {THRESHOLDS.map((v) => (
                  <option key={v} value={v}>
                    {t.thresholdOptions[v]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="consent">
            <input
              id={consentId}
              type="checkbox"
              checked={consent}
              onChange={(e) => {
                setConsent(e.target.checked);
              }}
            />
            <label htmlFor={consentId}>
              {t.consentText} <Link href="/privacy">{t.privacyLink}</Link>
            </label>
          </p>
          <button type="submit" className="ghost primary" disabled={!consent || busy}>
            {busy ? t.notifyWorking : t.notifyButton}
          </button>
        </form>
      )}

      {sub && (
        <div className="notify-on">
          <p>
            ✅{' '}
            {t.notifyOn(sub.placeName, pad(settings?.notifyHour ?? 12), settings?.threshold ?? 60)}
          </p>
          <p>
            <a className="ghost" href={webcalUrl(sub.icsUrl)}>
              📅 {t.addToCalendar}
            </a>
            <br />
            <small>{t.calendarHint}</small>
          </p>
          <div className="notify-actions">
            <button
              type="button"
              className="ghost"
              onClick={() => {
                void testPush();
              }}
              disabled={busy}
            >
              🔔 {t.testPushButton}
            </button>
            {settings &&
              (settings.lat !== Math.round(place.lat * 10) / 10 ||
                settings.lon !== Math.round(place.lon * 10) / 10) && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => void moveHere()}
                  disabled={busy}
                >
                  📍 {t.moveHere(place.name)}
                </button>
              )}
            <button type="button" className="ghost" onClick={() => void turnOff()} disabled={busy}>
              {t.turnOff}
            </button>
          </div>
        </div>
      )}

      {testSent && <p role="status">{t.testPushSent}</p>}
      {error && (
        <p className="status error" role="alert">
          {t.notifyErrors[error]}
        </p>
      )}
    </section>
  );
}
