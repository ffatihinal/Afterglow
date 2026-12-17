'use client';

import { labelFor } from '@afterglow/core';
import { useEffect, useState } from 'react';
import type { ForecastDto } from '@/lib/api';
import { formatDay } from '@/lib/dates';
import type { Lang, Messages } from '@/lib/i18n';
import { skyColors } from '@/lib/sky';

interface Props {
  t: Messages;
  lang: Lang;
  lat: number;
  lon: number;
  days: readonly string[];
  selected: string;
  onSelect: (date: string) => void;
}

type Cell = { status: 'loading' } | { status: 'error' } | { status: 'ready'; score: number };

/** Limits parallel requests so one page view cannot burst the upstream free-tier rate limit. */
async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (x: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i] as T);
      }
    }),
  );
  return out;
}

export function WeekStrip({ t, lang, lat, lon, days, selected, onSelect }: Props) {
  const [cells, setCells] = useState<Record<string, Cell>>({});

  useEffect(() => {
    const controller = new AbortController();
    setCells(Object.fromEntries(days.map((d) => [d, { status: 'loading' }])));
    void mapLimit(days, 3, async (date) => {
      try {
        const res = await fetch(`/api/forecast?lat=${lat}&lon=${lon}&date=${date}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as ForecastDto;
        setCells((c) => ({ ...c, [date]: { status: 'ready', score: body.score } }));
      } catch {
        if (controller.signal.aborted) return;
        setCells((c) => ({ ...c, [date]: { status: 'error' } }));
      }
    });
    return () => {
      controller.abort();
    };
  }, [lat, lon, days]);

  return (
    <section aria-labelledby="week-title" className="week">
      <h2 id="week-title">{t.weekTitle}</h2>
      <ul>
        {days.map((d) => {
          const cell = cells[d] ?? { status: 'loading' };
          const colors = cell.status === 'ready' ? skyColors(cell.score) : undefined;
          return (
            <li key={d}>
              <button
                type="button"
                aria-pressed={d === selected}
                className={`day ${d === selected ? 'selected' : ''}`}
                onClick={() => {
                  onSelect(d);
                }}
                style={
                  colors ? { background: `linear-gradient(${colors[0]}, ${colors[2]})` } : undefined
                }
              >
                <span className="day-name">{formatDay(d, lang)}</span>
                <span className="day-score">
                  {cell.status === 'ready' ? (
                    labelFor(cell.score) === 'hidden' ? (
                      <span role="img" aria-label={t.labels.hidden} title={t.labels.hidden}>
                        ☁️
                      </span>
                    ) : (
                      cell.score
                    )
                  ) : cell.status === 'loading' ? (
                    '…'
                  ) : (
                    '–'
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
