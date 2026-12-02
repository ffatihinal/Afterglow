import { toDeg, toRad } from '../util/math.js';

/** Mean Earth radius in km (IUGG). A sphere is accurate to ~0.5% — plenty for weather sampling. */
export const EARTH_RADIUS_KM = 6371.0088;

export interface LatLon {
  /** Latitude in degrees, -90..90 */
  readonly lat: number;
  /** Longitude in degrees, -180..180 */
  readonly lon: number;
}

/** Normalise any longitude into [-180, 180). */
export function normalizeLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * Destination point given a start, an initial bearing and a distance, on a sphere
 * (great-circle / "direct geodesic problem").
 *
 * Formula: φ2 = asin(sinφ1·cosδ + cosφ1·sinδ·cosθ)
 *          λ2 = λ1 + atan2(sinθ·sinδ·cosφ1, cosδ − sinφ1·sinφ2)
 * where δ = d/R is the angular distance and θ the bearing (clockwise from north).
 */
export function destination(start: LatLon, bearingDeg: number, distanceKm: number): LatLon {
  const φ1 = toRad(start.lat);
  const λ1 = toRad(start.lon);
  const θ = toRad(bearingDeg);
  const δ = distanceKm / EARTH_RADIUS_KM;

  const sinφ2 = Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ);
  const φ2 = Math.asin(sinφ2);
  const λ2 =
    λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * sinφ2);

  return { lat: toDeg(φ2), lon: normalizeLon(toDeg(λ2)) };
}

/** Great-circle distance (haversine), in km. */
export function haversineKm(a: LatLon, b: LatLon): number {
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const Δφ = φ2 - φ1;
  const Δλ = toRad(b.lon - a.lon);
  const h = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from a to b in degrees, 0..360 clockwise from north. */
export function initialBearing(a: LatLon, b: LatLon): number {
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const Δλ = toRad(b.lon - a.lon);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Distance to the point where a sun ray that is tangent to the Earth's surface
 * reaches altitude h. Equivalently: how far west of a cloud at height h the
 * light-blocking region lies when the sun is on the horizon. d ≈ √(2·R·h).
 */
export function tangentRayDistanceKm(altitudeKm: number): number {
  return Math.sqrt(2 * EARTH_RADIUS_KM * altitudeKm + altitudeKm ** 2);
}

/**
 * Sun depression angle (degrees below horizon) at which a cloud at height h stops
 * being lit, ignoring refraction: δ = acos(R / (R + h)).
 */
export function cloudIlluminationLimitDeg(altitudeKm: number): number {
  return toDeg(Math.acos(EARTH_RADIUS_KM / (EARTH_RADIUS_KM + altitudeKm)));
}
