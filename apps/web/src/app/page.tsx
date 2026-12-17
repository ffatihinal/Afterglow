'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ConsentBanner } from '@/components/ConsentBanner';
import { LocationSearch } from '@/components/LocationSearch';
import { NotifyPanel } from '@/components/NotifyPanel';
import { RatingPrompt } from '@/components/RatingPrompt';
import { ScoreCard } from '@/components/ScoreCard';
import { WeekStrip } from '@/components/WeekStrip';
import type { StoredSub } from '@/lib/push-client';
import { readConsent, saveConsent, trackClientErrors, trackView } from '@/lib/analytics';
import { addDays, todayIn, weekFrom } from '@/lib/dates';
import { DEFAULT_PLACE, type Place } from '@/lib/geocode';
import { detectLang, LANGS, messages, type Lang } from '@/lib/i18n';
import { langSchema, placeSchema, readJson, writeJson } from '@/lib/storage';
import { useForecast } from '@/lib/useForecast';

// MapLibre needs the browser (WebGL), so it is loaded client-side only and in its own chunk.
const SunsetMap = dynamic(() => import('@/components/SunsetMap'), { ssr: false });

export default function Home() {
  const [lang, setLang] = useState<Lang>('en');
  const [place, setPlace] = useState<Place>(DEFAULT_PLACE);
  const [selected, setSelected] = useState<string | undefined>(undefined);
  const [reload, setReload] = useState(0);
  const [sub, setSub] = useState<StoredSub | undefined>(undefined);
  const [askConsent, setAskConsent] = useState(false);

  // Restore preferences after hydration (reading storage during render would mismatch SSR).
  useEffect(() => {
    const initialLang = readJson('afterglow.lang', langSchema) ?? detectLang(navigator.language);
    setLang(initialLang);
    const saved = readJson('afterglow.place', placeSchema);
    if (saved) setPlace(saved);
    setAskConsent(readConsent() === undefined);
    // The default city is not something the visitor asked for, so it is not counted as a query.
    trackView(initialLang, saved);
    return trackClientErrors();
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = messages[lang];
  const today = useMemo(() => todayIn(place.timezone), [place.timezone]);
  const days = useMemo(() => weekFrom(today), [today]);
  const date = selected && days.includes(selected) ? selected : today;
  const forecast = useForecast(place.lat, place.lon, date, reload);

  const dayLabel = date === today ? t.today : date === addDays(today, 1) ? t.tomorrow : date;

  const choosePlace = (p: Place) => {
    setPlace(p);
    setSelected(undefined);
    writeJson('afterglow.place', p);
    trackView(lang, p);
  };
  const chooseLang = (l: Lang) => {
    setLang(l);
    writeJson('afterglow.lang', l);
  };

  return (
    <main className="page">
      <header className="top">
        <div>
          <h1>🌅 {t.appName}</h1>
          <p className="tagline">{t.tagline}</p>
        </div>
        <div className="langs" role="group" aria-label={t.language}>
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              className="ghost"
              aria-pressed={l === lang}
              onClick={() => {
                chooseLang(l);
              }}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <LocationSearch t={t} lang={lang} onSelect={choosePlace} />

      <div aria-live="polite" className="result">
        {forecast.status === 'loading' && <p className="status">{t.loading}</p>}
        {forecast.status === 'error' && (
          <div className="status error" role="alert">
            <p>{t.errors[forecast.code] ?? t.errors.internal}</p>
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setReload((n) => n + 1);
              }}
            >
              {t.retry}
            </button>
          </div>
        )}
        {forecast.status === 'ready' && (
          <>
            <ScoreCard
              forecast={forecast.data}
              t={t}
              lang={lang}
              timezone={place.timezone}
              placeName={place.name}
              dayLabel={dayLabel}
            />
            {sub && (date === today || date === addDays(today, -1)) && (
              <RatingPrompt t={t} sub={sub} date={date} sunsetIso={forecast.data.sunsetIso} />
            )}
            <SunsetMap
              t={t}
              lat={place.lat}
              lon={place.lon}
              azimuthDeg={forecast.data.azimuthDeg}
              points={forecast.data.points}
            />
          </>
        )}
      </div>

      <WeekStrip
        t={t}
        lang={lang}
        lat={place.lat}
        lon={place.lon}
        days={days}
        selected={date}
        onSelect={setSelected}
      />

      <NotifyPanel t={t} lang={lang} place={place} onSubscriptionChange={setSub} />

      <footer className="foot">
        {t.footerData} · <Link href="/privacy">{t.privacyLink}</Link> ·{' '}
        <button
          type="button"
          className="link"
          onClick={() => {
            setAskConsent(true);
          }}
        >
          {t.countingSettings}
        </button>
      </footer>

      {askConsent && (
        <ConsentBanner
          t={t}
          onChoose={(choice) => {
            saveConsent(choice);
            setAskConsent(false);
            // Re-send so this visit moves to the lasting id; the query is not counted again.
            if (choice === 'yes') trackView(lang);
          }}
        />
      )}
    </main>
  );
}
