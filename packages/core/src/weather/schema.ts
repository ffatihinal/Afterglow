import { z } from 'zod';

/**
 * Runtime validation of Open-Meteo responses.
 *
 * TypeScript types disappear at runtime, so a changed or broken upstream response
 * would otherwise flow silently into the score. Validating at the boundary turns
 * that into an explicit, typed error.
 */

const hourlySeries = z.array(z.number().finite().nullable());

const hourlyBlock = z
  .object({ time: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)) })
  .catchall(hourlySeries)
  .superRefine((h, ctx) => {
    for (const [key, series] of Object.entries(h)) {
      if (key !== 'time' && series.length !== h.time.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `hourly.${key} has ${series.length} values but time has ${h.time.length}`,
          path: [key],
        });
      }
    }
  });

export const locationResponseSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  utc_offset_seconds: z.literal(0),
  hourly: hourlyBlock,
});
export type LocationResponse = z.infer<typeof locationResponseSchema>;

/** Open-Meteo returns an object for one location and an array for several. */
export const multiLocationResponseSchema = z
  .union([z.array(locationResponseSchema).nonempty(), locationResponseSchema])
  .transform((r) => (Array.isArray(r) ? r : [r]));

export const apiErrorSchema = z.object({ error: z.literal(true), reason: z.string() });
