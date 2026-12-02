-- Afterglow — initial schema (Phase 3).
--
-- Security model (ADR 0006, docs/security/threat-model.md):
--   * The browser never talks to the database. Only our server does, with the secret key
--     (role `service_role`, which bypasses RLS).
--   * Every table has Row Level Security ENABLED and NO policies, so the `anon` and
--     `authenticated` roles (publishable key) can do nothing. On top of that we revoke their
--     table and function privileges explicitly: defence in depth.
--   * Tokens are stored only as SHA-256 hashes (32 bytes). Coordinates are rounded.
--
-- Run once in the Supabase SQL Editor. Safe to re-run: every statement is idempotent.

begin;

-- ---------------------------------------------------------------------------
-- Subscriptions: one row per device that asked for sunset alerts.
-- ---------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id                 uuid        primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  -- Web Push subscription (sent by the browser). The endpoint host is validated
  -- against an allowlist in the application before it ever reaches the database.
  endpoint           text        not null unique
                       check (char_length(endpoint) between 12 and 1024 and endpoint like 'https://%'),
  p256dh             text        not null check (char_length(p256dh) between 16 and 200),
  auth               text        not null check (char_length(auth) between 8 and 100),

  -- Capability tokens, stored only as SHA-256 digests.
  manage_token_hash  bytea       not null unique check (octet_length(manage_token_hash) = 32),
  ics_token_hash     bytea       not null unique check (octet_length(ics_token_hash) = 32),

  -- Where and when. Rounded to 2 decimals (~1 km) by the server; the type enforces it too.
  lat                numeric(5, 2) not null check (lat between -90 and 90),
  lon                numeric(5, 2) not null check (lon between -180 and 180),
  timezone           text        not null check (char_length(timezone) between 1 and 64),
  notify_hour        smallint    not null check (notify_hour between 0 and 23),
  threshold          smallint    not null check (threshold between 0 and 100),
  lang               text        not null check (lang in ('tr', 'en')),

  -- Idempotency: the local date we last sent an alert for (see threat model T10).
  last_notified_on   date,
  -- Consecutive push failures that were not 404/410; used to give up on broken endpoints.
  failure_count      smallint    not null default 0 check (failure_count >= 0)
);

-- ---------------------------------------------------------------------------
-- Ratings: "how was tonight's sunset?" — ground truth for Phase 4 calibration.
-- When a subscription is deleted, its ratings are kept but detached (anonymous).
-- ---------------------------------------------------------------------------
create table if not exists public.ratings (
  id               bigint      generated always as identity primary key,
  subscription_id  uuid        references public.subscriptions (id) on delete set null,
  local_date       date        not null,
  rating           smallint    not null check (rating between 1 and 5),
  -- What we predicted, so the fit can compare prediction and reality.
  score            smallint    not null check (score between 0 and 100),
  factors          jsonb       not null check (jsonb_typeof(factors) = 'object'),
  -- Coarser than the subscription (~10 km): enough for regional analysis, less identifying.
  lat              numeric(4, 1) not null check (lat between -90 and 90),
  lon              numeric(4, 1) not null check (lon between -180 and 180),
  created_at       timestamptz not null default now(),
  unique (subscription_id, local_date)
);

-- ---------------------------------------------------------------------------
-- Rate limiting (threat model T8). The key is sha256(daily salt || client IP), so raw IP
-- addresses are never stored. Rows older than a day are useless and can be purged.
-- ---------------------------------------------------------------------------
create table if not exists public.rate_limits (
  key           bytea       not null check (octet_length(key) = 32),
  window_start  timestamptz not null,
  hits          integer     not null default 0 check (hits >= 0),
  primary key (key, window_start)
);

-- Atomically count a hit and return the new total. PostgREST cannot express
-- "count = count + 1" in a single request, hence a function.
create or replace function public.hit_rate_limit(p_key bytea, p_window_start timestamptz)
returns integer
language sql
security invoker
set search_path = ''
as $$
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, p_window_start, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits;
$$;

-- Keep updated_at honest.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists subscriptions_touch on public.subscriptions;
create trigger subscriptions_touch
  before update on public.subscriptions
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Lock everything down.
-- ---------------------------------------------------------------------------
alter table public.subscriptions enable row level security;
alter table public.ratings       enable row level security;
alter table public.rate_limits   enable row level security;

-- Supabase grants broad default privileges to anon/authenticated on the public schema.
-- RLS without policies already denies row access, but we also remove the privileges, so a
-- future accidental policy cannot open the tables by itself.
revoke all on table public.subscriptions, public.ratings, public.rate_limits
  from public, anon, authenticated;
revoke all on sequence public.ratings_id_seq from public, anon, authenticated;

-- Functions in the public schema are callable through the API (/rest/v1/rpc/...) by
-- anyone who has EXECUTE. Postgres grants EXECUTE to PUBLIC by default, so revoke it.
revoke all on function public.hit_rate_limit(bytea, timestamptz) from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
grant execute on function public.hit_rate_limit(bytea, timestamptz) to service_role;

grant select, insert, update, delete on table public.subscriptions, public.ratings, public.rate_limits
  to service_role;
grant usage on sequence public.ratings_id_seq to service_role;

commit;
