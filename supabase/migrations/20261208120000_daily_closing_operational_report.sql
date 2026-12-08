alter table public.daily_closings
  add column if not exists operational_report jsonb;
