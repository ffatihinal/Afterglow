# Project history

How Afterglow went from an idea to a deployed product: what was planned, what changed, which
problems came up and how they were handled. Technical details live in the linked documents; this
page is the narrative.

## 1. Problem

Simple weather reminders answer "will it be sunny?". That is the wrong question: a perfectly clear
sky usually produces a plain sunset. The most vivid sunsets need two conditions at once:

- a **clear western horizon**, so sunlight can travel the 100–300 km light path to the observer, and
- **partial mid/high cloud overhead**, so there is something for that light to illuminate.

Afterglow was designed around this one insight. Every part of the scoring model follows from it
([algorithm.md](algorithm.md)).

## 2. Goals and constraints

| Goal                                                   | Constraint                                       |
| ------------------------------------------------------ | ------------------------------------------------ |
| Public website (PWA), usable without an account        | Zero cost: free tiers and open-source tools only |
| Explainable 0–100 score per location and day           | No paid weather API, no API keys for core data   |
| Midday notification and a calendar feed for good days  | Collect as little personal data as possible      |
| Scoring that can be calibrated from real user feedback | Production-grade engineering, not a prototype    |

The zero-cost constraint shaped half of the architecture: Open-Meteo for weather, OpenFreeMap for
tiles, GitHub Actions as the scheduler, Supabase and Vercel free tiers
([ADR 0001](adr/0001-zero-cost-open-stack.md)).

## 3. Plan

The work was split into phases, each delivered as its own branch and pull request with CI green
before merge:

| Phase | Scope                                                                        | Status     |
| ----- | ---------------------------------------------------------------------------- | ---------- |
| 0     | Monorepo scaffold, strict TypeScript, lint/format/test, CI, first ADR        | Done       |
| 1     | Literature review, sun geometry, sampling, weather client, scoring, backtest | Done       |
| 2     | Web MVP: score card, map with sunset ray, 7-day view, TR/EN, a11y, E2E       | Done       |
| 3     | Notifications: threat model, database, Web Push, ICS feed, ratings, privacy  | Done, live |
| 4     | Calibrate weights from collected ratings                                     | Next       |
| 5     | Viewpoint discovery with OSM viewpoints and DEM horizon profiles             | Planned    |

## 4. Delivery

### Phase 0 — Quality gate before features

The first commit contained no product code: only the monorepo, strict TypeScript
(`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), ESLint, Prettier, Vitest and CI. A
quality gate added later meets hundreds of existing violations and tends to be postponed; added
first, every line has to pass it.

### Phase 1 — Core engine

- **Data before code.** Real Open-Meteo responses were inspected before the client was written.
  This revealed an undocumented detail: the ECMWF model returns `null` for visibility. The schema
  and scoring handle missing variables explicitly.
- **Layered build.** Math helpers → spherical geometry → sun position → weather client → scoring.
  Each layer was finished with its tests before the next began. Recorded API responses (fixtures)
  make the tests deterministic and offline.
- **Evidence over intuition.** The plan assumed that moderate aerosol intensifies red colours.
  The literature (Corfidi, NOAA SPC) shows the opposite for low-level haze. The model was changed,
  the reasoning documented, and a property test now guarantees that more aerosol never raises
  the score.
- **Backtest without look-ahead bias.** `pnpm backtest` scores past days using the forecasts that
  were available on those days, not later observations.

### Phase 2 — Web application

Built inside-out: API route first (tested with plain HTTP: 200, 400 for bad input, 422 for polar
night), then pure helpers, then components, and the map last because it is the most
browser-dependent part. The app was verified in a real browser on desktop and mobile viewports, a
Content-Security-Policy was added and checked for zero violations in the console
([ADR 0005](adr/0005-csp-and-security-headers.md)), and Playwright E2E tests including an
automated accessibility scan run in CI.

### Phase 3 — Notifications, ratings and privacy

This phase introduced personal data, long-lived secrets and public write endpoints, so it began
with a **threat model** rather than code ([threat-model.md](security/threat-model.md)): assets,
actors, trust boundaries and 14 STRIDE threats, each with a mitigation and the test that proves it.

Key decisions ([ADR 0006](adr/0006-server-only-data-access-and-capability-tokens.md)):

- **No accounts.** Each subscription gets random capability tokens; only their SHA-256 hashes are
  stored.
- **Server-only data access.** Row Level Security is enabled with no policies, so the browser can
  never reach the database directly, even if a permissive policy were added by mistake.
- **Data minimisation.** Locations are stored at roughly 10 km precision, which matches the
  resolution of the weather models and does not reduce forecast quality. Device geolocation is not
  used at all, and the browser is told so via `Permissions-Policy: geolocation=()`. Place search is
  proxied so users' IP addresses are not sent to a third party.
- **At-most-once delivery.** A notification is claimed in the database before it is sent; a
  failure can drop that day's notification but can never send it twice.
- **Consent and transparency.** Explicit consent before subscribing, a bilingual privacy page, and
  one-click unsubscribe.

Migrations were tested against a real PostgreSQL with Supabase's roles and default grants
reproduced, then verified against the live Supabase project with an integration test that cleans
up after itself.

### Deployment

The site was deployed to Vercel with functions in Dublin, next to the database in Ireland, and the
hourly GitHub Actions job was enabled. The production checks are listed in
[deployment.md](deployment.md): unauthenticated cron calls are rejected (401), authenticated calls
succeed and reach the database, and the push configuration is served correctly.

## 5. Plan versus outcome

| Planned                                    | Delivered                                              | Reason                                                                                                                                                 |
| ------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Moderate aerosol boosts the score          | Clean air scores best; aerosol never raises the score  | Literature review contradicted the initial assumption ([algorithm.md](algorithm.md) §4)                                                                |
| Sampling at 25, 50, 100, 150, 250 km       | 0, 25, 50, 100, 200, 300 km                            | Tangent-ray geometry: light that reaches cirrus at 10 km passes ~357 km west of the observer                                                           |
| Weights `w₁, w₂, w₃` to be chosen          | 0.7 / 0.2 / 0.1, defined in one place                  | Expert prior until calibration data exists                                                                                                             |
| Ratings in Phase 2                         | Ratings in Phase 3                                     | Ratings need the database introduced in Phase 3                                                                                                        |
| Strict CSP                                 | CSP with `script-src 'unsafe-inline'`                  | Next.js inline bootstrap scripts; nonces would disable static caching. Risk accepted without accounts ([threat-model.md](security/threat-model.md) §6) |
| "Use my location" (GPS)                    | Removed; locations are chosen from search results only | Privacy (device location never used) and no typo-driven wrong locations                                                                                |
| Database region Frankfurt                  | Ireland (eu-west-1), functions co-located in Dublin    | Region assigned by the provider; latency within Europe is negligible                                                                                   |
| Map click to pick a location, saved places | Not yet implemented                                    | Scope reduced to ship the core experience first                                                                                                        |

## 6. Notable challenges

Every non-trivial problem was recorded with its symptom, root cause, fix and lesson. A selection:

| Challenge                                                                            | Root cause                                                                                           | Resolution                                                                                                             |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Computed sunset time (17:43) looked wrong                                            | Outdated assumption about the time zone (Türkiye has used UTC+3 year-round since 2016)               | Verified independently (solar noon and day length) before changing anything; the code was correct                      |
| Six consecutive near-zero scores                                                     | Cloudy autumn weather, possibly strict label thresholds                                              | Analysed with a 30-day backtest; deliberately **not** tuned by hand, deferred to calibration                           |
| A database security test passed, but could not tell which defence stopped the attack | A different layer (table grants) blocked the call, masking a missing revoke                          | Added catalogue tests that check each layer separately (RLS, policies, privileges); 8 deliberate mutations, all caught |
| Property test found a notification could be re-sent for a past day                   | The claim checked "date differs" instead of "date is later"; a delayed run could re-claim an old day | Made the claim monotonic and enforced it in the query, the SQL tests and the live integration test                     |
| Code and its test shared the same ICS escaping bug                                   | Both were written through the same lossy path, so they agreed with each other, not with the spec     | Test now checks character codes and round-trips through an independent decoder; the old bug fails 2 tests              |
| Unit tests green, production build failed                                            | A Next.js route file exported a non-route constant                                                   | Caught by running `next build` before release; the export was removed                                                  |
| Map did not render in a local browser check                                          | A stale server process kept the port and served HTML instead of the new JS bundle                    | Ruled out WebGL, read the MIME-type error, found and stopped the stale process                                         |
| Integration test rejected by the database                                            | The publishable key was used where the secret key was required                                       | Confirmed the publishable key cannot read any table (`42501`), which validates the RLS design                          |
| CI did not run on a feature branch                                                   | Workflow triggers cover only `main` and pull requests, by design                                     | Kept the design; every change goes through a pull request, which runs the full CI                                      |

Two working rules came out of these:

1. **Prove that a check can fail.** Security and accessibility checks were validated by
   deliberately breaking the code they protect and confirming that the check turns red.
2. **Distrust a result that merely looks right.** Plausible numbers (a sunset time, a streak of
   low scores, a passing test) were verified before being accepted.

## 7. Engineering practices

- **Decision records** for every significant choice ([docs/adr](adr/)).
- **Threat model first** for any feature that handles personal data or secrets.
- **Testing pyramid:** unit, property-based (fast-check), recorded fixtures, SQL security tests
  against a real PostgreSQL, integration tests against the real database, and Playwright E2E on
  desktop and mobile.
- **Supply chain:** least-privilege CI tokens, CodeQL, Dependabot (dependency updates batched
  into a single reviewed pull request after reading the release notes), blocked install scripts,
  and a CI step that scans the client bundle for server-only code or secret names.
- **No secrets in the repository:** test keys are generated at runtime, and the history was
  scanned to confirm no real credentials were ever committed.

## 8. Next steps

- **Calibration (Phase 4):** once enough ratings are collected, fit the weights with ordinal
  logistic regression and validate against the backtest.
- **Viewpoints (Phase 5):** suggest nearby viewpoints and account for terrain blocking the horizon
  using a DEM horizon profile.
- **CI:** run the database integration test against a PostgREST service container.
