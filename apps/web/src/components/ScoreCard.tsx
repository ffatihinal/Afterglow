import type { FactorBreakdown } from '@afterglow/core';
import type { ForecastDto } from '@/lib/api';
import { formatTime } from '@/lib/dates';
import { confidenceBucket, type Lang, type Messages } from '@/lib/i18n';
import { skyGradient } from '@/lib/sky';

interface Props {
  forecast: ForecastDto;
  t: Messages;
  lang: Lang;
  timezone: string;
  placeName: string;
  dayLabel: string;
}

const FACTOR_KEYS = ['lightPath', 'canvas', 'clarity', 'precip'] as const;

function FactorBar({ label, hint, value }: { label: string; hint: string; value: number }) {
  const pct = Math.round(value * 100);
  return (
    <li className="factor" title={hint}>
      <span className="factor-label">{label}</span>
      <span
        className="factor-track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct}%`}
      >
        <span className="factor-fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="factor-value">{pct}</span>
    </li>
  );
}

export function ScoreCard({ forecast, t, lang, timezone, placeName, dayLabel }: Props) {
  const f: FactorBreakdown = forecast.factors;
  const conf = confidenceBucket(forecast.confidence);
  const time = (iso: string) => formatTime(iso, timezone, lang);

  return (
    <article className="card" style={{ background: skyGradient(forecast.score) }}>
      <header className="card-head">
        <p className="card-place">
          {placeName} · {dayLabel}
        </p>
        <p className="card-sun">{t.sunsetAt(time(forecast.sunsetIso))}</p>
      </header>

      <div
        className="card-score"
        aria-label={forecast.label === 'hidden' ? t.labels.hidden : t.scoreOutOf(forecast.score)}
      >
        {forecast.label !== 'hidden' && <span className="score-number">{forecast.score}</span>}
        <span className="score-label">{t.labels[forecast.label]}</span>
      </div>

      <p className="card-meta">
        {t.goldenHour} {time(forecast.goldenHourIso)} · {t.civilDusk} {time(forecast.civilDuskIso)}{' '}
        · {t.confidence}: {t.confidenceLevel[conf]}
      </p>

      <section className="panel">
        <h2>{t.whyTitle}</h2>
        <ul className="reasons">
          {forecast.reasons.map((r) => (
            <li key={r.code} className={`reason ${r.effect}`}>
              <span aria-hidden="true">
                {r.effect === 'positive' ? '✓' : r.effect === 'negative' ? '✗' : '•'}
              </span>{' '}
              {t.reasons[r.code]}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{t.factorsTitle}</h2>
        <ul className="factors">
          {FACTOR_KEYS.map((k) => (
            <FactorBar key={k} label={t.factors[k]} hint={t.factorHints[k]} value={f[k]} />
          ))}
          <FactorBar
            label={t.factors.overhead}
            hint={t.factorHints.overhead}
            value={1 - f.overhead}
          />
        </ul>
      </section>
    </article>
  );
}
