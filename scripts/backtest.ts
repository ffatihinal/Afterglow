/**
 * Backtest: score past sunsets using the forecasts that were *issued at the time*
 * (Open-Meteo Historical Forecast API), so we can compare against what we actually saw.
 *
 *   pnpm backtest --lat 40.98 --lon 29.03 --days 60 [--to 2026-11-30]
 *
 * Writes a CSV to scripts/out/ for spreadsheet analysis. Add a column with your own
 * 1–5 rating of each evening and you have calibration data.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import {
  forecastSunset,
  OPEN_METEO_HISTORICAL_FORECAST,
  type SunsetForecast,
} from '../packages/core/src/index.js';

const { values } = parseArgs({
  options: {
    lat: { type: 'string', default: '40.98' },
    lon: { type: 'string', default: '29.03' },
    days: { type: 'string', default: '60' },
    to: { type: 'string' },
  },
});

const days = Number(values.days);
if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error('--days must be 1–365');
const end = values.to ? new Date(`${values.to}T00:00:00Z`) : new Date(Date.now() - 86_400_000);
if (Number.isNaN(end.getTime())) throw new Error('--to must be YYYY-MM-DD');

const rows: string[][] = [
  [
    'date',
    'sunset_utc',
    'azimuth',
    'score',
    'raw',
    'label',
    'confidence',
    'L',
    'C',
    'O',
    'A',
    'P',
    'reasons',
  ],
];
const fmt = (x: number) => x.toFixed(2);

for (let i = days - 1; i >= 0; i--) {
  const date = new Date(end.getTime() - i * 86_400_000).toISOString().slice(0, 10);
  let f: SunsetForecast;
  try {
    f = await forecastSunset(
      { lat: values.lat, lon: values.lon, date },
      { forecastBase: OPEN_METEO_HISTORICAL_FORECAST },
    );
  } catch (e) {
    console.warn(`${date}: ${e instanceof Error ? e.message : String(e)}`);
    continue;
  }
  const r = f.result;
  const k = r.factors;
  rows.push([
    date,
    f.sun.sunset.toISOString().slice(11, 16),
    f.sun.azimuthDeg.toFixed(0),
    String(r.score),
    String(r.rawScore),
    r.label,
    fmt(r.confidence),
    fmt(k.lightPath),
    fmt(k.canvas),
    fmt(k.overhead),
    fmt(k.clarity),
    fmt(k.precip),
    r.reasons.map((x) => x.code).join(' '),
  ]);
  const bar = '█'.repeat(Math.round(r.score / 5)).padEnd(20, '·');
  console.log(
    `${date}  ${bar} ${String(r.score).padStart(3)}  ${r.label.padEnd(11)} ${rows.at(-1)?.at(-1) ?? ''}`,
  );
  await new Promise((res) => setTimeout(res, 150)); // be polite to a free API
}

await mkdir(new URL('./out/', import.meta.url), { recursive: true });
const file = new URL(`./out/backtest-${values.lat}-${values.lon}.csv`, import.meta.url);
await writeFile(file, rows.map((r) => r.join(',')).join('\n') + '\n');
console.log(`\n${rows.length - 1} days → ${file.pathname}`);
