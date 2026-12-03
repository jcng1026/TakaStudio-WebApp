-- Phase 1 rules worked out in the database: prices, run length, running promotions, link safety,
-- and the write paths visitors and unverified admins must not reach.
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000e1', 'rules-admin@takastudio.test', 'authenticated', 'authenticated');
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1');
insert into public.admins (user_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000000e1', 'admin', 'Rules admin');

insert into public.themes (id, slug, set_no, title, available_from, available_to) values
  ('00000000-0000-0000-0000-0000000d0001', 'priced-set', 81, 'Priced set', public.studio_today() - 9, public.studio_today() + 20),
  ('00000000-0000-0000-0000-0000000d0002', 'plain-set', 82, 'Plain set', null, null);
insert into public.theme_price_overrides (theme_id, package_id, adult_price, student_price, adult_extra_hour, student_extra_hour)
values ('00000000-0000-0000-0000-0000000d0001', 'basic', 190, 135, 130, null);

-- ---------------------------------------------------------------- prices (spec 1.5.3)
select is(
  (select public.prices(t) -> 0 from public.themes t where slug = 'plain-set'),
  jsonb_build_object('package_id', 'basic', 'name', 'Basic', 'included_people', 4, 'theme_count', 1,
    'duration_hours', null, 'adult', 170, 'student', 120, 'adult_extra_hour', 120, 'student_extra_hour', 70,
    'extra_person_price', 50, 'is_override', false),
  'a theme without overrides gets the package prices'
);
select is(
  (select public.prices(t) -> 0 from public.themes t where slug = 'priced-set')
    - array['name', 'included_people', 'theme_count', 'duration_hours', 'extra_person_price'],
  jsonb_build_object('package_id', 'basic', 'adult', 190, 'student', 135, 'adult_extra_hour', 130,
    'student_extra_hour', 70, 'is_override', true),
  'an override replaces prices; a missing extra-hour price keeps the package one'
);
select is(
  (select (public.prices(t) -> 1 ->> 'adult')::int from public.themes t where slug = 'priced-set'),
  328,
  'other packages keep their own prices'
);
select is(
  (select jsonb_array_length(public.prices(t)) from public.themes t where slug = 'plain-set'),
  4,
  'every package is priced, in package order'
);

-- ---------------------------------------------------------------- run length
select is((select public.days_left(t) from public.themes t where slug = 'priced-set'), 21,
  'days left counts the last day');
select is((select public.run_length_days(t) from public.themes t where slug = 'priced-set'), 30,
  'run length counts both ends');
select is((select public.days_left(t) from public.themes t where slug = 'plain-set'), null::int,
  'open-ended themes have no days left');

-- ---------------------------------------------------------------- running promotions and link safety
insert into public.promotions (title, is_enabled, show_from, show_until) values
  ('Starts tomorrow', true, public.studio_today() + 1, null),
  ('Last day today', true, null, public.studio_today());
select is(
  (select array_agg(title order by title) from public.promotions p
    where title in ('Starts tomorrow', 'Last day today') and public.is_running(p)),
  array['Last day today'],
  'a promotion runs from its first to its last day'
);
select throws_ok(
  $$insert into public.promotions (title, button_link) values ('Bad', '//evil.example')$$,
  '23514', null, 'protocol-relative links are refused'
);
select throws_ok(
  $$insert into public.promotions (title, button_link) values ('Bad', 'javascript:alert(1)')$$,
  '23514', null, 'javascript: links are refused'
);
select lives_ok(
  $$insert into public.promotions (title, button_link) values ('Good', '/themes/x#top')$$,
  'site paths with an anchor are allowed'
);

-- ---------------------------------------------------------------- write paths that must stay closed
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000e1","session_id":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
select throws_ok(
  $$insert into private.verified_sessions (session_id, user_id)
    values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1')$$,
  '42501', null, 'a signed-in admin cannot mark their own session as verified'
);
select throws_ok(
  $$insert into public.audit_log (action, table_name) values ('update', 'themes')$$,
  '42501', null, 'nobody writes the audit log directly'
);
select throws_ok(
  $$insert into public.theme_price_overrides (theme_id, package_id, adult_price, student_price)
    values ('00000000-0000-0000-0000-0000000d0002', 'basic', 1, 1)$$,
  '42501', null, 'an unverified admin cannot set prices'
);
select throws_ok(
  $$insert into public.promotions (title) values ('Sneaky')$$,
  '42501', null, 'an unverified admin cannot add promotions'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('media', 'themes/x/y.webp')$$,
  '42501', null, 'an unverified admin cannot upload media'
);
reset role;

select * from finish();
rollback;
