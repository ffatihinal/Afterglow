# Afterglow — working notes for Claude

Portfolio project: sunset-quality forecaster. Zero-cost, open-source-only stack (ADR 0001).
Engineering bar is high on purpose: strict TS, Zod at every boundary, property-based tests,
coverage gate, CI must stay green. Run `pnpm check` before every commit.

## Conventions

- **Talking to Fatih:** end every step with three short lines in Turkish: _Neredeyiz / Ne yaptık /
  Senden ne lazım_ (at most one ask). Details go to the learning notes, not the chat.

- Conventional commits; one branch + PR per phase from Phase 2 on.
- Code and README in English; learning notes in `docs/learning/` in Turkish.
- Every phase ends with a learning note (concepts + exercises) and an ADR for any real decision.
- **Learning journal (Fatih wants to learn the process, not just get the code):** at the end of
  every work session, append a dated section to `docs/learning/03-gelistirme-gunlugu.md` (what was
  done, in what order and why), add every problem hit to `docs/learning/sorun-cozum.md` using its
  template (Belirti with the real error message / Kök neden / Çözüm / Ders / Kendin dene), and add
  new terms to `docs/learning/sozluk.md`. Never invent problems that did not happen.
- The original approved plan lives in `docs/proje-plani.md`; record deviations in its last table.
- Remote is `https://github.com/ffatihinal/Afterglow.git` (note the capital A).
- Node fetch needs `NODE_USE_ENV_PROXY=1` in the cloud sandbox.
- Supabase secret key is injected by the sandbox network proxy for `rxfmakkohefwwbtqkszr.supabase.co`
  (apikey header); code that needs a key variable gets the placeholder `proxy-injected`.
  Integration test: `DB_IT_URL=https://rxfmakkohefwwbtqkszr.supabase.co NODE_USE_ENV_PROXY=1 pnpm --filter @afterglow/web test:integration`.

## Lean mode (Fatih's instruction, after the 5-hour limit was nearly used up in one session)

- It is ONE website. No new features unless asked. Prefer the simplest working solution.
- Tests only for real logic changes; no mutation checks or extra verification rounds by default.
- Learning notes: at most a few lines per session; no catalog entry for minor hiccups.
- Few, batched tool calls; short answers. Suggest a fresh session when the context gets long.

## Model switch reminders (IMPORTANT)

The default working model is **Sonnet**. At the checkpoints below, STOP and tell Fatih
(in Turkish) to switch to **Opus** with `/model` BEFORE starting the work. Say why in one line.
When that work is done, tell Fatih he can switch back to Sonnet.

| Checkpoint                                                                                                             | Why Opus                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Phase 4: calibration (fitting weights from user ratings, ordinal logistic regression, validating against the backtest) | Statistical design; a subtle mistake silently degrades every score                                    |
| Before Phase 3 goes live: security review of push, ICS tokens, cron endpoint, Supabase RLS, rate limiting              | Security reasoning; mistakes are costly and invisible                                                 |
| Phase 5: DEM horizon profile / viewpoint discovery                                                                     | New, hard geometric problem                                                                           |
| Any bug that resists two serious attempts                                                                              | Deeper debugging                                                                                      |
| Any change to the scoring formula or weights in `packages/core/src/scoring/`                                           | The algorithm is the heart of the project; keep `docs/algorithm.md` and the property tests consistent |

Sonnet is fine for: UI, map, i18n, PWA plumbing, API routes, CI/workflow tweaks, docs, tests for
existing behaviour.

## Roadmap status

- [x] Phase 0 scaffold, Phase 1 core engine + backtest + docs
- [x] Phase 2 web MVP (Next.js): score card, map ray, 7-day view, TR/EN, a11y, E2E
- [ ] Rating UI ("how was it? 1–5") needs the Phase 3 database; it feeds Phase 4 calibration
- [ ] Phase 3 notifications (Web Push, ICS) on `feat/notifications`: threat model, ADR 0006, schema
      (migrations 0001–0002, applied to Supabase), API routes and data layer done and verified against
      the real project (`test:integration`). Next: cron + web push + ICS + subscribe/rating UI, privacy page.
      Later: CI job running the integration test against a PostgREST service container.
      **Status (3 Dec 2026):** all code merged to `main` (PR #8, #9), `pnpm build` and CI green. NOT yet
      deployed: Vercel import + 7 env vars + GitHub `CRON_SECRET`/`AFTERGLOW_URL` per `docs/yayina-alma.md`.
      Cloud sessions cannot do this (no Chrome, Actions secrets API blocked), so it runs in a LOCAL session
      with Claude in Chrome; regenerate the secrets there, never print them in chat. After deploy: verify
      the site, push notification on a phone, then the pending **Opus security review** (deferred by
      Fatih's decision, still required; see table above).
- [ ] Phase 4 calibration (Opus)
- [ ] Phase 5 viewpoints / horizon (Opus)

## Open questions for the calibration phase (Opus)

- In the 30-day Istanbul backtest (Nov 2026) the mean score was 26 and the maximum 70; no day
  reached `spectacular` (>= 75). Autumn Istanbul is cloudy, so this may be correct, but the label
  thresholds (25/50/75) might be too strict. Do NOT tune by hand: decide with real ratings.
- ~~CSP `'unsafe-inline'`~~: resolved in `docs/security/threat-model.md` §6 (kept; revisit if accounts are added).
