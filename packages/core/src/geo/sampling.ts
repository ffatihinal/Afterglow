import { destination, type LatLon } from './geodesic.js';

export interface SamplePoint extends LatLon {
  /** Distance from the observer along the sunset azimuth, km. 0 = the observer. */
  readonly distanceKm: number;
}

/**
 * Distances (km) sampled along the sunset azimuth. 0 is the observer.
 * The far points matter because a grazing sun ray that lights a cloud at
 * 3–10 km altitude passes ~200–360 km west of it (see tangentRayDistanceKm).
 */
export const DEFAULT_SAMPLE_DISTANCES_KM = [0, 25, 50, 100, 200, 300] as const;

/** Points along the great circle from the observer towards the setting sun. */
export function sampleAlongAzimuth(
  observer: LatLon,
  azimuthDeg: number,
  distancesKm: readonly number[] = DEFAULT_SAMPLE_DISTANCES_KM,
): SamplePoint[] {
  return distancesKm.map((d) => {
    if (!(d >= 0) || !Number.isFinite(d)) throw new RangeError(`invalid distance: ${d}`);
    const p = d === 0 ? observer : destination(observer, azimuthDeg, d);
    return { lat: p.lat, lon: p.lon, distanceKm: d };
  });
}
