# Afterglow — guidance for AI coding agents

This file is read by AI coding assistants (e.g. Claude Code) working in this repository. Human
contributors may find it a useful summary of the project's conventions as well.

## Project

Sunset-quality forecaster: a pure TypeScript scoring engine (`packages/core`) and a Next.js web
app (`apps/web`) with Web Push notifications, an ICS calendar feed and user ratings. Zero-cost,
open-source-only stack ([ADR 0001](docs/adr/0001-zero-cost-open-stack.md)).

## Quality bar

- Strict TypeScript, Zod at every boundary, property-based tests, enforced coverage gate.
- CI must stay green. Run `pnpm check` (format, lint, typecheck, tests) before every commit.
- Any real decision gets an ADR in `docs/adr/`.
- Security-relevant changes must keep [docs/security/threat-model.md](docs/security/threat-model.md)
  accurate; every mitigation listed there has a test.

## Conventions

- Conventional commits; one branch and one pull request per change.
- Code, comments and documentation in English. The UI is bilingual (Turkish and English).
- Prefer the simplest working solution; no new features without an issue or explicit request.
- Changes to the scoring formula or weights (`packages/core/src/scoring/`) must keep
  [docs/algorithm.md](docs/algorithm.md) and the property tests consistent, and must be justified
  by the backtest or by rating data, never tuned by hand.

## Environment notes

- Remote: `https://github.com/ffatihinal/Afterglow.git` (capital A).
- Behind an HTTP proxy, Node's `fetch` needs `NODE_USE_ENV_PROXY=1` (Node ≥ 22.21).
- Database integration test against a real Supabase project:
  `DB_IT_URL=<supabase-url> pnpm --filter @afterglow/web test:integration`. In sandboxed
  environments the API key may be injected by the network proxy; code that requires a key variable
  then receives the placeholder `proxy-injected`.
- Production deployment and required environment variables: [docs/deployment.md](docs/deployment.md).

## Status

- Phases 0–3 are complete and deployed (scoring engine, backtest, web app, notifications, ratings).
- Next: weight calibration from collected ratings (Phase 4), then viewpoint discovery with DEM
  horizon profiles (Phase 5). See the roadmap in [README.md](README.md).

## Open questions for calibration

- In a 30-day Istanbul backtest (November 2026) the mean score was 26 and the maximum 70; no day
  reached `spectacular` (≥ 75). Autumn in Istanbul is cloudy, so this may be correct, but the label
  thresholds (25/50/75) may be too strict. Decide with real ratings, not by hand.
