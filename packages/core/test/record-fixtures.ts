/**
 * Records real Open-Meteo responses into test/fixtures so integration tests run
 * offline and deterministically. Re-run when the upstream format may have changed:
 *   pnpm --filter @afterglow/core fixtures:record
 */
import { writeFile } from 'node:fs/promises';
import {
  buildAirQualityUrl,
  buildForecastUrl,
  getSunsetInfo,
  OPEN_METEO_HISTORICAL_FORECAST,
  sampleAlongAzimuth,
} from '../src/index.js';

const location = { lat: 40.98, lon: 29.03 }; // Moda, Istanbul
const date = { year: 2026, month: 11, day: 20 };

const sun = getSunsetInfo(location, date);
if (!sun) throw new Error('no sunset');
const samples = sampleAlongAzimuth(location, sun.azimuthDeg);

const forecastUrl = buildForecastUrl(
  samples,
  sun.sunset,
  undefined,
  OPEN_METEO_HISTORICAL_FORECAST,
);
const airUrl = buildAirQualityUrl(location, sun.sunset);

for (const [name, url] of [
  ['istanbul-forecast.json', forecastUrl],
  ['istanbul-air.json', airUrl],
] as const) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  await writeFile(new URL(`./fixtures/${name}`, import.meta.url), await res.text());
  console.log(`recorded ${name}`);
}
await writeFile(
  new URL('./fixtures/istanbul-meta.json', import.meta.url),
  JSON.stringify(
    { location, date, sunset: sun.sunset.toISOString(), azimuthDeg: sun.azimuthDeg },
    null,
    2,
  ),
);
