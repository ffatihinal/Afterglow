'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { searchPlaces, type Place } from '@/lib/geocode';
import type { Lang, Messages } from '@/lib/i18n';

interface Props {
  t: Messages;
  lang: Lang;
  onSelect: (place: Place) => void;
}

/** Accessible combobox (ARIA 1.2 pattern) with debounced search and cancellable requests. */
export function LocationSearch({ t, lang, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [empty, setEmpty] = useState(false);
  const [locating, setLocating] = useState(false);
  const listId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const controller = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    controller.current?.abort();
    if (query.trim().length < 2) {
      setResults([]);
      setEmpty(false);
      return;
    }
    timer.current = setTimeout(() => {
      const c = new AbortController();
      controller.current = c;
      searchPlaces(query, lang, c.signal)
        .then((r) => {
          setResults(r);
          setEmpty(r.length === 0);
          setActive(-1);
          setOpen(true);
        })
        .catch(() => {
          /* aborted or offline: keep the previous results */
        });
    }, 300);
    return () => {
      clearTimeout(timer.current);
      controller.current?.abort();
    };
  }, [query, lang]);

  const choose = (p: Place) => {
    setQuery('');
    setResults([]);
    setOpen(false);
    onSelect(p);
  };

  const locate = () => {
    if (!('geolocation' in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onSelect({
          name: '📍',
          detail: '',
          lat: Math.round(pos.coords.latitude * 100) / 100,
          lon: Math.round(pos.coords.longitude * 100) / 100,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
      },
      () => {
        setLocating(false);
      },
      { timeout: 10_000, maximumAge: 600_000 },
    );
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && active >= 0 && results[active]) {
      e.preventDefault();
      choose(results[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="search">
      <div className="search-row">
        <input
          type="search"
          role="combobox"
          aria-label={t.searchLabel}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          placeholder={t.searchPlaceholder}
          value={query}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => {
            if (results.length || empty) setOpen(true);
          }}
          onBlur={() => {
            setTimeout(() => {
              setOpen(false);
            }, 150);
          }}
        />
        <button type="button" className="ghost" onClick={locate} disabled={locating}>
          {locating ? t.locating : `📍 ${t.useMyLocation}`}
        </button>
      </div>
      {open && (
        <ul id={listId} role="listbox" className="suggestions">
          {results.map((p, i) => (
            <li
              key={`${p.lat},${p.lon}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'active' : ''}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
            >
              <strong>{p.name}</strong> <span>{p.detail}</span>
            </li>
          ))}
          {empty && <li className="none">{t.noResults}</li>}
        </ul>
      )}
    </div>
  );
}
