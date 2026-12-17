-- Usage statistics for the admin page (ADR 0007).
--
-- Same security model as 0001: server-only access, RLS on with no policies, no browser roles.
-- No IP address, name or account is stored; visitors are salted SHA-256 digests.
-- Place counts are deliberately kept apart from visitors: no row links a person to a place.
--
-- Safe to re-run.

begin;

create table if not exists public.visits (
  day         date     not null,
  visitor     bytea    not null check (octet_length(visitor) = 32),
  -- true: derived from a random id the visitor agreed to keep; false: valid for this day only.
  persistent  boolean  not null,
  queries     integer  not null default 0 check (queries >= 0),
  device      text     not null check (device in ('mobile', 'desktop')),
  lang        text     not null check (lang in ('tr', 'en')),
  primary key (day, visitor)
);
create index if not exists visits_visitor on public.visits (visitor);

create table if not exists public.place_counts (
  day   date          not null,
  name  text          not null check (char_length(name) between 1 and 80),
  lat   numeric(4, 1) not null check (lat between -90 and 90),
  lon   numeric(4, 1) not null check (lon between -180 and 180),
  hits  integer       not null default 0 check (hits >= 0),
  primary key (day, name, lat, lon)
);

create table if not exists public.counters (
  day       date    not null,
  metric    text    not null check (char_length(metric) between 1 and 40),
  hits      bigint  not null default 0,
  total_ms  bigint  not null default 0,
  primary key (day, metric)
);

create table if not exists public.job_runs (
  id       bigint      generated always as identity primary key,
  ran_at   timestamptz not null default now(),
  summary  jsonb       not null check (jsonb_typeof(summary) = 'object')
);

create or replace function public.bump_counter(p_day date, p_metric text, p_ms integer)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.counters as c (day, metric, hits, total_ms)
  values (p_day, p_metric, 1, p_ms)
  on conflict (day, metric) do update
    set hits = c.hits + 1, total_ms = c.total_ms + excluded.total_ms;
$$;

-- One page event. `p_replace` is the same visitor's day-only digest, removed when they have just
-- agreed to a lasting id, so they are not counted twice. `p_name` is null when nothing was queried.
create or replace function public.track_event(
  p_day date, p_visitor bytea, p_persistent boolean, p_replace bytea,
  p_device text, p_lang text,
  p_name text, p_lat numeric, p_lon numeric
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  carried integer := 0;
begin
  if p_replace is not null then
    delete from public.visits where day = p_day and visitor = p_replace and not persistent
      returning queries into carried;
  end if;

  insert into public.visits as v (day, visitor, persistent, queries, device, lang)
  values (p_day, p_visitor, p_persistent,
          coalesce(carried, 0) + (p_name is not null)::integer, p_device, p_lang)
  on conflict (day, visitor) do update set queries = v.queries + excluded.queries;

  if p_name is not null then
    insert into public.place_counts as p (day, name, lat, lon, hits)
    values (p_day, p_name, p_lat, p_lon, 1)
    on conflict (day, name, lat, lon) do update set hits = p.hits + 1;
  end if;
end;
$$;

-- Records a notification run and drops visit rows older than 13 months.
create or replace function public.add_job_run(p_summary jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.visits where day < current_date - 400;
  delete from public.job_runs where ran_at < now() - interval '90 days';
  insert into public.job_runs (summary) values (p_summary);
$$;

-- Everything the admin page shows, in one round trip.
create or replace function public.admin_stats(p_today date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with people as (
    select visitor, bool_or(persistent) as persistent, count(*) as days, sum(queries) as queries,
           min(day) as first_day, max(day) as last_day, min(device) as device
    from public.visits group by visitor
  ),
  series as (
    select d::date as day from generate_series(p_today - 29, p_today, interval '1 day') d
  )
  select jsonb_build_object(
    'visitors', (select jsonb_build_object(
        'total', count(*),
        'today', count(*) filter (where last_day = p_today),
        'week', count(*) filter (where last_day > p_today - 7),
        'month', count(*) filter (where last_day > p_today - 30),
        'returning', count(*) filter (where days > 1),
        'newToday', count(*) filter (where first_day = p_today),
        'returningToday', count(*) filter (where last_day = p_today and first_day < p_today),
        'identified', count(*) filter (where persistent)
      ) from people),
    'queries', (select jsonb_build_object(
        'total', coalesce(sum(hits), 0),
        'today', coalesce(sum(hits) filter (where day = p_today), 0)
      ) from public.place_counts),
    'daily', (select jsonb_agg(jsonb_build_object(
        'day', s.day,
        'visitors', (select count(*) from public.visits v where v.day = s.day),
        'queries', (select coalesce(sum(hits), 0) from public.place_counts p where p.day = s.day)
      ) order by s.day) from series s),
    'topVisitors', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (
        select days, queries, last_day as "lastDay", persistent, device
        from people order by queries desc, days desc, last_day desc limit 20) t),
    'places', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (
        select name, lat, lon, sum(hits) as hits from public.place_counts
        group by name, lat, lon order by hits desc, name limit 30) t),
    'devices', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (
        select device as key, count(distinct visitor) as n from public.visits
        group by device order by n desc) t),
    'langs', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (
        select lang as key, count(distinct visitor) as n from public.visits
        group by lang order by n desc) t),
    'counters', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (
        select metric,
               coalesce(sum(hits) filter (where day = p_today), 0) as today,
               coalesce(sum(hits) filter (where day >= date_trunc('month', p_today)), 0) as month,
               sum(hits) as total,
               sum(total_ms) as "totalMs"
        from public.counters group by metric order by metric) t),
    'jobs', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (
        select ran_at as "ranAt", summary from public.job_runs order by id desc limit 24) t),
    'ratings', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from (
        select rating, count(*) as n, round(avg(score)) as "avgScore"
        from public.ratings group by rating order by rating) t),
    'subscriptions', (select count(*) from public.subscriptions),
    'databaseBytes', pg_database_size(current_database())
  );
$$;

alter table public.visits       enable row level security;
alter table public.place_counts enable row level security;
alter table public.counters     enable row level security;
alter table public.job_runs     enable row level security;

revoke all on table public.visits, public.place_counts, public.counters, public.job_runs
  from public, anon, authenticated;
revoke all on sequence public.job_runs_id_seq from public, anon, authenticated;
revoke all on function
  public.bump_counter(date, text, integer),
  public.track_event(date, bytea, boolean, bytea, text, text, text, numeric, numeric),
  public.add_job_run(jsonb),
  public.admin_stats(date)
  from public, anon, authenticated;

grant select, insert, update, delete
  on table public.visits, public.place_counts, public.counters, public.job_runs to service_role;
grant usage on sequence public.job_runs_id_seq to service_role;
grant execute on function
  public.bump_counter(date, text, integer),
  public.track_event(date, bytea, boolean, bytea, text, text, text, numeric, numeric),
  public.add_job_run(jsonb),
  public.admin_stats(date)
  to service_role;

commit;
