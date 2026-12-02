'use client';

import { useState } from 'react';
import type { Messages } from '@/lib/i18n';
import { rateSunset, type RateResult, type StoredSub } from '@/lib/push-client';

interface Props {
  t: Messages;
  sub: StoredSub;
  date: string;
  sunsetIso: string;
  now?: Date;
}

const HOUR = 3600_000;

/**
 * "Nasıldı?" — shown only to people with alerts on, from 1 h before sunset until 24 h after
 * (the same window the server enforces, threat model T9). Ratings feed Phase 4 calibration.
 */
export function RatingPrompt({ t, sub, date, sunsetIso, now = new Date() }: Props) {
  const [result, setResult] = useState<RateResult | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const sunset = Date.parse(sunsetIso);
  if (now.getTime() < sunset - HOUR || now.getTime() > sunset + 24 * HOUR) return null;

  const rate = async (n: number) => {
    setBusy(true);
    setResult(await rateSunset(sub, date, n).catch((): RateResult => 'failed'));
    setBusy(false);
  };

  if (result === 'ok') return <p className="rating done">🙏 {t.rateThanks}</p>;
  if (result === 'already') return <p className="rating done">{t.rateAlready}</p>;
  if (result === 'outside_window') return null; // the server's window closed meanwhile

  return (
    <fieldset className="rating" disabled={busy}>
      <legend>{t.rateQuestion}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className="ghost"
          aria-label={t.rateOption(n)}
          onClick={() => void rate(n)}
        >
          {'★'.repeat(n)}
        </button>
      ))}
      {result === 'failed' && (
        <p className="status error" role="alert">
          {t.notifyErrors.failed}
        </p>
      )}
    </fieldset>
  );
}
