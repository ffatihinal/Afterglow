# 🌅 Afterglow

[![CI](https://github.com/ffatihinal/Afterglow/actions/workflows/ci.yml/badge.svg)](https://github.com/ffatihinal/Afterglow/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Will tonight's sunset be worth watching?** Afterglow scores the sunset potential of any location
from 0 to 100, explains _why_, and can notify you at a time of your choosing (Web Push or a
calendar feed) so you can plan your evening around it.

**Live:** [afterglow-ecru-seven.vercel.app](https://afterglow-ecru-seven.vercel.app)

A "sunny day" is not the same as a great sunset. The best skies need **a clear western horizon**,
so the sun's light can get through, **and partial mid/high cloud overhead**, so there is something
to catch that light. Afterglow checks both by sampling the weather along the exact direction of
the setting sun, up to 300 km away.

```
2026-11-21  ██████████··········  48  fair        light_path_clear canvas_ideal clean_air_after_rain afterglow_likely
2026-11-22  ██████████████······  70  good        light_path_clear canvas_ideal afterglow_likely
2026-11-28  █···················   3  dull        light_path_blocked canvas_heavy
```

<sub>Real output of `pnpm backtest` for Istanbul, using archived forecasts.</sub>

## How it works

1. **Sun geometry:** sunset time and azimuth for the local date (NOAA algorithm via `suncalc`).
2. **Light-path sampling:** six points on the great circle towards the sunset (0–300 km).
3. **Weather:** layered cloud cover, humidity, visibility and precipitation from **three models**
   (ECMWF, ICON, GFS) plus aerosol optical depth, all from [Open-Meteo](https://open-meteo.com).
4. **Scoring:** `100 · L · (1 − O) · (0.7·C + 0.2·A + 0.1·P)`, where the light path (L) and overhead
   low cloud (O) act as gates and canvas (C), clarity (A) and precipitation (P) blend.
5. **Ensemble:** one score per model, then mean, confidence and human-readable reasons.

📖 Full write-up with physics and references: **[docs/algorithm.md](docs/algorithm.md)**

## Engineering

| Concern     | How                                                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Correctness | Strict TypeScript (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`)                                                  |
| Validation  | Zod at every boundary: user input and every upstream API response                                                             |
| Testing     | 100+ tests: unit, physical scenarios, **property-based** (fast-check), recorded fixtures, snapshots; ≥ 90 % coverage enforced |
| Reliability | Timeouts, exponential backoff with jitter, retry only transient errors, graceful degradation                                  |
| Security    | [Threat model](docs/security/threat-model.md), server-only DB access, hashed capability tokens, least-privilege CI, CodeQL    |
| Privacy     | No accounts, no device geolocation, locations stored at ~10 km precision, explicit consent, one-click unsubscribe             |
| Decisions   | [Architecture Decision Records](docs/adr/)                                                                                    |

How the project was planned, delivered and what was learned along the way:
**[docs/project-history.md](docs/project-history.md)**.

## Repository layout

```
packages/core/   pure TypeScript engine: geo, sun, weather, scoring (no framework)
scripts/         backtest against archived forecasts
apps/web/        Next.js app: forecast API, score card, map, 7-day view, TR/EN, notifications
supabase/        database migrations and SQL security tests
docs/            algorithm, architecture, ADRs, threat model, deployment, project history
```

## Getting started

Requires Node 22+ and pnpm 10.

```bash
pnpm install
pnpm check                                   # format, lint, typecheck, tests
pnpm backtest --lat 40.98 --lon 29.03 --days 30
pnpm --filter @afterglow/web dev             # http://localhost:3000
pnpm e2e                                     # build + Playwright (desktop and mobile)
```

Production setup (Vercel, Supabase, GitHub Actions scheduler): [docs/deployment.md](docs/deployment.md).

## Roadmap

- [x] Scoring engine with tests and literature review
- [x] Backtest tool
- [x] Web app: score card, map with the sunset ray, 7-day outlook, TR/EN, a11y-tested
- [x] Notifications: Web Push (PWA) and calendar (ICS) feed, privacy page
- [x] Rating loop: "How was it? (1–5)" after sunset
- [ ] Weight calibration from collected ratings
- [ ] Viewpoint discovery: OSM viewpoints and DEM horizon profiles

## License

[MIT](LICENSE). Weather data by [Open-Meteo](https://open-meteo.com) (CC BY 4.0).
