-- Health check used by the /health page and the daily keep-alive job.
-- Returns only a status and the database time; it reads no tables.
create or replace function public.health()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('status', 'ok', 'db_time', now());
$$;

revoke all on function public.health() from public;
grant execute on function public.health() to anon, authenticated;
