-- Phase 1: themes, promotions, admin roles, the emailed-code gate and the audit log.
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

-- ---------------------------------------------------------------- fixtures
-- Owner and admin accounts, each with one verified and one unverified session.
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'pgtap-owner@takastudio.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'pgtap-admin@takastudio.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a3', 'pgtap-stranger@takastudio.test', 'authenticated', 'authenticated');
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000a3');
insert into public.admins (user_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner', 'Owner'),
  ('00000000-0000-0000-0000-0000000000a2', 'admin', 'Helper');
insert into private.verified_sessions (session_id, user_id) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2');

insert into public.themes (id, slug, set_no, title, available_from, available_to, is_disabled, deleted_at) values
  ('00000000-0000-0000-0000-00000000c001', 'open-set', 91, 'Open set', null, null, false, null),
  ('00000000-0000-0000-0000-00000000c002', 'limited-set', 92, 'Limited set', null, public.studio_today() + 10, false, null),
  ('00000000-0000-0000-0000-00000000c003', 'upcoming-set', 93, 'Upcoming set', public.studio_today() + 5, null, false, null),
  ('00000000-0000-0000-0000-00000000c004', 'ended-set', 94, 'Ended set', null, public.studio_today() - 1, false, null),
  ('00000000-0000-0000-0000-00000000c005', 'hidden-set', 95, 'Hidden set', null, null, true, null),
  ('00000000-0000-0000-0000-00000000c006', 'binned-set', 96, 'Binned set', null, null, false, now());
insert into public.promotions (title, is_enabled, show_from, show_until) values
  ('Running', true, null, null),
  ('Switched off', false, null, null),
  ('Finished', true, null, public.studio_today() - 1);

create function pg_temp.act_as(user_id uuid, session_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'session_id', session_id, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', user_id::text, true);
$$;

-- ---------------------------------------------------------------- lifecycle (computed status)
select is(
  (select array_agg(public.status(t) order by t.set_no) from public.themes t where t.set_no between 91 and 96),
  array['active', 'limited', 'upcoming', 'expired', 'disabled', 'deleted'],
  'status() follows the spec lifecycle'
);

-- ---------------------------------------------------------------- visitors
set local role anon;
select is(
  (select array_agg(slug order by set_no) from public.themes where set_no between 91 and 96),
  array['open-set', 'limited-set', 'upcoming-set', 'ended-set'],
  'visitors see active, limited, upcoming and ended themes, not disabled or binned ones'
);
select is((select count(*)::int from public.packages), 4, 'visitors see the four packages');
select is(
  (select array_agg(title order by title) from public.promotions where title in ('Running', 'Switched off', 'Finished')),
  array['Running'],
  'visitors see only switched-on promotions inside their dates'
);
select is_empty('select * from public.admins', 'visitors cannot list admins');
select is_empty('select * from public.audit_log', 'visitors cannot read the audit log');
select throws_ok(
  $$insert into public.themes (slug, set_no, title) values ('x', 90, 'X')$$,
  '42501', null, 'visitors cannot add themes'
);
select throws_ok('select * from private.login_codes', '42501', null, 'visitors cannot read login codes');
select throws_ok('select * from private.trusted_devices', '42501', null, 'visitors cannot read trusted devices');
select is(public.is_admin(), false, 'visitors are not admins');
reset role;

-- ---------------------------------------------------------------- admin before the emailed code
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b3');
select is(public.is_admin(), false, 'an admin is not verified before the emailed code');
select is(
  (select (public.my_admin_status() ->> 'is_admin_account')::boolean),
  true,
  'my_admin_status() still tells the app this is an admin account'
);
select throws_ok(
  $$insert into public.themes (slug, set_no, title) values ('x', 90, 'X')$$,
  '42501', null, 'an unverified admin cannot add themes'
);
select is_empty(
  $$select * from public.themes where slug = 'hidden-set'$$,
  'an unverified admin does not see disabled themes'
);

-- ---------------------------------------------------------------- verified admin
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2');
select is(public.is_admin(), true, 'a verified admin session is an admin');
select is(public.is_owner(), false, 'an admin is not the owner');
select lives_ok(
  $$insert into public.themes (slug, set_no, title) values ('new-set', 90, 'New set')$$,
  'a verified admin adds a theme'
);
select is(
  (select count(*)::int from public.themes where set_no between 91 and 96),
  6,
  'a verified admin sees disabled and binned themes too'
);
select lives_ok(
  $$update public.themes set is_disabled = true where slug = 'open-set'$$,
  'a verified admin disables a theme'
);
select throws_ok(
  $$select public.delete_theme('00000000-0000-0000-0000-00000000c004')$$,
  '42501', 'OWNER_ONLY', 'an admin gets OWNER_ONLY for a hard delete'
);
select is_empty('select * from public.audit_log', 'an admin cannot read the audit log');

-- ---------------------------------------------------------------- owner
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b1');
select is(public.is_owner(), true, 'the verified owner is the owner');
select lives_ok(
  $$select public.delete_theme('00000000-0000-0000-0000-00000000c004')$$,
  'the owner hard-deletes a theme'
);
select isnt_empty(
  $$select 1 from public.audit_log
    where table_name = 'themes' and action = 'update'
      and actor = '00000000-0000-0000-0000-0000000000a2'
      and before ->> 'is_disabled' = 'false' and after ->> 'is_disabled' = 'true'$$,
  'the audit log records who changed a theme, with before and after values'
);
reset role;

select * from finish();
rollback;
