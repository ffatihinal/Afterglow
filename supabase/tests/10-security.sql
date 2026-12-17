-- Security and integrity assertions for supabase/migrations/0001_init.sql.
-- Every check raises an exception on failure, so `psql -v ON_ERROR_STOP=1` exits non-zero.
-- Maps to docs/security/threat-model.md (T-numbers in comments).

create schema if not exists test;

-- Runs `stmt` as `role_name` and fails unless it raises insufficient_privilege (42501).
create or replace function test.assert_denied(role_name text, stmt text) returns void
language plpgsql as $$
begin
  execute format('set local role %I', role_name);
  begin
    execute stmt;
  exception when insufficient_privilege then
    reset role;
    return;
  end;
  reset role;
  raise exception 'SECURITY: % was ALLOWED to run: %', role_name, stmt;
end $$;

-- Fails unless `stmt` raises check_violation, not_null_violation or unique_violation.
create or replace function test.assert_rejected(stmt text) returns void
language plpgsql as $$
begin
  begin
    execute stmt;
  exception when check_violation or not_null_violation or unique_violation then
    return;
  end;
  raise exception 'INTEGRITY: statement was accepted: %', stmt;
end $$;

grant usage on schema test to anon, authenticated, service_role;
grant execute on all functions in schema test to anon, authenticated, service_role;

begin;

-- ---------------------------------------------------------------- T6: browser roles locked out
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    perform test.assert_denied(r, 'select * from public.subscriptions');
    perform test.assert_denied(r, 'select * from public.ratings');
    perform test.assert_denied(r, 'select * from public.rate_limits');
    perform test.assert_denied(r, $q$insert into public.ratings (local_date, rating, score, factors, lat, lon)
                                     values (current_date, 5, 50, '{}', 41.0, 29.0)$q$);
    perform test.assert_denied(r, 'delete from public.subscriptions');
    perform test.assert_denied(r, $q$select public.hit_rate_limit(sha256('x'), now())$q$);
  end loop;
end $$;

-- ------------------------------------- T6: each defence layer checked on its own (catalog)
-- Behavioural checks above can pass "for the wrong reason" (one layer hiding a missing one),
-- so every layer is also asserted directly.
do $$
declare t text; r text;
begin
  foreach t in array array['subscriptions', 'ratings', 'rate_limits'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
      raise exception 'SECURITY: RLS is not enabled on public.%', t;
    end if;
    if exists (select from pg_policies where schemaname = 'public' and tablename = t) then
      raise exception 'SECURITY: public.% has RLS policies; the design says none (ADR 0006)', t;
    end if;
    foreach r in array array['anon', 'authenticated'] loop
      if has_table_privilege(r, 'public.' || t, 'select,insert,update,delete,truncate,references,trigger') then
        raise exception 'SECURITY: % has a privilege on public.%', r, t;
      end if;
    end loop;
  end loop;
  foreach r in array array['anon', 'authenticated'] loop
    if has_function_privilege(r, 'public.hit_rate_limit(bytea, timestamptz)', 'execute') then
      raise exception 'SECURITY: % can execute public.hit_rate_limit', r;
    end if;
    if has_function_privilege(r, 'public.touch_updated_at()', 'execute') then
      raise exception 'SECURITY: % can execute public.touch_updated_at', r;
    end if;
    if has_sequence_privilege(r, 'public.ratings_id_seq', 'usage,select,update') then
      raise exception 'SECURITY: % has a privilege on public.ratings_id_seq', r;
    end if;
  end loop;
end $$;

-- ------------------------------------------- T6: a careless future policy must not open the door
create policy oops_open_to_everyone on public.subscriptions for all to anon using (true) with check (true);
select test.assert_denied('anon', 'select * from public.subscriptions');
drop policy oops_open_to_everyone on public.subscriptions;

-- ------------------------------------------------------------- service_role can do its job
set local role service_role;

insert into public.subscriptions
  (endpoint, p256dh, auth, manage_token_hash, ics_token_hash, lat, lon, timezone, notify_hour, threshold, lang)
values
  ('https://fcm.googleapis.com/fcm/send/abc123', repeat('p', 87), repeat('a', 22),
   sha256('manage-1'), sha256('ics-1'), 41.01, 28.98, 'Europe/Istanbul', 12, 60, 'tr');

-- Rate limiter counts atomically (T8).
do $$
declare n int;
begin
  perform public.hit_rate_limit(sha256('ip-1'), '2026-12-02 12:00+00');
  n := public.hit_rate_limit(sha256('ip-1'), '2026-12-02 12:00+00');
  if n <> 2 then raise exception 'INTEGRITY: rate limit counted % instead of 2', n; end if;
  n := public.hit_rate_limit(sha256('ip-1'), '2026-12-02 13:00+00');
  if n <> 1 then raise exception 'INTEGRITY: new window should restart at 1, got %', n; end if;
end $$;

-- Idempotent "claim" for notifications (T10): the second claim for the same day gets no row.
do $$
declare first_claim int; second_claim int;
begin
  with c as (
    update public.subscriptions set last_notified_on = date '2026-12-02'
    where manage_token_hash = sha256('manage-1') and (last_notified_on is null or last_notified_on < date '2026-12-02')
    returning 1)
  select count(*) into first_claim from c;
  with c as (
    update public.subscriptions set last_notified_on = date '2026-12-02'
    where manage_token_hash = sha256('manage-1') and (last_notified_on is null or last_notified_on < date '2026-12-02')
    returning 1)
  select count(*) into second_claim from c;
  if first_claim <> 1 or second_claim <> 0 then
    raise exception 'INTEGRITY: claim not idempotent: first=%, second=%', first_claim, second_claim;
  end if;
end $$;

-- One rating per subscription per day (T9).
insert into public.ratings (subscription_id, local_date, rating, score, factors, lat, lon)
select id, date '2026-12-02', 4, 70, '{"lightPath": 0.9}', 41.0, 29.0 from public.subscriptions;
select test.assert_rejected($q$insert into public.ratings (subscription_id, local_date, rating, score, factors, lat, lon)
  select id, date '2026-12-02', 5, 70, '{}', 41.0, 29.0 from public.subscriptions$q$);

-- ------------------------------------------------------------------ integrity constraints
select test.assert_rejected($q$insert into public.subscriptions
  (endpoint, p256dh, auth, manage_token_hash, ics_token_hash, lat, lon, timezone, notify_hour, threshold, lang)
  values ('http://evil.example/x', repeat('p', 87), repeat('a', 22), sha256('m2'), sha256('i2'), 41, 29, 'UTC', 12, 60, 'en')$q$);
select test.assert_rejected($q$insert into public.subscriptions
  (endpoint, p256dh, auth, manage_token_hash, ics_token_hash, lat, lon, timezone, notify_hour, threshold, lang)
  values ('https://fcm.googleapis.com/x2', repeat('p', 87), repeat('a', 22), '\x00'::bytea, sha256('i3'), 41, 29, 'UTC', 12, 60, 'en')$q$);
select test.assert_rejected($q$insert into public.subscriptions
  (endpoint, p256dh, auth, manage_token_hash, ics_token_hash, lat, lon, timezone, notify_hour, threshold, lang)
  values ('https://fcm.googleapis.com/x3', repeat('p', 87), repeat('a', 22), sha256('m4'), sha256('i4'), 91, 29, 'UTC', 12, 60, 'en')$q$);
select test.assert_rejected($q$insert into public.subscriptions
  (endpoint, p256dh, auth, manage_token_hash, ics_token_hash, lat, lon, timezone, notify_hour, threshold, lang)
  values ('https://fcm.googleapis.com/x4', repeat('p', 87), repeat('a', 22), sha256('m5'), sha256('i5'), 41, 29, 'UTC', 24, 60, 'en')$q$);
select test.assert_rejected($q$insert into public.subscriptions
  (endpoint, p256dh, auth, manage_token_hash, ics_token_hash, lat, lon, timezone, notify_hour, threshold, lang)
  values ('https://fcm.googleapis.com/x5', repeat('p', 87), repeat('a', 22), sha256('m6'), sha256('i6'), 41, 29, 'UTC', 12, 60, 'de')$q$);
select test.assert_rejected($q$insert into public.ratings (local_date, rating, score, factors, lat, lon)
  values (current_date, 6, 50, '{}', 41.0, 29.0)$q$);
select test.assert_rejected($q$insert into public.ratings (local_date, rating, score, factors, lat, lon)
  values (current_date, 3, 50, '[]', 41.0, 29.0)$q$);

-- Coordinates are stored at 1 decimal (~10 km), whatever the client sends (T4, migration 0002).
update public.subscriptions set lat = 41.016789 where manage_token_hash = sha256('manage-1');
do $$
begin
  if (select lat from public.subscriptions where manage_token_hash = sha256('manage-1')) <> 41.0 then
    raise exception 'INTEGRITY: latitude not rounded to 1 decimal (~10 km)';
  end if;
end $$;

-- Deleting a subscription keeps its ratings, detached (anonymous) for calibration.
delete from public.subscriptions where manage_token_hash = sha256('manage-1');
do $$
begin
  if (select count(*) from public.ratings where subscription_id is null) <> 1 then
    raise exception 'INTEGRITY: rating was not kept/detached on subscription delete';
  end if;
end $$;

reset role;

-- ------------------------------------------- analytics tables (migration 0003): locked and correct
do $$
declare t text; r text;
begin
  foreach t in array array['visits', 'place_counts', 'counters', 'job_runs'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
      raise exception 'SECURITY: RLS is not enabled on public.%', t;
    end if;
    foreach r in array array['anon', 'authenticated'] loop
      if has_table_privilege(r, 'public.' || t, 'select,insert,update,delete,truncate,references,trigger') then
        raise exception 'SECURITY: % has a privilege on public.%', r, t;
      end if;
    end loop;
  end loop;
  foreach r in array array['anon', 'authenticated'] loop
    perform test.assert_denied(r, 'select public.admin_stats(current_date)');
    perform test.assert_denied(r, $q$select public.bump_counter(current_date, 'x', 1)$q$);
    perform test.assert_denied(r, $q$select public.add_job_run('{}')$q$);
  end loop;
end $$;

set local role service_role;
do $$
declare s jsonb;
begin
  -- Day one: anonymous, then the same visitor agrees to a lasting id: counted once, query kept.
  perform public.track_event('2026-12-01', sha256('anon'), false, null, 'mobile', 'tr', 'Ankara', 39.9, 32.9);
  perform public.track_event('2026-12-01', sha256('me'), true, sha256('anon'), 'mobile', 'tr', null, null, null);
  -- Day two: the same id returns and queries again.
  perform public.track_event('2026-12-02', sha256('me'), true, null, 'mobile', 'tr', 'Ankara', 39.9, 32.9);
  perform public.bump_counter('2026-12-02', 'forecast', 100);
  perform public.bump_counter('2026-12-02', 'forecast', 300);
  perform public.add_job_run('{"notified": 1}');
  s := public.admin_stats('2026-12-02');
  if (s->'visitors'->>'total')::int <> 1 or (s->'visitors'->>'returning')::int <> 1
     or (s->'queries'->>'total')::int <> 2 or (s->'topVisitors'->0->>'queries')::int <> 2
     or (s->'counters'->0->>'totalMs')::int <> 400 then
    raise exception 'INTEGRITY: unexpected statistics: %', s;
  end if;
end $$;

reset role;
rollback;

select 'ALL SECURITY AND INTEGRITY CHECKS PASSED' as result;
