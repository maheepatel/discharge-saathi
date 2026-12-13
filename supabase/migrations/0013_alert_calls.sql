-- 0013: emergency phone calls for red flags nobody acted on.
-- call_stage: 0 = none yet, 1 = on-call nurse rung, 2 = doctor rung.
-- acknowledged_at / acknowledged_via: someone pressed 1 on the call (stops more calls).
-- Safe to run more than once.

alter table public.flags
  add column if not exists call_stage smallint not null default 0 check (call_stage between 0 and 2),
  add column if not exists acknowledged_at timestamptz,
  add column if not exists acknowledged_via text check (acknowledged_via is null or length(acknowledged_via) <= 40);

create index if not exists flags_open_red_calls_idx
  on public.flags (created_at)
  where level = 'red' and called_at is null and acknowledged_at is null;
