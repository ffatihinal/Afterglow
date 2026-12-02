import { z } from 'zod';
import { sampleAlongAzimuth, type SamplePoint } from './geo/sampling.js';
import { scoreEnsemble } from './scoring/score.js';
import type { SunsetScore } from './scoring/types.js';
import { DEFAULT_WEIGHTS, type ScoringWeights } from './scoring/weights.js';
import { getSunsetInfo, type SunsetInfo } from './sun/solar.js';
import { fetchSunsetWeather, type FetchWeatherOptions } from './weather/open-meteo.js';
import type { AirQuality, ModelSnapshot } from './weather/types.js';

/** Validates untrusted input (query strings, form posts) before it reaches any maths. */
export const forecastRequestSchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lon: z.coerce.number().finite().min(-180).max(180),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD')
    .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'invalid date'),
});
export type ForecastRequest = z.infer<typeof forecastRequestSchema>;

export interface SunsetForecast {
  readonly request: ForecastRequest;
  readonly sun: SunsetInfo;
  readonly samples: readonly SamplePoint[];
  readonly air: AirQuality;
  /** Raw per-model weather at each sample point (for maps and diagnostics). */
  readonly snapshots: readonly ModelSnapshot[];
  readonly result: SunsetScore;
  readonly warnings: readonly string[];
}

export class NoSunsetError extends Error {
  override readonly name = 'NoSunsetError';
}

export interface ForecastOptions extends FetchWeatherOptions {
  readonly weights?: ScoringWeights;
}

/** End-to-end: validate → sun geometry → sample light path → fetch weather → score. */
export async function forecastSunset(
  input: unknown,
  opts: ForecastOptions = {},
): Promise<SunsetForecast> {
  const request = forecastRequestSchema.parse(input);
  const [year, month, day] = request.date.split('-').map(Number) as [number, number, number];
  const location = { lat: request.lat, lon: request.lon };

  const sun = getSunsetInfo(location, { year, month, day });
  if (!sun) throw new NoSunsetError('the sun does not set at this location on this date');

  const samples = sampleAlongAzimuth(location, sun.azimuthDeg);
  const weather = await fetchSunsetWeather(samples, sun.sunset, opts);
  const result = scoreEnsemble(weather.snapshots, weather.air, opts.weights ?? DEFAULT_WEIGHTS);
  return {
    request,
    sun,
    samples,
    air: weather.air,
    snapshots: weather.snapshots,
    result,
    warnings: weather.warnings,
  };
}
