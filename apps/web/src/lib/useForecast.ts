'use client';

import { useEffect, useState } from 'react';
import type { ApiError, ForecastDto } from './api';

export type ForecastState =
  | { status: 'loading' }
  | { status: 'ready'; data: ForecastDto }
  | { status: 'error'; code: string };

/** Fetches /api/forecast; cancels in-flight requests when inputs change or the component unmounts. */
export function useForecast(lat: number, lon: number, date: string, reloadKey = 0): ForecastState {
  const [state, setState] = useState<ForecastState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    const url = `/api/forecast?lat=${lat}&lon=${lon}&date=${date}`;
    fetch(url, { signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json()) as ForecastDto | ApiError;
        if (!res.ok) {
          setState({ status: 'error', code: 'error' in body ? body.error : 'internal' });
        } else {
          setState({ status: 'ready', data: body as ForecastDto });
        }
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setState({ status: 'error', code: 'network' });
      });
    return () => {
      controller.abort();
    };
  }, [lat, lon, date, reloadKey]);

  return state;
}
