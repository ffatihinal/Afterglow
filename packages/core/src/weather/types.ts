/** Numerical weather prediction models we query on Open-Meteo. */
export const WEATHER_MODELS = ['ecmwf_ifs025', 'icon_seamless', 'gfs_seamless'] as const;
export type WeatherModel = (typeof WEATHER_MODELS)[number];

/** Weather at one sample point, interpolated to the sunset instant. Percentages are 0–100. */
export interface PointConditions {
  readonly distanceKm: number;
  readonly cloudLow: number | null;
  readonly cloudMid: number | null;
  readonly cloudHigh: number | null;
  readonly humidity: number | null;
  readonly visibilityM: number | null;
  /** Precipitation in the hour containing sunset, mm. */
  readonly precipMm: number | null;
  /** Precipitation in the 6 hours before that, mm. */
  readonly recentPrecipMm: number | null;
}

/** One model's view of the light path: points[0] is the observer. */
export interface ModelSnapshot {
  readonly model: WeatherModel;
  readonly points: readonly PointConditions[];
}

export interface AirQuality {
  /** Aerosol optical depth at 550 nm (dimensionless). */
  readonly aod: number | null;
  /** Dust concentration near surface, µg/m³. */
  readonly dust: number | null;
  readonly pm25: number | null;
}

export interface SunsetWeather {
  readonly snapshots: readonly ModelSnapshot[];
  readonly air: AirQuality;
}
