-- Baseline database guards. Run with: npm run db:test
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

-- Guard for every future migration: no table in the public schema may exist without row-level security.
select is(
  (select count(*)::int from pg_catalog.pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'every table in the public schema has row-level security enabled'
);

-- Views run with their owner's rights unless security_invoker is set, which would bypass RLS.
-- Materialized views cannot use RLS at all, so they belong in a private schema.
select is(
  (select count(*)::int
     from pg_catalog.pg_class c
     join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and (c.relkind = 'm'
           or (c.relkind = 'v'
               and not coalesce(c.reloptions && array['security_invoker=true', 'security_invoker=on'], false)))),
  0,
  'every view in the public schema uses security_invoker, and there are no public materialized views'
);

select is(public.health() ->> 'status', 'ok', 'health() reports ok');

set local role anon;
select lives_ok('select public.health()', 'anonymous visitors can call health()');
select is(
  (select array_agg(k order by k) from jsonb_object_keys(public.health()) as k),
  array['db_time', 'expiry_job_ran_at', 'status'],
  'health() exposes only status, db_time and when the expiry job last ran'
);
reset role;

select * from finish();
rollback;
