# 0006 — Server-only data access and capability tokens instead of accounts

- Status: Accepted (implemented and deployed in Phase 3)
- Date: 2026-12-02

## Context

Phase 3 stores push subscriptions, approximate locations and ratings. Supabase offers two common
patterns: the browser talks to the database directly (publishable key + Row Level Security
policies, usually with user accounts), or the browser talks only to our server, which holds the
secret key. We also have to decide how a person proves that a subscription is theirs when there
are no accounts.

## Decision

1. **Server-only data access.** The browser never connects to Supabase. All reads and writes go
   through Next.js API routes that validate input with Zod. Every table has **RLS enabled with no
   policies**, which denies everything to the `anon` and `authenticated` roles. The publishable
   key is never shipped. The secret key lives only in server environment variables, imported
   through a `server-only` module.
2. **Capability tokens instead of accounts.** On subscribe, the server creates two independent
   32-byte random tokens:
   - `manage_token`: change settings, unsubscribe, rate. Kept by the browser.
   - `ics_token`: read the calendar feed. Goes into the calendar URL.

   Only their SHA-256 hashes are stored. Possession of a token is the authorisation.

3. **Location is stored at ~10 km precision** (1 decimal, enforced by the column type; migration
   0002), and no other personal data is collected. See threat model §8 for privacy measures.

The full threat analysis is in [docs/security/threat-model.md](../security/threat-model.md).

## Consequences

- **Smaller attack surface:** a single, validated API layer instead of hand-written RLS policies.
  A missing RLS policy, the most common Supabase mistake, cannot expose data, because there are no
  policies to get wrong.
- **No sign-up friction**, no passwords, no e-mail.
- **Losing the token loses control:** if browser storage is cleared, the user cannot manage the
  old subscription. The device simply subscribes again, and the old one is removed automatically
  once its push endpoint expires (410). Acceptable for a free notification service.
- **Separation of capabilities:** a leaked calendar link exposes only "good sunset at 17:38", never
  control of the subscription.
- **ADR 0005 follow-up:** with no accounts or sessions, CSP `'unsafe-inline'` stays, with the
  reasoning in threat model §6.
