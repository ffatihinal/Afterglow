# 0003 — Framework-agnostic `core` package in a monorepo

- Status: Accepted
- Date: 2026-12-02

## Context

The same scoring logic will run in the web UI, in API routes, in the scheduled notifier and
possibly in a future mobile app.

## Decision

A pnpm workspace monorepo. All domain logic (geometry, weather access, scoring) lives in
`packages/core`: pure TypeScript with no framework imports and side effects injected
(`fetch`, `sleep`, `random`). Apps (`apps/web`, …) depend on it.

## Consequences

- The core is unit-testable in milliseconds with no network and no browser.
- A clean dependency direction: apps → core, never the other way around.
- Slight tooling overhead (workspaces, shared tsconfig), which is acceptable.
