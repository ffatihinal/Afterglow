import SunCalc from 'suncalc';
import type { LatLon } from '../geo/geodesic.js';
import { toDeg } from '../util/math.js';

export interface CalendarDate {
  readonly year: number;
  /** 1–12 */
  readonly month: number;
  /** 1–31 */
  readonly day: number;
}

export interface SunsetInfo {
  /** Instant the sun's upper limb touches the horizon (sun altitude ≈ −0.833°). */
  readonly sunset: Date;
  /** Compass bearing of the sun at sunset, degrees clockwise from north (≈ 240–300 mid-latitudes). */
  readonly azimuthDeg: number;
  /** Start of the evening "golden hour" (sun altitude 6°). */
  readonly goldenHourStart: Date;
  /** End of civil twilight (sun −6°): the classic end of the "blue hour". */
  readonly civilDusk: Date;
  /** End of nautical twilight (sun −12°). */
  readonly nauticalDusk: Date;
}

/**
 * suncalc measures azimuth from SOUTH, positive towards WEST, in radians.
 * Convert to a compass bearing (from north, clockwise, degrees).
 */
export function suncalcAzimuthToBearing(azimuthRad: number): number {
  return (toDeg(azimuthRad) + 180 + 360) % 360;
}

/**
 * Sunset information for the LOCAL calendar date at the given location.
 *
 * We avoid needing a timezone database: suncalc returns the events of the solar day
 * containing the instant we pass, so we pass approximate *local solar noon*
 * (12:00 UTC shifted by longitude/15 hours). That is always inside the right local day
 * for civil timezones, which never differ from solar time by more than a few hours.
 *
 * Returns null for polar day/night when there is no sunset.
 */
export function getSunsetInfo(location: LatLon, date: CalendarDate): SunsetInfo | null {
  const noonUtcMs =
    Date.UTC(date.year, date.month - 1, date.day, 12) - (location.lon / 15) * 3600_000;
  const times = SunCalc.getTimes(new Date(noonUtcMs), location.lat, location.lon);
  const sunset = times.sunset;
  if (!isValidDate(sunset)) return null;

  const pos = SunCalc.getPosition(sunset, location.lat, location.lon);
  return {
    sunset,
    azimuthDeg: suncalcAzimuthToBearing(pos.azimuth),
    goldenHourStart: times.goldenHour,
    civilDusk: times.dusk,
    nauticalDusk: times.nauticalDusk,
  };
}

function isValidDate(d: Date | undefined): d is Date {
  return d instanceof Date && !Number.isNaN(d.getTime());
}
