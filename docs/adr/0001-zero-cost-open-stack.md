# 0001 — Zero-cost, open-source-only stack

- Status: Accepted
- Date: 2026-12-02

## Context

Afterglow is a non-commercial portfolio project. It must be possible to run it indefinitely
with no budget, and anyone must be able to fork it and self-host it.

## Decision

Use only open-source libraries and the free tiers of hosted services. Every hosted dependency
must have an open-source or self-hostable fallback:

| Need      | Choice                    | Fallback if the free tier disappears |
| --------- | ------------------------- | ------------------------------------ |
| Weather   | Open-Meteo API            | Open-Meteo is AGPL, self-hostable    |
| Hosting   | Vercel Hobby              | Any Node host / Cloudflare Pages     |
| Database  | Supabase Free (Postgres)  | Any Postgres                         |
| Scheduler | GitHub Actions            | Any cron                             |
| Map tiles | OpenFreeMap + MapLibre GL | Self-hosted Protomaps file           |
| Push      | Web Push (VAPID) standard | n/a (open standard, no vendor)       |

## Consequences

- No paid API keys, so there is no secret-key leakage risk for data APIs.
- We must respect free-tier limits (e.g. Open-Meteo's 10k requests/day), which drives caching
  and grid-cell deduplication.
- Most free tiers are licensed for non-commercial use only, which matches the project's goals.
  Monetising would require revisiting this ADR.
