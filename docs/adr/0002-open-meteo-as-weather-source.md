# 0002 — Open-Meteo as the weather data source

- Status: Accepted
- Date: 2026-12-02

## Context

The algorithm needs cloud cover **split by layer** (low / mid / high), at **several points**
along a line, from **more than one model** (to estimate uncertainty), plus aerosol data and
**archived past forecasts** for backtesting.

## Options considered

- **OpenWeatherMap**: total cloud cover only, and an API key is required.
- **Raw NOAA GFS / ECMWF open data (GRIB2)**: complete, but means downloading and decoding
  gigabytes of GRIB files. Overkill for an MVP.
- **Open-Meteo**: layered cloud cover, multiple models (ECMWF, ICON, GFS…), CAMS air quality,
  a historical-forecast archive, many coordinates in one request, no API key, open source.

## Decision

Open-Meteo, accessed only through `packages/core/src/weather/`, with every response validated
by Zod.

## Consequences

- One HTTP request fetches 6 points × 3 models.
- If Open-Meteo changes its format, validation fails loudly instead of corrupting scores. The
  recorded fixtures (`pnpm --filter @afterglow/core fixtures:record`) make updating easy.
- Swapping the provider only touches the `weather/` module, because scoring consumes the
  provider-neutral `ModelSnapshot` type.
