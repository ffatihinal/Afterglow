# 0005 — Content-Security-Policy and security headers

- Status: Accepted
- Date: 2026-12-02

## Context

The site is public, takes user-typed text (place search) and renders data from third-party
APIs. A Content-Security-Policy (CSP) limits what an injected script could do even if an XSS bug
slipped through. The page needs a WebGL map (MapLibre), which uses blob workers and loads tiles
and fonts from OpenFreeMap, and the geocoding search calls Open-Meteo from the browser.

## Decision

Send, on every route (`apps/web/next.config.ts`):

| Header                                             | Value / purpose                                                                                                                                                                              |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Content-Security-Policy` (production only)        | default-deny; allow only `self`, OpenFreeMap (tiles, fonts, images), Open-Meteo geocoding (`connect-src`), `blob:` workers; `object-src 'none'`; `base-uri 'self'`; `frame-ancestors 'none'` |
| `X-Content-Type-Options: nosniff`                  | stop MIME sniffing                                                                                                                                                                           |
| `X-Frame-Options: DENY`                            | clickjacking (legacy twin of `frame-ancestors`)                                                                                                                                              |
| `Referrer-Policy: strict-origin-when-cross-origin` | no full URLs to third parties                                                                                                                                                                |
| `Permissions-Policy`                               | camera and microphone off, geolocation only for ourselves                                                                                                                                    |

The policy is verified by a browser test: the map renders and search works with **zero CSP
violations**, and an E2E test asserts the headers.

## Known limitation (accepted)

`script-src` contains `'unsafe-inline'` because Next.js injects small inline bootstrap scripts.
Removing it needs per-request **nonces**, which forces every page to render dynamically and
gives up static caching. For a read-only public site without accounts the trade-off is
acceptable for now, and `object-src`, `base-uri`, `frame-ancestors` and a tight `connect-src`
still block most exfiltration and framing attacks. Re-evaluated before notifications shipped: since
there are still no accounts or session cookies, the trade-off stands
([threat model](../security/threat-model.md) §6). Revisit if accounts are ever added.

The CSP is disabled in development because hot reload needs `'unsafe-eval'`.
