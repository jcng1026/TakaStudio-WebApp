-- Phase 2: enquiries (spec 1.5.3, 1.5.4, 2.3; AC-03 to AC-08, AC-15, AC-23, AC-24).
-- Pricing, collisions, validation, privacy of customer details, rate limits, approval and rejection.
begin;
create extension if not exists pgtap with schema extensions;

select plan(62);

-- ---------------------------------------------------------------- fixtures
-- An owner and an admin with verified sessions, a signed-in stranger, and three themes of our own.
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000004a1', 'enq-owner@takastudio.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000004a2', 'enq-admin@takastudio.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000004a3', 'enq-stranger@takastudio.test', 'authenticated', 'authenticated');
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1'),
  ('00000000-0000-0000-0000-0000000004b2', '00000000-0000-0000-0000-0000000004a2'),
  ('00000000-0000-0000-0000-0000000004b3', '00000000-0000-0000-0000-0000000004a3');
insert into public.admins (user_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000004a1', 'owner', 'Enquiry owner'),
  ('00000000-0000-0000-0000-0000000004a2', 'admin', 'Enquiry admin');
insert into private.verified_sessions (session_id, user_id) values
  ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1'),
  ('00000000-0000-0000-0000-0000000004b2', '00000000-0000-0000-0000-0000000004a2');

-- Alpha has no buffers; Beta needs 30 minutes of teardown; Gamma closes before the test day.
insert into public.themes (id, slug, set_no, title, teardown_buffer_minutes, available_to) values
  ('00000000-0000-0000-0000-0000000004c1', 'pgtap-alpha', 81, 'Alpha', 0, null),
  ('00000000-0000-0000-0000-0000000004c2', 'pgtap-beta', 82, 'Beta', 30, null),
  ('00000000-0000-0000-0000-0000000004c3', 'pgtap-gamma', 83, 'Gamma', 0, public.studio_today() + 1);

-- Times on the test day (40 days ahead) in studio time.
create function pg_temp.at(t time) returns timestamptz language sql as $$
  select (public.studio_today() + 40 + t) at time zone 'Asia/Kuala_Lumpur';
$$;

-- A valid enquiry; `extra` overrides top-level keys.
create function pg_temp.payload(pkg text, themes uuid[], s time, e time, handle text, extra jsonb default '{}')
returns jsonb language sql as $$
  select jsonb_build_object(
    'idempotency_key', gen_random_uuid(),
    'package_id', pkg,
    'theme_ids', to_jsonb(themes),
    'acknowledged_theme_ids', '[]'::jsonb,
    'start', pg_temp.at(s),
    'end', pg_temp.at(e),
    'customer', jsonb_build_object('ig_handle', handle, 'name', 'Test Person', 'phone', '012-345 6789'),
    'participants', '[{"nickname":"Rin","role":"model","is_student":false},
                      {"nickname":"Kai","role":"photographer","is_student":false}]'::jsonb,
    'nsfw', '{"enabled":false}'::jsonb,
    'terms_version_id', (select id from public.terms_versions where kind = 'terms' order by version desc limit 1),
    'privacy_version_id', (select id from public.terms_versions where kind = 'privacy' order by version desc limit 1)
  ) || extra;
$$;

create function pg_temp.act_as(user_id uuid, session_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'session_id', session_id, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', user_id::text, true);
$$;

-- Throws with this message? (throws_ok cannot take a statement built from a temp table's values.)
create function pg_temp.error_of(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlerrm;
end;
$$;

-- ---------------------------------------------------------------- pricing (spec 1.5.3)
select is((public.quote_enquiry('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[], 2, 0,
            pg_temp.at('12:00'), pg_temp.at('13:00')) ->> 'total')::int, 170, 'Basic, 1 hour, adults: the package price');
select is((public.quote_enquiry('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[], 2, 1,
            pg_temp.at('12:00'), pg_temp.at('13:00')) ->> 'total')::int, 145,
          'adults and students are blended per person: (170 + 120) / 2');
select is((public.quote_enquiry('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[], 2, 0,
            pg_temp.at('12:00'), pg_temp.at('14:00')) ->> 'total')::int, 290, 'an extra hour adds the hourly rate');
select is((public.quote_enquiry('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[], 4, 1,
            pg_temp.at('12:00'), pg_temp.at('14:00')) ->> 'total')::int, 265,
          'package and extra hours are blended and rounded once: (3 x 290 + 1 x 190) / 4');
select is((public.quote_enquiry('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[], 4, 0,
            pg_temp.at('12:00'), pg_temp.at('15:00')) ->> 'total')::int, 410, 'TC-U-05: Basic, 4 adults, 3 hours = 170 + 2 x 120');
select is((public.quote_enquiry('small', array['00000000-0000-0000-0000-0000000004c1']::uuid[], 6, 2,
            pg_temp.at('12:00'), pg_temp.at('15:00')) ->> 'total')::int, 288,
          'TC-U-06: Small Group, 6 people, 2 students = (4 x 328 + 2 x 208) / 6');

-- Beta's own Small Group price: dearer for adults, cheaper for students. The dearest theme's prices apply
-- as a set, so 2 students pay Beta's student price, not the package's higher one.
insert into public.theme_price_overrides (theme_id, package_id, adult_price, student_price)
values ('00000000-0000-0000-0000-0000000004c2', 'small', 400, 150);
select is((public.quote_enquiry('small', array['00000000-0000-0000-0000-0000000004c1',
                                               '00000000-0000-0000-0000-0000000004c2']::uuid[], 6, 2,
            pg_temp.at('12:00'), pg_temp.at('15:00')) ->> 'total')::int, 317,
          'several themes: the dearest theme''s prices apply, never mixed: (4 x 400 + 2 x 150) / 6');
delete from public.theme_price_overrides where theme_id = '00000000-0000-0000-0000-0000000004c2';

-- Property tests (TC-U-P1): 2000 random packages, group sizes, student counts and lengths on Alpha.
create temp table quote_cases as
  select c.*, public.quote_enquiry(c.package_id, array['00000000-0000-0000-0000-0000000004c1']::uuid[],
                                   c.people, c.students, pg_temp.at('10:00'),
                                   pg_temp.at('10:00') + make_interval(mins => c.hours * 60 + c.halves * 30)) as q
  from (select p.id as package_id, coalesce(p.duration_hours, 1) as hours, p.adult_price, p.adult_extra_hour,
               p.extra_person_price, p.included_people, g.people, least(g.students, g.people) as students, g.halves
        from (select 1 + floor(random() * 20)::int as people, floor(random() * 21)::int as students,
                     floor(random() * 5)::int as halves, floor(random() * 4)::int as pick
              from generate_series(1, 2000)) g
        cross join lateral (select * from public.packages order by sort_order offset g.pick limit 1) p) c;
select is((select count(*)::int from quote_cases where (q ->> 'total')::int < 0), 0,
          'property: a quote is never negative');
select is((select count(*)::int from quote_cases
           where (q ->> 'total')::int <> (select sum((l ->> 'amount')::int) from jsonb_array_elements(q -> 'lines') l)), 0,
          'property: the price lines always add up to the total');
select is((select count(*)::int from quote_cases
           where students = 0
             and (q ->> 'total')::int <> adult_price + halves * coalesce(adult_extra_hour, 0) / 2
                                        + greatest(people - included_people, 0) * extra_person_price), 0,
          'property: with no students the quote is the adult price plus extra hours and extra people');
select is((public.quote_enquiry('small', array['00000000-0000-0000-0000-0000000004c1',
                                               '00000000-0000-0000-0000-0000000004c2']::uuid[], 8, 0,
            pg_temp.at('12:00'), pg_temp.at('15:00')) ->> 'total')::int, 428,
          'people over the included 6 cost RM50 each, outside the blend');

-- ---------------------------------------------------------------- submitting
create temp table first_enquiry as
  select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
                                               '12:00', '13:00', '@Alpha.One'), '10.0.0.1') as r;
select is((select r ->> 'status' from first_enquiry), 'pending', 'a valid enquiry is saved as pending');
select ok((select (r ->> 'token') ~ '^[A-Za-z0-9_-]{32}$' from first_enquiry), 'the status link token is 32 URL-safe characters');
select is((select ig_handle from public.enquiries where id = (select (r ->> 'enquiry_id')::uuid from first_enquiry)),
          'alpha.one', 'the handle is stored without @ and in lower case');
select is((select phone from private.enquiry_contacts where enquiry_id = (select (r ->> 'enquiry_id')::uuid from first_enquiry)),
          '0123456789', 'the phone number is stored as digits');

create temp table repeated as
  select (select r ->> 'token' from first_enquiry) as first_token,
         public.submit_enquiry((select pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
                                       '12:00', '13:00', 'alpha.one')
                                || jsonb_build_object('idempotency_key',
                                     (select idempotency_key from public.enquiries
                                      where id = (select (r ->> 'enquiry_id')::uuid from first_enquiry)))),
                               '10.0.0.1') as r;
select is((select r ->> 'token' from repeated), (select first_token from repeated),
          'sending the same enquiry twice returns the first one (idempotency key)');

select throws_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
      '12:00', '13:00', 'no.name', '{"customer":{"ig_handle":"no.name","name":"","phone":"12"}}'), '10.0.0.2')$$,
  'VALIDATION', 'missing name and a short phone number are refused'
);
select is(
  pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('basic',
      array['00000000-0000-0000-0000-0000000004c1']::uuid[], '09:00', '10:00', 'too.early'), '10.0.0.2')$$),
  'VALIDATION', 'times outside opening hours are refused'
);
select throws_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
      '12:00', '13:00', 'old.terms', jsonb_build_object('terms_version_id', gen_random_uuid())), '10.0.0.2')$$,
  'TERMS_CHANGED', 'an enquiry accepting an older version of the terms is refused'
);
select throws_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c3']::uuid[],
      '12:00', '13:00', 'closed.theme'), '10.0.0.2')$$,
  'THEME_NOT_BOOKABLE', 'a theme that has ended by that day cannot be enquired'
);
select is(
  pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('basic',
      array['00000000-0000-0000-0000-0000000004c1']::uuid[], '12:00', '13:00', 'no.photographer',
      '{"participants":[{"nickname":"Rin","role":"model","is_student":false}]}'), '10.0.0.2')$$),
  'VALIDATION', 'TC-U-12: an enquiry without a photographer is refused'
);
select is(
  pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('basic',
      array['00000000-0000-0000-0000-0000000004c1']::uuid[], '14:15', '15:15', 'quarter.past'), '10.0.0.2')$$),
  'VALIDATION', 'TC-U-13: a 2:15pm start is off the 30-minute grid'
);
select is(
  pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('basic',
      array['00000000-0000-0000-0000-0000000004c1']::uuid[], '14:00', '14:30', 'half.hour'), '10.0.0.2')$$),
  'VALIDATION', 'TC-U-13: a 30-minute booking is shorter than the 1-hour minimum'
);
select is(
  pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('basic',
      array['00000000-0000-0000-0000-0000000004c1']::uuid[], '12:00', '13:00', 'nsfw.nolevel',
      '{"nsfw":{"enabled":true}}'), '10.0.0.2')$$),
  'VALIDATION', 'NT-13: NSFW without a level is refused'
);

-- ---------------------------------------------------------------- collisions (AC-04, AC-05)
create temp table second_enquiry as
  select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
                                               '12:30', '13:30', 'alpha.two'), '10.0.0.3') as r;
grant select on first_enquiry, second_enquiry to anon, authenticated;
select is((select (r ->> 'overlapping_count')::int from second_enquiry), 1,
          'an overlapping enquiry is accepted and told how many others overlap');

set local role anon;
select is(public.check_enquiry('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
            pg_temp.at('12:00'), pg_temp.at('13:00')) #>> '{themes,0,state}', 'enquired',
          'visitors see a theme with pending enquiries as enquired');
reset role;

update public.enquiries set status = 'reserved', price_lines = quote -> 'lines', total = (quote ->> 'total')::int
where id = (select (r ->> 'enquiry_id')::uuid from first_enquiry);

set local role anon;
select is(public.check_enquiry('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
            pg_temp.at('12:00'), pg_temp.at('13:00')) #>> '{themes,0,state}', 'reserved',
          'a reserved time shows as reserved');
select is(public.check_enquiry('small', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
            pg_temp.at('12:00'), pg_temp.at('15:00')) #>> '{themes,0,state}', 'partial',
          'a longer request around the reservation shows the theme as partly reserved');
reset role;

select throws_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
      '12:30', '13:30', 'alpha.three'), '10.0.0.4')$$,
  'SLOT_RESERVED', 'Basic: any overlap with a reservation blocks the enquiry'
);
select is(
  pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('small',
      array['00000000-0000-0000-0000-0000000004c1', '00000000-0000-0000-0000-0000000004c2']::uuid[],
      '12:00', '15:00', 'group.one'), '10.0.0.4')$$),
  'ACK_REQUIRED', 'packages with several themes must confirm a partly reserved theme'
);
create temp table acknowledged as
  select public.submit_enquiry(pg_temp.payload('small',
      array['00000000-0000-0000-0000-0000000004c1', '00000000-0000-0000-0000-0000000004c2']::uuid[],
      '12:00', '15:00', 'group.one',
      '{"acknowledged_theme_ids":["00000000-0000-0000-0000-0000000004c1"]}'), '10.0.0.4') as r;
select is((select acknowledged_partial from public.enquiry_themes
           where enquiry_id = (select (r ->> 'enquiry_id')::uuid from acknowledged)
             and theme_id = '00000000-0000-0000-0000-0000000004c1'), true,
          'once confirmed, the enquiry is saved and the confirmation recorded');

-- Beta: a reservation 16:00-17:00 plus 30 minutes of teardown blocks 17:00-17:30.
insert into public.enquiries (id, status, package_id, starts_at, ends_at, ig_handle, people, students, quote,
                              price_lines, total, payment_deadline, terms_version_id, privacy_version_id, idempotency_key)
select '00000000-0000-0000-0000-0000000004e9', 'reserved', 'basic', pg_temp.at('16:00'), pg_temp.at('17:00'),
       'beta.reserved', 2, 0, '{"lines":[],"total":170}', '[]', 170, now() + interval '1 day',
       (select id from public.terms_versions where kind = 'terms' order by version desc limit 1),
       (select id from public.terms_versions where kind = 'privacy' order by version desc limit 1), gen_random_uuid();
insert into public.enquiry_themes (enquiry_id, theme_id)
values ('00000000-0000-0000-0000-0000000004e9', '00000000-0000-0000-0000-0000000004c2');
select throws_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c2']::uuid[],
      '17:00', '18:00', 'beta.next'), '10.0.0.5')$$,
  'SLOT_RESERVED', 'the setup and teardown buffer keeps the next booking apart'
);
select lives_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c2']::uuid[],
      '17:30', '18:30', 'beta.later'), '10.0.0.5')$$,
  'a booking after the buffer is fine'
);

-- Delta is reserved 12:00-17:00, so a 3-hour Small Group inside that time cannot use it at all.
insert into public.themes (id, slug, set_no, title) values
  ('00000000-0000-0000-0000-0000000004c4', 'pgtap-delta', 84, 'Delta');
insert into public.enquiries (id, status, package_id, starts_at, ends_at, ig_handle, people, students, quote,
                              price_lines, total, payment_deadline, terms_version_id, privacy_version_id, idempotency_key)
select '00000000-0000-0000-0000-0000000004ea', 'reserved', 'medium', pg_temp.at('12:00'), pg_temp.at('17:00'),
       'delta.reserved', 9, 0, '{"lines":[],"total":520}', '[]', 520, now() + interval '1 day',
       (select id from public.terms_versions where kind = 'terms' order by version desc limit 1),
       (select id from public.terms_versions where kind = 'privacy' order by version desc limit 1), gen_random_uuid();
insert into public.enquiry_themes (enquiry_id, theme_id)
values ('00000000-0000-0000-0000-0000000004ea', '00000000-0000-0000-0000-0000000004c4');
select is(
  pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('small',
      array['00000000-0000-0000-0000-0000000004c1', '00000000-0000-0000-0000-0000000004c4']::uuid[],
      '13:00', '16:00', 'delta.group',
      '{"acknowledged_theme_ids":["00000000-0000-0000-0000-0000000004c4"]}'), '10.0.0.5')$$),
  'SLOT_RESERVED', 'NT-09: a theme reserved for the whole time cannot be chosen, even when confirmed'
);
update public.themes set is_disabled = true where id = '00000000-0000-0000-0000-0000000004c4';
select is(
  pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('basic',
      array['00000000-0000-0000-0000-0000000004c4']::uuid[], '18:00', '19:00', 'delta.disabled'), '10.0.0.5')$$),
  'NOT_FOUND', 'NT-12: a disabled theme is not found'
);

-- ---------------------------------------------------------------- privacy (AC-23)
set local role anon;
select is((select count(*)::int from public.enquiries), 0, 'visitors cannot list enquiries');
select throws_ok($$select * from private.enquiry_contacts$$, '42501', null, 'visitors cannot read customer details');
select throws_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
      '18:00', '19:00', 'direct.call'), '10.0.0.6')$$,
  '42501', null, 'visitors cannot skip the Edge Function (and its captcha) to submit'
);
select throws_ok($$select public.admin_enquiry_detail((select id from public.enquiries limit 1))$$,
  '42501', null, 'visitors cannot call the admin detail function');
create temp table status_page as
  select public.enquiry_status((select r ->> 'token' from second_enquiry)) as s;
select is((select s ->> 'status' from status_page), 'pending', 'the status link opens the customer''s enquiry');
select ok((select not (s ? 'name') and not (s ? 'phone') and s::text not like '%0123456789%' from status_page),
          'the status page never includes the name or phone number');
select throws_ok($$select public.enquiry_status('x' || repeat('y', 31))$$, 'NOT_FOUND', 'unknown links are not found');
reset role;

-- The status page above already read this link once this minute.
update public.studio_settings set status_reads_per_minute = 1;
set local role anon;
select throws_ok($$select public.enquiry_status((select r ->> 'token' from second_enquiry))$$,
  'RATE_LIMITED', 'status page reads are rate limited per link');
reset role;
update public.studio_settings set status_reads_per_minute = 60, enquiries_per_ip_hour = 1;
select lives_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
      '20:00', '21:00', 'limit.one'), '10.0.0.7')$$,
  'the first enquiry from an address goes through'
);
select throws_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
      '20:00', '21:00', 'limit.two'), '10.0.0.7')$$,
  'RATE_LIMITED', 'enquiries are rate limited per address'
);
update public.studio_settings set enquiries_per_ip_hour = 1000;
update public.studio_settings set enquiries_per_handle_day = 1;
select lives_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
      '19:00', '20:00', 'daily.limit'), '10.0.0.8')$$,
  'the first enquiry from a handle today goes through'
);
select throws_ok(
  $$select public.submit_enquiry(pg_temp.payload('basic', array['00000000-0000-0000-0000-0000000004c1']::uuid[],
      '19:00', '20:00', 'Daily.Limit'), '10.0.0.9')$$,
  'RATE_LIMITED', 'enquiries are rate limited per handle per day, from any address'
);
update public.studio_settings set enquiries_per_handle_day = 3;

-- ---------------------------------------------------------------- admin review (AC-06, AC-15)
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000004a3', '00000000-0000-0000-0000-0000000004b3');
select throws_ok($$select public.admin_enquiry_detail((select (r ->> 'enquiry_id')::uuid from second_enquiry))$$,
  'FORBIDDEN', 'signed-in users who are not admins get nothing');
select pg_temp.act_as('00000000-0000-0000-0000-0000000004a2', '00000000-0000-0000-0000-0000000004b2');
select is(public.admin_enquiry_detail((select (r ->> 'enquiry_id')::uuid from second_enquiry)) ->> 'name',
          'Test Person', 'a verified admin sees the customer details');
select is((select public.overlap_count(e) from public.enquiries e where id = (select (r ->> 'enquiry_id')::uuid from second_enquiry)),
          2, 'the list shows how many other enquiries overlap');
reset role;
select is((select count(*)::int from public.audit_log
           where action = 'view' and table_name = 'enquiry_contacts'
             and row_id = (select r ->> 'enquiry_id' from second_enquiry)
             and actor = '00000000-0000-0000-0000-0000000004a2'),
          1, 'viewing customer details is written to the audit log');

-- ---------------------------------------------------------------- approve and reject (AC-07, AC-08)
create temp table pending_one as select (r ->> 'enquiry_id')::uuid as id from acknowledged;
grant select on pending_one to authenticated;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000004a2', '00000000-0000-0000-0000-0000000004b2');
select is(pg_temp.error_of($$select public.approve_enquiry((select id from pending_one), 1, '[]',
            now() - interval '1 hour')$$), 'DEADLINE_PAST', 'the payment deadline must be in the future');
select is(pg_temp.error_of($$select public.approve_enquiry((select id from pending_one), 1,
            '[{"reason":"","amount":20}]', now() + interval '2 days')$$),
          'INVALID_LINE_ITEMS', 'line items need a reason');
select is(pg_temp.error_of($$select public.approve_enquiry((select id from pending_one), 1,
            '[{"reason":"Discount","amount":-5000}]', now() + interval '2 days')$$),
          'NEGATIVE_TOTAL', 'the total cannot go below zero');
select is(pg_temp.error_of($$select public.approve_enquiry((select id from pending_one), 99, '[]',
            now() + interval '2 days')$$), 'STALE_VERSION', 'approving a changed enquiry is refused');
select is(public.approve_enquiry((select id from pending_one), 1,
            '[{"reason":"Smoke machine refill","amount":20}]', now() + interval '2 days') ->> 'total',
          ((select (quote ->> 'total')::int from public.enquiries where id = (select id from pending_one)) + 20)::text,
          'approval adds the line items to the quote and freezes the total');
select is(pg_temp.error_of($$select public.approve_enquiry((select (r ->> 'enquiry_id')::uuid from second_enquiry), 1, '[]',
            now() + interval '2 days')$$), 'OVERLAP_APPROVED', 'only one overlapping enquiry can be approved at a time');
select is(pg_temp.error_of($$select public.approve_enquiry((select id from pending_one), 2, '[]',
            now() + interval '2 days')$$), 'INVALID_STATE', 'an approved enquiry cannot be approved again');
select is(pg_temp.error_of($$select public.reject_enquiry((select (r ->> 'enquiry_id')::uuid from second_enquiry), 1, '  ')$$),
          'REASON_REQUIRED', 'rejecting needs a reason');
select is(public.reject_enquiry((select (r ->> 'enquiry_id')::uuid from second_enquiry), 1,
            'That time was just booked.') ->> 'status', 'rejected', 'an admin rejects with a reason');
reset role;
set local role anon;
select is(public.enquiry_status((select r ->> 'token' from second_enquiry)) ->> 'rejection_reason',
          'That time was just booked.', 'the customer sees the reason on the status page');
reset role;

-- ---------------------------------------------------------------- themes with enquiries are kept (AC-16)
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000004a1', '00000000-0000-0000-0000-0000000004b1');
select throws_ok($$select public.delete_theme('00000000-0000-0000-0000-0000000004c1')$$,
  '23503', 'HAS_BOOKINGS', 'a theme with enquiries cannot be deleted forever');
reset role;

select * from finish();
rollback;
