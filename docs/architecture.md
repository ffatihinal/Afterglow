# Architecture

```mermaid
flowchart LR
  subgraph core["packages/core (pure TypeScript)"]
    sun["sun/solar<br/>sunset time + azimuth"] --> geo["geo/sampling<br/>points along azimuth"]
    geo --> wx["weather/open-meteo<br/>fetch + Zod validation"]
    wx --> score["scoring<br/>factors → ensemble → reasons"]
  end
  user((User)) --> web["apps/web (Next.js)<br/>score card, map, 7-day view"]
  web -->|"/api/forecast"| core
  gha["GitHub Actions<br/>hourly cron"] --> cron["/api/cron"] --> core
  cron --> push["Web Push"] --> user
  user --> ics["/api/cal/&lt;token&gt;.ics<br/>calendar feed"]
  web -->|"subscriptions, ratings"| db[("Supabase Postgres<br/>server-only access")]
  cron --> db
  ics --> db
  wx <--> om[("Open-Meteo")]
```

Notifications, the calendar feed and ratings are covered by the
[threat model](security/threat-model.md) and
[ADR 0006](adr/0006-server-only-data-access-and-capability-tokens.md); production setup is in
[deployment.md](deployment.md).

## Request pipeline (`forecastSunset`)

1. **Validate input** (`forecastRequestSchema`): lat/lon ranges, ISO date. Untrusted input never
   reaches the maths unvalidated.
2. **Sun geometry**: sunset instant and azimuth for the _local_ date (no timezone database is
   needed; see `sun/solar.ts`).
3. **Sampling**: 6 points on the great circle towards the sunset.
4. **Fetch**: one forecast request (6 points × 3 models) plus one air-quality request, in
   parallel. Each attempt has a timeout and transient errors are retried with exponential backoff
   and jitter. Air-quality failure degrades to "unknown" with a warning.
5. **Validate output**: Zod schemas, including a series-length consistency check.
6. **Score**: per model → ensemble mean, confidence and explainable reasons.

## Error model

| Error                   | Meaning                                               | Retried?                        |
| ----------------------- | ----------------------------------------------------- | ------------------------------- |
| `ZodError`              | Bad user input                                        | No (400)                        |
| `WeatherApiError`       | `network` / `timeout` / `http` / `api` / `validation` | Only network, timeout, 429, 5xx |
| `NoSunsetError`         | Polar day/night                                       | No                              |
| `InsufficientDataError` | No model returned cloud data                          | No                              |
