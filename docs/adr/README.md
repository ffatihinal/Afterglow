# Architecture Decision Records

Short documents that capture an important decision, its context and its consequences, so that
"why is it like this?" has an answer months later. Format: [Michael Nygard's ADR template](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions).

| #                                                             | Decision                                                       | Status   |
| ------------------------------------------------------------- | -------------------------------------------------------------- | -------- |
| [0001](0001-zero-cost-open-stack.md)                          | Zero-cost, open-source-only stack                              | Accepted |
| [0002](0002-open-meteo-as-weather-source.md)                  | Open-Meteo as the weather data source                          | Accepted |
| [0003](0003-pure-core-package.md)                             | Framework-agnostic `core` package in a monorepo                | Accepted |
| [0004](0004-scheduler-on-github-actions.md)                   | Hourly scheduler on GitHub Actions, not Vercel Cron            | Accepted |
| [0005](0005-csp-and-security-headers.md)                      | CSP and security headers                                       | Accepted |
| [0006](0006-server-only-data-access-and-capability-tokens.md) | Server-only data access, capability tokens instead of accounts | Accepted |
| [0007](0007-first-party-usage-statistics.md)                  | First-party usage statistics, opt-in visitor id                | Accepted |
