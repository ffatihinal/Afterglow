# Threat model — Phase 3 (notifications, calendar feed, ratings)

> Status: **implemented and deployed** (written before any Phase 3 code). Companion decision record:
> [ADR 0006](../adr/0006-server-only-data-access-and-capability-tokens.md).

Phase 3 is the first time Afterglow stores data about people, holds long-lived secrets and exposes
endpoints that **write**. This document lists what we protect, from whom, where the trust
boundaries are, and how each threat is mitigated and tested. It uses
[STRIDE](https://learn.microsoft.com/en-us/azure/security/develop/threat-modeling-tool-threats) as
a checklist.

## 1. What we are building

- **Subscribe:** the browser registers a Web Push subscription and sends it, together with a
  location, a threshold and a notification hour, to `POST /api/subscriptions`.
- **Notify:** a GitHub Actions schedule calls `POST /api/cron` hourly. For subscribers whose local
  hour has arrived, the server scores tonight's sunset and sends a push when it clears their
  threshold.
- **Calendar:** each subscription gets a private ICS feed URL, `GET /api/cal/<token>.ics`, listing
  upcoming good evenings.
- **Rate:** after sunset the user can rate what they saw (1–5). Ratings feed Phase 4 calibration.
- **Manage:** change settings or unsubscribe (`PATCH`/`DELETE /api/subscriptions`).

There are **no user accounts**, no e-mail addresses and no names.

## 2. Assets

| Asset                                                          | Why it matters                                                                       |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Push subscription (endpoint + `p256dh` + `auth`)               | Whoever holds it can send notifications to that device.                              |
| Approximate location, time zone, notify hour                   | Personal data: reveals roughly where someone lives or spends their evenings.         |
| `manage_token`, `ics_token`                                    | Capabilities: control a subscription / read its calendar.                            |
| Ratings                                                        | Ground truth for calibration. Poisoned data silently degrades every future score.    |
| Secrets: Supabase secret key, VAPID private key, `CRON_SECRET` | Full database access / ability to push as Afterglow / ability to trigger mass sends. |
| Free-tier quotas (Open-Meteo 10k req/day, Supabase, Vercel)    | Exhausting them is a denial of service for everyone.                                 |

## 3. Actors

- **Anonymous internet user.** Can call any public endpoint.
- **Abusive subscriber.** Scripts thousands of subscriptions or ratings.
- **Someone who sees an ICS link.** For example a shared calendar or a screenshot.
- **Compromised dependency.** Malicious code in an npm package.
- **Us.** Mistakes: a secret committed to git, a token printed in a log, a missing check.

## 4. Trust boundaries

```mermaid
flowchart LR
  B["Browser<br/>(untrusted)"] -- "HTTPS, Zod-validated" --> API["Next.js API routes<br/>(trusted, holds secrets)"]
  GHA["GitHub Actions<br/>schedule"] -- "Bearer CRON_SECRET" --> API
  CAL["Calendar apps"] -- "ics_token in URL" --> API
  API -- "secret key, server only" --> DB[("Supabase Postgres<br/>RLS on, no policies")]
  API -- "VAPID-signed" --> PUSH["Push services<br/>(FCM, Mozilla, Apple, Microsoft)"]
  API --> OM[("Open-Meteo")]
  B -. "never" .-> DB
```

The browser **never** talks to the database. Every read and write goes through API routes that
validate input with Zod. The secret key exists only in server environment variables.

## 5. Threats and mitigations

Each mitigation has a test. The **Test** column says how.

| #   | STRIDE                   | Threat                                                                                   | Mitigation                                                                                                                                                                                                                                  | Test                                                                                                                                                          |
| --- | ------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Spoofing                 | Anyone calls `/api/cron` and triggers mass sends.                                        | `Authorization: Bearer <CRON_SECRET>` (≥ 32 random bytes), compared with `crypto.timingSafeEqual` on equal-length digests. 401 otherwise. Only `POST`.                                                                                      | Unit: missing, wrong, wrong-length and correct secret.                                                                                                        |
| T2  | Tampering                | Someone edits or deletes another person's subscription.                                  | Every change requires the `manage_token`. Tokens are 32 bytes from a CSPRNG, base64url. The DB stores only `sha256(token)`, and lookup is by hash, so there is no string comparison to time.                                                | Unit: wrong token → 404 (not 403, to avoid revealing existence).                                                                                              |
| T3  | Info disclosure          | Database dump leaks tokens.                                                              | Only token **hashes** are stored. A leaked hash cannot be turned back into a working token.                                                                                                                                                 | Unit: the stored row never contains the raw token.                                                                                                            |
| T4  | Info disclosure          | Database dump or ICS link leaks where people are.                                        | Coordinates stored at 1 decimal (~10 km), enforced by the column type (migration 0002); weather models are 9–25 km anyway, so nothing is lost. No names or e-mails. ICS events carry no coordinates and no place name, only time and score. | SQL test: a stored latitude is rounded to 1 decimal. Snapshot of the ICS output.                                                                              |
| T5  | Info disclosure          | ICS URL is shared or leaked.                                                             | The feed exposes only "good sunset at 17:38, score 78". `ics_token` is separate from `manage_token`, so a leaked calendar link **cannot** modify or delete the subscription. The user can rotate the calendar token.                        | Unit: `ics_token` is rejected by manage endpoints.                                                                                                            |
| T6  | Elevation of privilege   | Publishable key or a misconfigured policy lets the browser read tables directly.         | RLS **enabled with no policies** on every table, so the `anon` and `authenticated` roles can do nothing. The publishable key is never shipped. The server uses the secret key from a module guarded by `import 'server-only'`.              | Integration: a request with the publishable key gets no rows. Build fails if imported client-side.                                                            |
| T7  | Spoofing / SSRF          | A crafted "push endpoint" makes our server send requests to internal or arbitrary hosts. | Endpoint must be `https:` and its host must match an allowlist: `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com`. No redirects followed.                                               | Property test: random URLs outside the allowlist are always rejected.                                                                                         |
| T8  | Denial of service        | Scripted mass subscriptions exhaust Open-Meteo or Supabase quotas.                       | Rate limit per client IP: a counter keyed by `sha256(ip + daily salt)`, so raw IPs are not stored. Global cap on active subscriptions (fail closed with 503). Body size limit. Subscriptions in the same ~10 km cell share one forecast.    | Unit: the N+1th request in a window → 429.                                                                                                                    |
| T9  | Tampering                | Fake ratings poison calibration data.                                                    | A rating needs a `manage_token`; one rating per subscription per local date; accepted only from sunset −1 h to +24 h; value 1–5. Phase 4 will also look for outliers and burst patterns before fitting.                                     | Unit: duplicate → 409, outside window → 422.                                                                                                                  |
| T10 | Repudiation / dup.       | Cron runs twice (GitHub retry or delay) and sends duplicate notifications.               | Atomic claim: `UPDATE … SET last_notified_on = $today WHERE id = $id AND last_notified_on IS DISTINCT FROM $today RETURNING id`. Only the run that gets the row sends.                                                                      | Integration: two concurrent claims → exactly one succeeds.                                                                                                    |
| T11 | Info disclosure          | Secrets leak through git, logs or the client bundle.                                     | Secrets only in environment variables, never `NEXT_PUBLIC_*`. `.env*` git-ignored. GitHub secret scanning with push protection (free on public repos). Logs never contain tokens, keys or push endpoints.                                   | CI: grep the built client bundle for secret variable names. Review of log calls.                                                                              |
| T12 | Tampering (XSS)          | Injected script steals the `manage_token` kept in `localStorage`.                        | React escapes output. Input is validated. CSP default-deny (ADR 0005). See §6 on `'unsafe-inline'`.                                                                                                                                         | Existing E2E header test. axe and CSP checks.                                                                                                                 |
| T13 | Denial of service        | Dead push subscriptions pile up and slow every cron run.                                 | Push service `404`/`410` → delete the subscription. Other errors → keep and retry next day.                                                                                                                                                 | Unit: 410 deletes, 500 keeps.                                                                                                                                 |
| T14 | Tampering (supply chain) | A malicious package version.                                                             | Already in place: lockfile with `--frozen-lockfile`, install scripts blocked except reviewed ones, Dependabot, CodeQL.                                                                                                                      | Existing CI.                                                                                                                                                  |
| T15 | Info disclosure          | Someone reads the usage statistics (`/admin`).                                           | `Authorization: Bearer <ADMIN_TOKEN>` (≥ 8 characters), constant-time comparison, 20 attempts per IP and hour (counted before the comparison); off when unset. The page holds no data by itself and is not linked or indexed.               | Unit: missing, wrong and `CRON_SECRET` tokens → 401; more than 20 attempts → 429 even with the right password; unset → 503. SQL: browser roles cannot run it. |
| T16 | Tampering                | Scripted requests inflate statistics or store junk place names.                          | Per-IP rate limit, strict schema, length limits, known bots ignored. Statistics drive no decisions in the product; React escapes names on display.                                                                                          | Unit: unknown fields → 400, bots not counted.                                                                                                                 |

## 6. Decision on CSP `'unsafe-inline'` (open question from ADR 0005)

With accounts and session cookies, an XSS bug would be critical, and nonces would be required.
Afterglow has no accounts. The worst an XSS could do is read the `manage_token` from
`localStorage` and then unsubscribe someone, change their threshold or add a rating. That is low
impact, and T9's limits bound the damage to calibration data. Nonces would force every page to
render dynamically, giving up static caching on a free tier.

**Decision:** keep `'unsafe-inline'` for now. This must be revisited if accounts, payments or any
personal data beyond an approximate location are ever added.

## 7. Accepted residual risks

- **A determined attacker with many IPs** can get past the per-IP rate limit. The global cap keeps
  the cost bounded (the service degrades, the bill does not grow). Acceptable for a free hobby
  service.
- **The push services themselves** (Google, Apple, Mozilla, Microsoft) see that a notification was
  sent, and when. This is inherent to Web Push. The payload itself is encrypted end-to-end, and we
  put no location in it.
- **Vercel and Supabase** are trusted third parties that operate our infrastructure.

## 8. Privacy (KVKK / GDPR)

An approximate location tied to a device's push endpoint is most likely **personal data**, even
without a name or e-mail. Whether the place was typed or came from GPS does not change that; what
matters is whether it can be linked to a person. This is an engineering assessment, not legal
advice. The measures below follow data minimisation and transparency:

| Data                         | Where / how long                                                                                                             | Measure                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Location of a subscription   | Supabase (Ireland, EU) until unsubscribe                                                                                     | ~10 km precision only. Explicit consent before subscribing. Deleted on unsubscribe.              |
| Device GPS                   | **Never used.** No "use my location" control; `Permissions-Policy: geolocation=()`                                           | A place is chosen only from geocoded search results.                                             |
| Location for a one-off score | Not stored; sent to Open-Meteo by our server, rounded                                                                        | The user's IP never reaches Open-Meteo for forecasts.                                            |
| Place-name search text       | Currently sent **from the browser** to Open-Meteo geocoding                                                                  | **Change:** proxy through `/api/geocode`, so the third party no longer sees the user's IP.       |
| Map tiles                    | Loaded from the browser by OpenFreeMap                                                                                       | Disclosed in the privacy notice; proxying tiles is out of scope for a free hobby service.        |
| IP addresses                 | Our rate limiter keeps only `sha256(daily salt ‖ IP)`; Vercel and Supabase keep short-lived infrastructure logs              | Disclosed in the privacy notice.                                                                 |
| Ratings                      | Kept after unsubscribe, detached from the subscription, ~10 km                                                               | Disclosed: they are anonymous calibration data.                                                  |
| Usage statistics             | Anonymous totals for everyone; lasting random id and its digest only after opt-in (asked again yearly); 13 months (ADR 0007) | Place counts are not linked to visitors. Disclosed in the privacy notice.                        |
| Browser storage              | `localStorage`: language, last place, manage token, counting preference and (opt-in) visitor id                              | Strictly necessary; no third-party or advertising trackers. The visitor id is opt-in (ADR 0007). |

Also required before go-live: a short **privacy notice** page in Turkish and English (what, why,
where, how long, how to delete, international transfer to the EU), linked from the consent step
and the footer.

## 9. Go-live checklist

- [x] Every row of §5 has its test, and the tests pass in CI. T11's bundle check runs in the CI e2e job
      (`check-client-bundle.mjs`); key security tests were mutation-checked (each fails when its protection is removed).
- [x] Secrets set in Vercel and GitHub. A scan of `git log -p` finds only test placeholders, no real keys.
- [x] Integration check: the publishable key cannot read any table (seen on the real project: `42501 permission denied`).
- [ ] Manual: subscribe on a real phone, receive a push, unsubscribe; the ICS feed opens in Google
      and Apple Calendar.
- [x] Privacy notice published (`/privacy`, TR+EN); consent step shown before subscribing; geocoding proxied (§8).
- [ ] Re-read this document and update it with anything that changed during implementation.
