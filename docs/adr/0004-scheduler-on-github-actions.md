# 0004 — Hourly scheduler on GitHub Actions, not Vercel Cron

- Status: Accepted
- Date: 2026-12-02

## Context

Users choose a notification time in their own timezone, so the notifier must run **hourly** and
handle the users whose local time has just reached their chosen hour. The Vercel Hobby plan
limits cron jobs to once a day.

## Decision

A scheduled GitHub Actions workflow (`cron: '5 * * * *'`) calls a protected `/api/cron`
endpoint. It authenticates with a shared secret, compared in constant time.

## Consequences

- Free: Actions minutes are free for public repositories.
- GitHub may delay scheduled runs by several minutes under load. That is acceptable for a
  midday "tonight looks good" alert.
- The endpoint must be **idempotent** (a per-subscription "notified on date X" record), because
  delayed or duplicate runs must never send a notification twice.
