-- The score moved to a percentile display scale (docs/algorithm.md §6). Stored alert thresholds
-- keep their meaning: each old choice becomes the option with the same intent.
--   40 (fair or better) → 48 · 60 (good or better) → 65 · 75 (only the best) → 93
-- The old value stays in threshold_v1 so the change can be undone:
--   update public.subscriptions set threshold = threshold_v1 where threshold_v1 is not null;
--
-- Run once, together with the deployment. Safe to re-run: it only acts when the column is new.

begin;

do $$
begin
  if not exists (
    select from information_schema.columns
    where table_schema = 'public' and table_name = 'subscriptions' and column_name = 'threshold_v1'
  ) then
    alter table public.subscriptions add column threshold_v1 smallint;
    update public.subscriptions set
      threshold_v1 = threshold,
      threshold = case threshold when 40 then 48 when 60 then 65 when 75 then 93 else threshold end;
  end if;
end $$;

commit;
