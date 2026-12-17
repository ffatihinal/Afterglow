# Deployment

Afterglow runs entirely on free tiers: **Vercel** (Hobby) hosts the Next.js app, **Supabase** (Free)
stores subscriptions and ratings, and **GitHub Actions** triggers the hourly notification job
([ADR 0004](adr/0004-scheduler-on-github-actions.md)).

```mermaid
flowchart LR
  gha["GitHub Actions<br/>hourly at :05"] -->|"POST /api/cron<br/>Bearer CRON_SECRET"| app["Vercel<br/>apps/web (dub1)"]
  app -->|"server-only secret key"| db[("Supabase<br/>Postgres (eu-west-1)")]
  app -->|"Web Push (VAPID)"| browser((Subscribers))
```

> **Secrets never go into the repository.** Generate them locally and enter them only in the
> Vercel and GitHub secret stores. `git log -p` must not contain any of the values.

## 1. Generate secrets

| Variable              | How to generate                                      | Notes                                  |
| --------------------- | ---------------------------------------------------- | -------------------------------------- |
| `RATE_LIMIT_SALT`     | `openssl rand -base64 48`                            | Salt for the IP-less rate-limit key    |
| `CRON_SECRET`         | `openssl rand -base64 48` (a separate value)         | Shared by Vercel and GitHub            |
| `VAPID_PUBLIC_KEY`    | P-256 key pair, see below                            | 87 characters, base64url, public       |
| `VAPID_PRIVATE_KEY`   | P-256 key pair, see below                            | 43 characters, base64url, secret       |
| `ADMIN_TOKEN`         | `openssl rand -hex 32`                               | Optional; opens `/admin` (≥ 32 chars)  |
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys → Secret keys | `sb_secret_…`, not the publishable key |

VAPID key pair with OpenSSL only (no extra tooling):

```bash
openssl ecparam -name prime256v1 -genkey -noout -out vapid.pem
# public key (uncompressed point, base64url)
openssl ec -in vapid.pem -pubout -outform DER 2>/dev/null | tail -c 65 | base64 | tr '/+' '_-' | tr -d '=\n'; echo
# private key (32-byte scalar, base64url)
openssl ec -in vapid.pem -outform DER 2>/dev/null | tail -c +8 | head -c 32 | base64 | tr '/+' '_-' | tr -d '=\n'; echo
rm vapid.pem
```

## 2. Vercel

1. Import the GitHub repository and set **Root Directory** to `apps/web`. The framework preset is
   detected as Next.js; no build settings need to change. Functions run in `dub1`
   ([`vercel.json`](../apps/web/vercel.json)), next to the database region.
2. Add the environment variables (Production and Preview). Vercel accepts a pasted `.env` block.

   | Name                  | Value                               |
   | --------------------- | ----------------------------------- |
   | `SUPABASE_URL`        | `https://<project-ref>.supabase.co` |
   | `SUPABASE_SECRET_KEY` | from step 1                         |
   | `RATE_LIMIT_SALT`     | from step 1                         |
   | `CRON_SECRET`         | from step 1                         |
   | `ADMIN_TOKEN`         | from step 1 (optional)              |
   | `VAPID_PUBLIC_KEY`    | from step 1                         |
   | `VAPID_PRIVATE_KEY`   | from step 1                         |
   | `VAPID_SUBJECT`       | a contact URL or `mailto:` address  |

3. Deploy. Changing a variable later requires a redeploy.

## 3. GitHub Actions scheduler

Repository → Settings → Secrets and variables → Actions:

- Secret `CRON_SECRET`: the same value as in Vercel.
- Variable `AFTERGLOW_URL`: the production URL, without a trailing slash.

The [`notify`](../.github/workflows/notify.yml) workflow stays inactive until `AFTERGLOW_URL` is
set. It can also be started manually (`workflow_dispatch`).

## 4. Database

Apply the migrations in [`supabase/migrations/`](../supabase/migrations/) in order. Row Level
Security is enabled with no policies, so only the server-side secret key can read or write
([ADR 0006](adr/0006-server-only-data-access-and-capability-tokens.md)). The SQL tests in
[`supabase/tests/`](../supabase/tests/) run against a real PostgreSQL in CI.

## 5. Verification

| Check                                           | Expected                                                     |
| ----------------------------------------------- | ------------------------------------------------------------ |
| `GET /`                                         | 200, today's score for the default location                  |
| `GET /api/push/public-key`                      | 200, the VAPID public key (push is configured)               |
| `POST /api/cron` without a token                | 401                                                          |
| `POST /api/cron` with `Authorization: Bearer …` | 200 and a JSON summary (`scanned`, `notified`, …)            |
| Manual `notify` workflow run                    | green                                                        |
| `GET /api/admin/stats` without a token          | 401 (503 if `ADMIN_TOKEN` is unset)                          |
| On a phone: subscribe, send a test notification | notification arrives; unsubscribing deletes the subscription |

On iOS, Web Push works only for sites added to the Home Screen.

## Troubleshooting

- **"Alerts are not enabled on this site yet":** one of the push variables is missing or
  malformed; fix it in Vercel and redeploy.
- **`notify` workflow fails:** `CRON_SECRET` differs between Vercel and GitHub, or `AFTERGLOW_URL`
  is wrong.
- **Build fails on Vercel but tests pass:** run `pnpm --filter @afterglow/web build` locally;
  Next.js enforces route-file export rules that unit tests do not.
