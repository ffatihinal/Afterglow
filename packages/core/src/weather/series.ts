/**
 * Helpers for reading hourly time series at an arbitrary instant.
 * Open-Meteo hourly timestamps (timezone=GMT) look like "2026-12-02T15:00".
 */

const HOUR_MS = 3600_000;

export function parseHourlyTime(t: string): number {
  return Date.parse(`${t}:00Z`);
}

/**
 * Value at instant `atMs`, linearly interpolated between the surrounding hours.
 * If one neighbour is null the other is used; if both are null (or `atMs` is out
 * of range) the result is null. Interpolation suits slowly varying fields like
 * cloud cover; precipitation uses `hourAccumulation` instead.
 */
export function valueAt(
  times: readonly number[],
  values: readonly (number | null)[],
  atMs: number,
): number | null {
  const n = times.length;
  const first = times[0];
  const last = times[n - 1];
  if (first === undefined || last === undefined || atMs < first || atMs > last) return null;

  let i = 0;
  while (i < n - 1 && (times[i + 1] as number) <= atMs) i++;
  const t0 = times[i] as number;
  const v0 = values[i] ?? null;
  if (t0 === atMs || i === n - 1) return v0;

  const t1 = times[i + 1] as number;
  const v1 = values[i + 1] ?? null;
  if (v0 === null) return v1;
  if (v1 === null) return v0;
  return v0 + ((v1 - v0) * (atMs - t0)) / (t1 - t0);
}

/**
 * Open-Meteo precipitation is the sum over the PRECEDING hour, so the hour that
 * contains `atMs` is labelled with the next full hour. Sums `hours` such hourly
 * buckets ending with the one that contains `atMs`, skipping `skip` buckets first.
 * Returns null if any needed bucket is missing.
 */
export function hourAccumulation(
  times: readonly number[],
  values: readonly (number | null)[],
  atMs: number,
  hours: number,
  skip = 0,
): number | null {
  const endLabel = Math.ceil(atMs / HOUR_MS) * HOUR_MS - skip * HOUR_MS;
  let sum = 0;
  for (let k = 0; k < hours; k++) {
    const idx = times.indexOf(endLabel - k * HOUR_MS);
    const v = idx === -1 ? null : (values[idx] ?? null);
    if (v === null) return null;
    sum += v;
  }
  return sum;
}
