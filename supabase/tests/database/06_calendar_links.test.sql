-- Phase 4: public calendar, time blocks, direct enquiry and reservation links
-- (spec 1.5.4, 2.3; AC-02, AC-11, AC-12; TC-U-09; NT-20, NT-21, NT-22).
begin;
create extension if not exists pgtap with schema extensions;

select plan(59);

-- ---------------------------------------------------------------- fixtures
-- An admin with a verified session, a signed-in stranger, and two themes of our own without buffers.
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000006a1', 'cal-admin@takastudio.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000006a2', 'cal-stranger@takastudio.test', 'authenticated', 'authenticated');
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000006b1', '00000000-0000-0000-0000-0000000006a1'),
  ('00000000-0000-0000-0000-0000000006b2', '00000000-0000-0000-0000-0000000006a2');
insert into public.admins (user_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000006a1', 'admin', 'Calendar admin');
insert into private.verified_sessions (session_id, user_id) values
  ('00000000-0000-0000-0000-0000000006b1', '00000000-0000-0000-0000-0000000006a1');
insert into public.themes (id, slug, set_no, title, teardown_buffer_minutes) values
  ('00000000-0000-0000-0000-0000000006c1', 'pgtap-cal-one', 93, 'Cal One', 0),
  ('00000000-0000-0000-0000-0000000006c2', 'pgtap-cal-two', 94, 'Cal Two', 0),
  ('00000000-0000-0000-0000-0000000006c3', 'pgtap-cal-three', 95, 'Cal Three', 30);
update private.studio_details
set address = 'Test Studio, 1 Jalan Ujian', arrival_instructions = 'Ring the bell.',
    maps_url = 'https://maps.example.com/test', payment_qr_path = null;

-- Studio time on a day this many days ahead.
create function pg_temp.at(day int, t time) returns timestamptz language sql as $$
  select (public.studio_today() + day + t) at time zone 'Asia/Kuala_Lumpur';
$$;

create function pg_temp.act_as(user_id uuid, session_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'session_id', session_id, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', user_id::text, true);
$$;

create function pg_temp.as_admin() returns void language sql as $$
  select pg_temp.act_as('00000000-0000-0000-0000-0000000006a1', '00000000-0000-0000-0000-0000000006b1');
$$;

create function pg_temp.as_stranger() returns void language sql as $$
  select pg_temp.act_as('00000000-0000-0000-0000-0000000006a2', '00000000-0000-0000-0000-0000000006b2');
$$;

create function pg_temp.error_of(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlerrm;
end;
$$;

-- The form a customer sends: Basic on one theme, a model and a photographer.
create function pg_temp.payload(theme uuid, s timestamptz, e timestamptz, handle text, extra jsonb default '{}')
returns jsonb language sql as $$
  select jsonb_build_object(
    'idempotency_key', gen_random_uuid(),
    'package_id', 'basic',
    'theme_ids', jsonb_build_array(theme),
    'acknowledged_theme_ids', '[]'::jsonb,
    'start', s,
    'end', e,
    'customer', jsonb_build_object('ig_handle', handle, 'name', 'Test Person', 'phone', '012-345 6789'),
    'participants', '[{"nickname":"Rin","role":"model","is_student":false},
                      {"nickname":"Kai","role":"photographer","is_student":false}]'::jsonb,
    'nsfw', '{"enabled":false}'::jsonb,
    'terms_version_id', (select id from public.terms_versions where kind = 'terms' order by version desc limit 1),
    'privacy_version_id', (select id from public.terms_versions where kind = 'privacy' order by version desc limit 1)
  ) || extra;
$$;

-- How a link token is stored (SHA-256 in hex).
create function pg_temp.token_hash(token text) returns text language sql as $$
  select encode(sha256(convert_to(token, 'UTF8')), 'hex');
$$;

create function pg_temp.status_of(token text) returns jsonb language sql security definer as $$
  select public.enquiry_status(token);
$$;

-- E1: a pending enquiry on theme one, day 40, 12:00-14:00.
create temp table r1 as
  select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c1',
                                               pg_temp.at(40, '12:00'), pg_temp.at(40, '14:00'), 'cal.one'),
                               '10.6.0.1') as r;
create temp table ids as select (select (r ->> 'enquiry_id')::uuid from r1) as e1;

-- Finished bookings on theme two, day 40: Done 10:00-11:00 and No-show 11:00-12:00 (AC-02: not shown).
-- E2 on theme three (30-minute buffer), day 40, 12:00-14:00.
create temp table finished as
  select (public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c2',
            pg_temp.at(40, '10:00'), pg_temp.at(40, '11:00'), 'cal.done'), '10.6.0.20') ->> 'enquiry_id')::uuid as done,
         (public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c2',
            pg_temp.at(40, '11:00'), pg_temp.at(40, '12:00'), 'cal.noshow'), '10.6.0.21') ->> 'enquiry_id')::uuid as no_show;
update public.enquiries set status = 'done' where id = (select done from finished);
update public.enquiries set status = 'no_show' where id = (select no_show from finished);
select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c3',
         pg_temp.at(40, '12:00'), pg_temp.at(40, '14:00'), 'cal.buffer'), '10.6.0.22');
grant select on ids, r1 to authenticated, anon, service_role;

-- ---------------------------------------------------------------- public calendar (AC-02, TC-U-09)
set local role anon;
select is((select count(*)::int from public.get_availability(array['00000000-0000-0000-0000-0000000006c1']::uuid[],
                                                               pg_temp.at(40, '00:00'), pg_temp.at(41, '00:00'))),
          1, 'visitors see the enquired time on the calendar');
select is((select kind from public.get_availability(array['00000000-0000-0000-0000-0000000006c1']::uuid[],
                                                     pg_temp.at(40, '00:00'), pg_temp.at(41, '00:00'))),
          'enquired', 'a pending enquiry shows as enquired');
select is((select string_agg(k, ',' order by k)
           from (select to_jsonb(a) j from public.get_availability(
                   array['00000000-0000-0000-0000-0000000006c1']::uuid[],
                   pg_temp.at(40, '00:00'), pg_temp.at(41, '00:00')) a limit 1) x,
                jsonb_object_keys(x.j) k),
          'ends_at,kind,starts_at,theme_id', 'TC-U-09: only theme, start, end and kind; no names or ids');
select is(pg_temp.error_of($$select * from public.get_availability(null, now(), now() + interval '63 days')$$),
          'VALIDATION', 'the calendar reads at most 62 days at a time');
select is((select count(*)::int from public.get_availability(null, pg_temp.at(40, '00:00'), pg_temp.at(41, '00:00'))
           where theme_id = '00000000-0000-0000-0000-0000000006c1'),
          1, 'no theme list means every listed theme');
select is((select count(*)::int from public.get_availability(array['00000000-0000-0000-0000-0000000006c2']::uuid[],
                                                               pg_temp.at(40, '00:00'), pg_temp.at(41, '00:00'))),
          0, 'AC-02: Done and No-show bookings are not shown');
select results_eq($$select starts_at, ends_at from public.get_availability(
                      array['00000000-0000-0000-0000-0000000006c3']::uuid[], pg_temp.at(40, '00:00'), pg_temp.at(41, '00:00'))$$,
                  $$values (pg_temp.at(40, '11:30'), pg_temp.at(40, '14:30'))$$,
                  'taken time includes the theme''s buffers, as the collision check does');
select is((select count(*)::int from public.time_blocks), 0, 'visitors cannot read time blocks');
select is((select count(*)::int from public.time_block_themes), 0, 'visitors cannot read which themes are blocked');
select is((select count(*)::int from public.direct_links), 0, 'visitors cannot read direct links');
select is(pg_temp.error_of($$select public.create_time_block(array['00000000-0000-0000-0000-0000000006c1']::uuid[],
            now(), now() + interval '1 hour')$$),
          'permission denied for function create_time_block', 'visitors cannot block time');
select is(pg_temp.error_of($$select public.create_direct_link('enquiry', 'basic',
            array['00000000-0000-0000-0000-0000000006c1']::uuid[], now(), now() + interval '1 hour')$$),
          'permission denied for function create_direct_link', 'visitors cannot make links');
reset role;

-- ---------------------------------------------------------------- time blocks
set local role authenticated;
select pg_temp.as_stranger();
select is(pg_temp.error_of($$select public.create_time_block(array['00000000-0000-0000-0000-0000000006c1']::uuid[],
            pg_temp.at(40, '15:00'), pg_temp.at(40, '17:00'))$$),
          'FORBIDDEN', 'only admins block time');

select pg_temp.as_admin();
create temp table b1 as
  select (public.create_time_block(array['00000000-0000-0000-0000-0000000006c1']::uuid[],
                                   pg_temp.at(40, '15:00'), pg_temp.at(40, '17:00'), 'Maintenance') ->> 'block_id')::uuid
         as id;
select is((select note from public.time_blocks where id = (select id from b1)), 'Maintenance',
          'an admin blocks time with a note');
select is(pg_temp.error_of($$select public.create_time_block(array['00000000-0000-0000-0000-0000000006c1']::uuid[],
            pg_temp.at(40, '16:00'), pg_temp.at(40, '18:00'))$$),
          'SLOT_RESERVED', 'a block cannot cover time that is already blocked or reserved');
select is(pg_temp.error_of($$select public.create_time_block(array['00000000-0000-0000-0000-0000000006c1']::uuid[],
            pg_temp.at(40, '18:10'), pg_temp.at(40, '19:00'))$$),
          'VALIDATION', 'blocks start on the half hour');
select is(pg_temp.error_of($$select public.create_time_block('{}'::uuid[], pg_temp.at(40, '18:00'),
            pg_temp.at(40, '19:00'))$$),
          'VALIDATION', 'a block needs a theme');
-- A block over the pending enquiry is allowed (it is not reserved) and the admin list counts it.
create temp table b2 as
  select (public.create_time_block(array['00000000-0000-0000-0000-0000000006c1']::uuid[],
                                   pg_temp.at(40, '13:00'), pg_temp.at(40, '13:30')) ->> 'block_id')::uuid as id;
select is((select public.overlap_count(e) from public.enquiries e where e.id = (select e1 from ids)), 1,
          'the collision count includes a time block over the enquiry');
select ok((select public.admin_enquiry_detail((select e1 from ids)) -> 'collisions' @>
                  '[{"enquiry_id": null, "status": null, "block_note": ""}]'::jsonb),
          'the review page lists the block as a collision without an enquiry');
reset role;

set local role anon;
select is((select kind from public.get_availability(array['00000000-0000-0000-0000-0000000006c1']::uuid[],
                                                     pg_temp.at(40, '15:00'), pg_temp.at(40, '17:00'))),
          'reserved', 'blocked time shows as reserved on the calendar');
reset role;
-- Customer submissions run as the enquiry-submit Edge Function (the database owner here).
select is(pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c1',
            pg_temp.at(40, '16:00'), pg_temp.at(40, '17:00'), 'cal.blocked'), '10.6.0.2')$$),
          'SLOT_RESERVED', 'enquiries for blocked time are refused');

set local role authenticated;
select pg_temp.as_stranger();
select is(pg_temp.error_of($$select public.delete_time_block((select id from b2))$$), 'FORBIDDEN',
          'only admins remove blocks');
select pg_temp.as_admin();
select public.delete_time_block((select id from b2));
select is((select public.overlap_count(e) from public.enquiries e where e.id = (select e1 from ids)), 0,
          'removing the block frees the time');
select is(pg_temp.error_of($$select public.delete_time_block((select id from b2))$$), 'NOT_FOUND',
          'a removed block cannot be removed twice');
reset role;

-- ---------------------------------------------------------------- making links (AC-11, AC-12, NT-22)
-- E2: pending on theme two, day 41, 12:00-13:00; the reservation link below takes its slot.
create temp table r2 as
  select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c2',
                                               pg_temp.at(41, '12:00'), pg_temp.at(41, '13:00'), 'cal.two'),
                               '10.6.0.3') as r;
grant select on r2 to authenticated, anon, service_role;

set local role authenticated;
select pg_temp.as_stranger();
select is(pg_temp.error_of($$select public.create_direct_link('enquiry', 'basic',
            array['00000000-0000-0000-0000-0000000006c2']::uuid[], pg_temp.at(41, '12:00'), pg_temp.at(41, '14:00'))$$),
          'FORBIDDEN', 'only admins make links');

select pg_temp.as_admin();
create temp table l1 as
  select public.create_direct_link('reservation', 'basic', array['00000000-0000-0000-0000-0000000006c2']::uuid[],
                                   pg_temp.at(41, '12:00'), pg_temp.at(41, '14:00'), '@Kuro.Shots', 'Fog please',
                                   300) as r;
grant select on l1 to authenticated, anon, service_role;
select ok((select (r ->> 'token') ~ '^[A-Za-z0-9_-]{32}$' from l1), 'a link token is 32 URL-safe characters');
reset role;
select is((select count(*)::int from public.direct_links where to_jsonb(direct_links)::text like '%' || (select r ->> 'token' from l1) || '%'),
          0, '2.5.8: the link table holds only a hash of the token');
select is((select count(*)::int from public.audit_log where coalesce(after, before)::text like '%' || (select r ->> 'token' from l1) || '%'),
          0, '2.5.8: the audit log never holds a working link');
set local role authenticated;
select pg_temp.as_admin();
select ok((select (r ->> 'expires_at')::timestamptz between now() + interval '47 hours' and now() + interval '49 hours'
           from l1), 'a reservation link expires after the studio default of 48 hours');
select is((select ig_handle from public.direct_links where token_hash = pg_temp.token_hash((select r ->> 'token' from l1))), 'kuro.shots',
          'the handle is stored without @ and in lower case');
select is(pg_temp.error_of($$select public.create_direct_link('enquiry', 'basic',
            array['00000000-0000-0000-0000-0000000006c2']::uuid[], pg_temp.at(41, '13:00'), pg_temp.at(41, '15:00'))$$),
          'OPEN_LINK_EXISTS', 'another open link for overlapping time is reported');
select ok(public.create_direct_link('enquiry', 'basic', array['00000000-0000-0000-0000-0000000006c2']::uuid[],
                                    pg_temp.at(41, '13:00'), pg_temp.at(41, '15:00'), p_override => true) ? 'token',
          'the admin can make it anyway');
select is(pg_temp.error_of($$select public.create_direct_link('reservation', 'basic',
            array['00000000-0000-0000-0000-0000000006c1']::uuid[], pg_temp.at(40, '15:00'), pg_temp.at(40, '17:00'),
            p_total => 200)$$),
          'SLOT_RESERVED', 'NT-22: no link for reserved or blocked time');
select is(pg_temp.error_of($$select public.create_direct_link('reservation', 'basic',
            array['00000000-0000-0000-0000-0000000006c1']::uuid[], pg_temp.at(45, '12:00'), pg_temp.at(45, '14:00'))$$),
          'VALIDATION', 'a reservation link needs a price');
select is(pg_temp.error_of($$select public.create_direct_link('enquiry', 'basic',
            array['00000000-0000-0000-0000-0000000006c1']::uuid[], pg_temp.at(45, '12:00'), pg_temp.at(45, '14:00'),
            p_total => 200)$$),
          'VALIDATION', 'an enquiry link has no fixed price');
select is(pg_temp.error_of($$select public.create_direct_link('enquiry', 'basic',
            array['00000000-0000-0000-0000-0000000006c1']::uuid[], pg_temp.at(45, '12:00'), pg_temp.at(45, '12:30'))$$),
          'VALIDATION', 'links follow the booking time rules');
reset role;

-- ---------------------------------------------------------------- opening a link
set local role anon;
select is(public.direct_link((select r ->> 'token' from l1)) ->> 'kind', 'reservation',
          'the customer opens the link by its token');
select is((public.direct_link((select r ->> 'token' from l1)) ->> 'total')::int, 300, 'with the agreed price');
select ok(not public.direct_link((select r ->> 'token' from l1)) ? 'id', 'the link id is not shown');
select is(pg_temp.error_of($$select public.direct_link(repeat('x', 32))$$), 'NOT_FOUND', 'unknown tokens are not found');
reset role;
select ok((select opened_at is not null from public.direct_links where token_hash = pg_temp.token_hash((select r ->> 'token' from l1))),
          'the first read marks the link opened');

-- ---------------------------------------------------------------- submitting a reservation link (AC-12, NT-20)
-- The form tries to change the theme and time; the link's own fields win.
create temp table s1 as
  select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c1', pg_temp.at(46, '10:00'),
                                               pg_temp.at(46, '20:00'), 'kuro.shots',
                                               jsonb_build_object('link_token', (select r ->> 'token' from l1))),
                               '10.6.0.4') as r;
create temp table b as select * from public.enquiries where id = (select (r ->> 'enquiry_id')::uuid from s1);
grant select on b, s1 to authenticated, anon, service_role;
select is((select status::text from b), 'reserved', 'AC-12: sending a reservation link reserves the time');
select is((select starts_at from b), pg_temp.at(41, '12:00'), 'the time comes from the link, not the form');
select is((select array_agg(theme_id) from public.enquiry_themes where enquiry_id = (select id from b)),
          array['00000000-0000-0000-0000-0000000006c2']::uuid[], 'the theme comes from the link');
select is((select total from b), 300, 'the total is the agreed price');
select is((select status::text || ' ' || amount from public.charges where enquiry_id = (select id from b)),
          'unpaid 300', 'the booking is left to pay');
select is((select status::text from public.enquiries where id = (select (r ->> 'enquiry_id')::uuid from r2)),
          'slot_taken', 'the overlapping pending enquiry loses the slot');
select is((select enquiry_id from public.direct_links where token_hash = pg_temp.token_hash((select r ->> 'token' from l1))),
          (select id from b), 'the link is marked used by this booking');

select is(pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c2',
            pg_temp.at(41, '12:00'), pg_temp.at(41, '14:00'), 'kuro.shots',
            jsonb_build_object('link_token', (select r ->> 'token' from l1))), '10.6.0.5')$$),
          'LINK_EXPIRED', 'NT-20: a link works once');
set local role anon;
select is(pg_temp.error_of($$select public.direct_link((select r ->> 'token' from l1))$$), 'LINK_EXPIRED',
          'a used link cannot be opened again');
reset role;
select ok(not pg_temp.status_of((select r ->> 'token' from s1)) ? 'address',
          'the address waits until the booking is paid');

select is((select public.needs_check(e) from public.enquiries e where e.id = (select id from b)), false,
          'nothing to check before a receipt');
update public.charges set status = 'proof_uploaded' where enquiry_id = (select id from b);
select is((select public.needs_check(e) from public.enquiries e where e.id = (select id from b)), true,
          'a receipt on a reserved booking goes to "To check"');

set local role authenticated;
select pg_temp.as_admin();
select public.mark_charge_paid(c.id, c.version, 'cash') from public.charges c where c.enquiry_id = (select id from b);
reset role;
select ok(pg_temp.status_of((select r ->> 'token' from s1)) ? 'address', 'paying the booking releases the address');

-- ---------------------------------------------------------------- enquiry links, expiry, held slots
set local role authenticated;
select pg_temp.as_admin();
create temp table l2 as
  select public.create_direct_link('enquiry', 'basic', array['00000000-0000-0000-0000-0000000006c1']::uuid[],
                                   pg_temp.at(43, '12:00'), pg_temp.at(43, '14:00'),
                                   p_bypass_participant_limit => true) as r;
create temp table l3 as
  select public.create_direct_link('enquiry', 'basic', array['00000000-0000-0000-0000-0000000006c1']::uuid[],
                                   pg_temp.at(44, '12:00'), pg_temp.at(44, '14:00')) as r;
create temp table l4 as
  select public.create_direct_link('reservation', 'basic', array['00000000-0000-0000-0000-0000000006c1']::uuid[],
                                   pg_temp.at(47, '12:00'), pg_temp.at(47, '14:00'), p_total => 250) as r;
reset role;
grant select on l2, l3, l4 to authenticated, anon, service_role;
update public.direct_links set expires_at = now() - interval '1 second' where token_hash = pg_temp.token_hash((select r ->> 'token' from l3));

create temp table s2 as
  select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c1', pg_temp.at(43, '12:00'),
                                               pg_temp.at(43, '14:00'), 'solo.cos',
                                               jsonb_build_object('link_token', (select r ->> 'token' from l2),
                                                                  'participants', '[{"nickname":"Solo","role":"helper","is_student":false}]'::jsonb)),
                               '10.6.0.6') as r;
select is((select r ->> 'status' from s2), 'pending', 'AC-11: an enquiry link makes a pending enquiry');
select is(pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c1',
            pg_temp.at(45, '12:00'), pg_temp.at(45, '14:00'), 'solo.two',
            '{"participants":[{"nickname":"Solo","role":"helper","is_student":false}]}'::jsonb), '10.6.0.7')$$),
          'VALIDATION', 'without a link the participant rule still applies');
select is(pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c1',
            pg_temp.at(44, '12:00'), pg_temp.at(44, '14:00'), 'late.cos',
            jsonb_build_object('link_token', (select r ->> 'token' from l3))), '10.6.0.8')$$),
          'LINK_EXPIRED', 'NT-21: an expired link is refused');
select is((select people::int from public.enquiries where id = (select (r ->> 'enquiry_id')::uuid from s2)), 1,
          'a link that lifts the participant rule allows one person');

-- An approved enquiry over the reservation link's time: someone else is paying for it.
create temp table r3 as
  select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c1',
                                               pg_temp.at(47, '13:00'), pg_temp.at(47, '14:00'), 'cal.held'),
                               '10.6.0.9') as r;
grant select on r3 to authenticated;
set local role authenticated;
select pg_temp.as_admin();
select public.approve_enquiry((select (r ->> 'enquiry_id')::uuid from r3), 1, '[]', now() + interval '2 days');
reset role;
select is(pg_temp.error_of($$select public.submit_enquiry(pg_temp.payload('00000000-0000-0000-0000-0000000006c1',
            pg_temp.at(47, '12:00'), pg_temp.at(47, '14:00'), 'held.out',
            jsonb_build_object('link_token', (select r ->> 'token' from l4))), '10.6.0.10')$$),
          'SLOT_HELD', 'a reservation link waits while an approved enquiry holds the time');

select * from finish();
rollback;
