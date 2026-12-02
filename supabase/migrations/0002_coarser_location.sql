-- Store subscription locations at ~10 km (1 decimal) instead of ~1 km.
--
-- Why: weather models run on 9–25 km grids, so finer coordinates add nothing to the
-- forecast but make the data more identifying (data minimisation, KVKK/GDPR).
-- The column type enforces it: whatever the client sends is rounded on write.
--
-- Safe to re-run.

begin;

alter table public.subscriptions
  alter column lat type numeric(4, 1),
  alter column lon type numeric(4, 1);

comment on column public.subscriptions.lat is 'Latitude rounded to 0.1° (~11 km). See migration 0002.';
comment on column public.subscriptions.lon is 'Longitude rounded to 0.1° (~11 km or less). See migration 0002.';

commit;
