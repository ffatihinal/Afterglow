# 0007 — First-party usage statistics with opt-in lasting visitor id

- Status: Accepted
- Date: 2026-12-18

## Context

The maintainer needs to know how many people use the site, whether they return, what they query
and how close the app is to its providers' free-plan limits. A hosted analytics product would add
a third party and, on free plans, would not report upstream API usage.

## Decision

- Count in our own database and show it on `/admin`, behind `ADMIN_TOKEN`; no public page links
  to it.
- Every visitor is counted with a digest of server secret, date, IP and user agent, valid for one
  day. Only if they accept a banner does the browser keep a random id, whose digest lets later
  visits be recognised. Withdrawing deletes the id from the browser.
- Queried places (~10 km) are counted in a table that has no visitor column.
- A query is a page load with a saved place, or choosing a place. The default city does not count.
- Visit rows are deleted after 13 months.

## Consequences

- Visitors who do not opt in count as new each day, so totals are overstated and return rates
  understated.
- `/api/track` is public, so counts can be inflated; a per-IP rate limit bounds this.
- Open-Meteo usage is an upper estimate (7 calls per forecast); CDN hits never reach the server.
