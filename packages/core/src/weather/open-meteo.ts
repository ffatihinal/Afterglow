import type { LatLon } from '../geo/geodesic.js';
import type { SamplePoint } from '../geo/sampling.js';
import { WeatherApiError } from './errors.js';
import { getJson, type HttpOptions } from './http.js';
import { apiErrorSchema, multiLocationResponseSchema, type LocationResponse } from './schema.js';
import { hourAccumulation, parseHourlyTime, valueAt } from './series.js';
import {
  WEATHER_MODELS,
  type AirQuality,
  type ModelSnapshot,
  type PointConditions,
  type WeatherModel,
} from './types.js';

export const OPEN_METEO_FORECAST = 'https://api.open-meteo.com/v1/forecast';
/** Archived past forecasts — used by the backtest so we score what was *predicted*. */
export const OPEN_METEO_HISTORICAL_FORECAST =
  'https://historical-forecast-api.open-meteo.com/v1/forecast';
export const OPEN_METEO_AIR_QUALITY = 'https://air-quality-api.open-meteo.com/v1/air-quality';

const HOURLY_VARS = [
  'cloud_cover_low',
  'cloud_cover_mid',
  'cloud_cover_high',
  'relative_humidity_2m',
  'visibility',
  'precipitation',
] as const;
const AIR_VARS = ['aerosol_optical_depth', 'dust', 'pm2_5'] as const;

/** Coordinates are rounded to ~1 km; more precision adds nothing at model resolution. */
const coord = (x: number) => x.toFixed(2);

function dateRange(sunset: Date): { start: string; end: string } {
  // 8 h of history before sunset covers the 6 h recent-rain window plus interpolation.
  const start = new Date(sunset.getTime() - 8 * 3600_000).toISOString().slice(0, 10);
  const end = new Date(sunset.getTime() + 2 * 3600_000).toISOString().slice(0, 10);
  return { start, end };
}

export function buildForecastUrl(
  points: readonly LatLon[],
  sunset: Date,
  models: readonly WeatherModel[] = WEATHER_MODELS,
  base: string = OPEN_METEO_FORECAST,
): string {
  const { start, end } = dateRange(sunset);
  const params = new URLSearchParams({
    latitude: points.map((p) => coord(p.lat)).join(','),
    longitude: points.map((p) => coord(p.lon)).join(','),
    hourly: HOURLY_VARS.join(','),
    models: models.join(','),
    timezone: 'GMT',
    start_date: start,
    end_date: end,
  });
  return `${base}?${params.toString()}`;
}

export function buildAirQualityUrl(
  point: LatLon,
  sunset: Date,
  base: string = OPEN_METEO_AIR_QUALITY,
): string {
  const { start, end } = dateRange(sunset);
  const params = new URLSearchParams({
    latitude: coord(point.lat),
    longitude: coord(point.lon),
    hourly: AIR_VARS.join(','),
    timezone: 'GMT',
    start_date: start,
    end_date: end,
  });
  return `${base}?${params.toString()}`;
}

/** Validate an unknown JSON body; throws WeatherApiError('api' | 'validation'). */
export function parseLocations(body: unknown): LocationResponse[] {
  const apiErr = apiErrorSchema.safeParse(body);
  if (apiErr.success) throw new WeatherApiError('api', apiErr.data.reason);
  const parsed = multiLocationResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new WeatherApiError(
      'validation',
      `unexpected response: ${parsed.error.message}`,
      undefined,
      {
        cause: parsed.error,
      },
    );
  }
  return parsed.data;
}

/** Turn validated responses (one per sample point) into per-model snapshots at the sunset instant. */
export function toSnapshots(
  locations: readonly LocationResponse[],
  samples: readonly SamplePoint[],
  sunset: Date,
  models: readonly WeatherModel[] = WEATHER_MODELS,
): ModelSnapshot[] {
  if (locations.length !== samples.length) {
    throw new WeatherApiError(
      'validation',
      `expected ${samples.length} locations, got ${locations.length}`,
    );
  }
  const at = sunset.getTime();
  return models.map((model) => ({
    model,
    points: locations.map((loc, i): PointConditions => {
      const times = loc.hourly.time.map(parseHourlyTime);
      // Multi-model responses suffix each variable with the model name.
      const series = (v: string) => loc.hourly[`${v}_${model}`] ?? loc.hourly[v] ?? [];
      const at_ = (v: string) => valueAt(times, series(v), at);
      const precip = series('precipitation');
      return {
        distanceKm: (samples[i] as SamplePoint).distanceKm,
        cloudLow: at_('cloud_cover_low'),
        cloudMid: at_('cloud_cover_mid'),
        cloudHigh: at_('cloud_cover_high'),
        humidity: at_('relative_humidity_2m'),
        visibilityM: at_('visibility'),
        precipMm: hourAccumulation(times, precip, at, 1),
        recentPrecipMm: hourAccumulation(times, precip, at, 6, 1),
      };
    }),
  }));
}

export function toAirQuality(location: LocationResponse, sunset: Date): AirQuality {
  const times = location.hourly.time.map(parseHourlyTime);
  const at = sunset.getTime();
  const v = (k: string) => valueAt(times, location.hourly[k] ?? [], at);
  return { aod: v('aerosol_optical_depth'), dust: v('dust'), pm25: v('pm2_5') };
}

export const NO_AIR_QUALITY: AirQuality = { aod: null, dust: null, pm25: null };

export interface FetchWeatherOptions extends HttpOptions {
  readonly forecastBase?: string;
  readonly airQualityBase?: string;
  readonly models?: readonly WeatherModel[];
}

export interface FetchedWeather {
  readonly snapshots: ModelSnapshot[];
  readonly air: AirQuality;
  /** Non-fatal problems, e.g. air-quality data unavailable. */
  readonly warnings: string[];
}

/**
 * Fetch cloud/humidity/precipitation for all sample points in ONE request, plus
 * air quality at the observer. Air quality is optional: if it fails we degrade to
 * "unknown aerosol" instead of failing the whole forecast.
 */
export async function fetchSunsetWeather(
  samples: readonly SamplePoint[],
  sunset: Date,
  opts: FetchWeatherOptions = {},
): Promise<FetchedWeather> {
  const models = opts.models ?? WEATHER_MODELS;
  const observer = samples[0];
  if (!observer) throw new RangeError('at least one sample point required');

  const [forecastBody, airResult] = await Promise.all([
    getJson(buildForecastUrl(samples, sunset, models, opts.forecastBase), opts),
    getJson(buildAirQualityUrl(observer, sunset, opts.airQualityBase), opts).then(
      (body) => ({ ok: true as const, body }),
      (error: unknown) => ({ ok: false as const, error }),
    ),
  ]);

  const snapshots = toSnapshots(parseLocations(forecastBody), samples, sunset, models);
  const warnings: string[] = [];
  let air = NO_AIR_QUALITY;
  try {
    if (!airResult.ok) throw airResult.error;
    const first = parseLocations(airResult.body)[0] as LocationResponse;
    air = toAirQuality(first, sunset);
  } catch (e) {
    warnings.push(`air quality unavailable: ${e instanceof Error ? e.message : String(e)}`);
  }
  return { snapshots, air, warnings };
}
