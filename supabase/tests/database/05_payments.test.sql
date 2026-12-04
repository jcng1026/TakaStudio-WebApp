-- Phase 3: payments, reservation, address release, expiry, cancellation and extensions
-- (spec 1.5.4 Payment, 2.3; AC-07 to AC-09, AC-17; EC-04, EC-13, EC-14, EC-16; NT-17, NT-29).
begin;
create extension if not exists pgtap with schema extensions;

select plan(62);

-- ---------------------------------------------------------------- fixtures
-- An admin with a verified session, a signed-in stranger, and two themes of our own without buffers.
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000005a1', 'pay-admin@takastudio.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000005a2', 'pay-stranger@takastudio.test', 'authenticated', 'authenticated');
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-0000000005a1'),
  ('00000000-0000-0000-0000-0000000005b2', '00000000-0000-0000-0000-0000000005a2');
insert into public.admins (user_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000005a1', 'admin', 'Payments admin');
insert into private.verified_sessions (session_id, user_id) values
  ('00000000-0000-0000-0000-0000000005b1', '00000000-0000-0000-0000-0000000005a1');
insert into public.themes (id, slug, set_no, title, teardown_buffer_minutes) values
  ('00000000-0000-0000-0000-0000000005c1', 'pgtap-pay-one', 91, 'Pay One', 0),
  ('00000000-0000-0000-0000-0000000005c2', 'pgtap-pay-two', 92, 'Pay Two', 0);
update private.studio_details
set address = 'Test Studio, 1 Jalan Ujian', arrival_instructions = 'Ring the bell.',
    maps_url = 'https://maps.example.com/test', payment_qr_path = null;
update public.studio_settings set proofs_per_link_day = 3;

-- Studio time on a day this many days ahead.
create function pg_temp.at(day int, t time) returns timestamptz language sql as $$
  select (public.studio_today() + day + t) at time zone 'Asia/Kuala_Lumpur';
$$;

create function pg_temp.token(handle text) returns text language sql as $$
  select rpad('pay-' || replace(handle, '.', '-'), 32, '0');
$$;

-- A pending Basic enquiry for two adults on one theme, with the status token pg_temp.token(handle).
create function pg_temp.enquiry(handle text, theme uuid, s timestamptz, e timestamptz) returns uuid
language plpgsql as $$
declare
  new_id uuid;
begin
  insert into public.enquiries (status, package_id, starts_at, ends_at, ig_handle, people, students, quote,
                                terms_version_id, privacy_version_id, idempotency_key)
  values ('pending', 'basic', s, e, handle, 2, 0, public.quote_enquiry('basic', array[theme], 2, 0, s, e),
          (select id from public.terms_versions where kind = 'terms' order by version desc limit 1),
          (select id from public.terms_versions where kind = 'privacy' order by version desc limit 1),
          gen_random_uuid())
  returning id into new_id;
  insert into public.enquiry_themes (enquiry_id, theme_id) values (new_id, theme);
  insert into private.enquiry_contacts (enquiry_id, name, phone, status_token)
  values (new_id, 'Test Person', '0123456789', pg_temp.token(handle));
  return new_id;
end;
$$;

create function pg_temp.act_as(user_id uuid, session_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'session_id', session_id, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', user_id::text, true);
$$;

create function pg_temp.error_of(statement text) returns text language plpgsql as $$
begin
  execute statement;
  return null;
exception when others then
  return sqlerrm;
end;
$$;

-- The enquiry's latest charge of this kind.
create function pg_temp.charge(enquiry uuid, charge_kind text default 'booking') returns public.charges
language sql as $$
  select * from public.charges where enquiry_id = enquiry and kind::text = charge_kind
  order by created_at desc limit 1;
$$;

create function pg_temp.receipt() returns text language sql as $$
  select 'receipts/' || gen_random_uuid() || '.webp';
$$;

-- A: the booking that gets paid. B: pending, overlapping A on theme one. C: deadline reached now.
-- D: deadline a minute away. G: paid, then moved into the past to test the end of the address window.
create temp table ids as select
  pg_temp.enquiry('pay.a', '00000000-0000-0000-0000-0000000005c1', pg_temp.at(50, '12:00'), pg_temp.at(50, '14:00')) a,
  pg_temp.enquiry('pay.b', '00000000-0000-0000-0000-0000000005c1', pg_temp.at(50, '13:00'), pg_temp.at(50, '15:00')) b,
  pg_temp.enquiry('pay.c', '00000000-0000-0000-0000-0000000005c2', pg_temp.at(51, '12:00'), pg_temp.at(51, '13:00')) c,
  pg_temp.enquiry('pay.d', '00000000-0000-0000-0000-0000000005c2', pg_temp.at(52, '12:00'), pg_temp.at(52, '13:00')) d,
  pg_temp.enquiry('pay.g', '00000000-0000-0000-0000-0000000005c2', pg_temp.at(53, '12:00'), pg_temp.at(53, '13:00')) g;
grant select on ids to authenticated, anon, service_role;

-- ---------------------------------------------------------------- approval creates the charge (AC-07)
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000005b1');
select public.approve_enquiry((select a from ids), 1, '[{"reason":"Fog machine","amount":30}]', now() + interval '2 days');
select public.approve_enquiry((select c from ids), 1, '[]', now() + interval '2 days');
select public.approve_enquiry((select d from ids), 1, '[]', now() + interval '2 days');
select public.approve_enquiry((select g from ids), 1, '[]', now() + interval '2 days');
reset role;

select is((select count(*)::int from public.charges where enquiry_id = (select a from ids)), 1,
          'approval creates one charge');
select is((select amount from pg_temp.charge((select a from ids))),
          (select total from public.enquiries where id = (select a from ids)),
          'the booking charge is the approved total, line items included');
select is((select status::text from pg_temp.charge((select a from ids))), 'unpaid', 'the new charge is unpaid');

-- ---------------------------------------------------------------- privacy (AC-08, NT-17)
set local role anon;
select is((select count(*)::int from public.charges), 0, 'visitors cannot read charges');
select is(public.enquiry_status(pg_temp.token('pay.a')) -> 'charges' -> 0 ->> 'status', 'unpaid',
          'the status page lists the charge');
select is(public.enquiry_status(pg_temp.token('pay.a')) -> 'payment', '{"qr_path": null}'::jsonb,
          'EC-04: payment is offered while something is unpaid, without a QR until one is set');
select ok(not public.enquiry_status(pg_temp.token('pay.a')) ? 'address',
          'NT-17: an Approved booking has no address field');
select is(pg_temp.error_of($$select public.submit_payment_proof('$$ || pg_temp.token('pay.a') || $$',
            gen_random_uuid(), 'receipts/00000000-0000-4000-8000-000000000000.webp')$$),
          'permission denied for function submit_payment_proof', 'visitors cannot call the receipt function directly');
reset role;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a2', '00000000-0000-0000-0000-0000000005b2');
select is((select count(*)::int from public.charges), 0, 'signed-in strangers cannot read charges');
select is(pg_temp.error_of($$select public.mark_charge_paid((select id from pg_temp.charge((select a from ids))), 1, 'cash')$$),
          'FORBIDDEN', 'only admins mark charges paid');
select is(pg_temp.error_of($$select public.expire_overdue()$$), 'FORBIDDEN', 'only admins run expiry by hand');
select is(pg_temp.error_of($$select public.admin_setup_status()$$), 'FORBIDDEN', 'only admins see the setup status');
reset role;

-- ---------------------------------------------------------------- receipts (AC-07, EC-14)
set local role service_role;
select is(pg_temp.error_of($$select public.submit_payment_proof('$$ || pg_temp.token('pay.zzz') || $$',
            (select id from pg_temp.charge((select a from ids))), pg_temp.receipt())$$),
          'NOT_FOUND', 'an unknown status link is refused');
select is(pg_temp.error_of($$select public.submit_payment_proof('$$ || pg_temp.token('pay.a') || $$',
            (select id from pg_temp.charge((select c from ids))), pg_temp.receipt())$$),
          'NOT_FOUND', 'a link cannot send a receipt for another booking''s charge');
select is(pg_temp.error_of($$select public.submit_payment_proof('$$ || pg_temp.token('pay.a') || $$',
            (select id from pg_temp.charge((select a from ids))), 'receipts/../../secret.webp')$$),
          'VALIDATION', 'the stored path must be a receipt file name');
create temp table first_proof as
  select public.submit_payment_proof(pg_temp.token('pay.a'), (select id from pg_temp.charge((select a from ids))),
                                     'receipts/00000000-0000-4000-8000-0000000000a1.webp') r;
select is((select r ->> 'enquiry_status' from first_proof), 'payment_submitted',
          'a receipt moves Approved to Payment submitted');
select is((select r ->> 'charge_status' from first_proof), 'proof_uploaded', 'the charge waits for checking');
select is(public.submit_payment_proof(pg_temp.token('pay.a'), (select id from pg_temp.charge((select a from ids))),
            'receipts/00000000-0000-4000-8000-0000000000a2.webp') ->> 'old_path',
          'receipts/00000000-0000-4000-8000-0000000000a1.webp', 'a replaced receipt returns the old file to delete');
select lives_ok($$select public.submit_payment_proof('$$ || pg_temp.token('pay.a') || $$',
            (select id from pg_temp.charge((select a from ids))), pg_temp.receipt())$$,
          'the third receipt of the day is accepted');
select is(pg_temp.error_of($$select public.submit_payment_proof('$$ || pg_temp.token('pay.a') || $$',
            (select id from pg_temp.charge((select a from ids))), pg_temp.receipt())$$),
          'RATE_LIMITED', 'receipts are limited per status link per day');
reset role;
select is((select count(*)::int from private.charge_receipts
           where charge_id = (select id from pg_temp.charge((select a from ids)))), 1,
          'a charge keeps only its latest receipt');

-- ---------------------------------------------------------------- mark paid reserves (AC-07, EC-13, NT-29)
-- F is approved over A's time on theme one as if two admins raced: paying A first must block it.
create temp table race as select pg_temp.enquiry('pay.f', '00000000-0000-0000-0000-0000000005c1',
                                                  pg_temp.at(50, '13:30'), pg_temp.at(50, '14:30')) f;
grant select on race to authenticated;
update public.enquiries set status = 'approved', price_lines = quote -> 'lines', total = (quote ->> 'total')::int,
                            payment_deadline = now() + interval '1 day'
where id = (select f from race);

set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000005b1');
select is(pg_temp.error_of($$select public.mark_charge_paid((select id from pg_temp.charge((select a from ids))), 99, 'duitnow')$$),
          'STALE_VERSION', 'marking a changed charge is refused');
create temp table paid as
  select public.mark_charge_paid((select id from pg_temp.charge((select a from ids))),
                                 (select version from pg_temp.charge((select a from ids))), 'duitnow') r;
select is((select r ->> 'enquiry_status' from paid), 'reserved', 'paying the booking charge reserves it');
select is((select status::text from public.enquiries where id = (select b from ids)), 'slot_taken',
          'an overlapping pending enquiry becomes Slot taken');
select ok((select r -> 'slot_taken_ids' ? (select b::text from ids) from paid), 'the result names it');
select is((select method::text from pg_temp.charge((select a from ids))), 'duitnow', 'the method is recorded');
select ok((select reserved_at is not null from public.enquiries where id = (select a from ids)), 'reserved_at is set');
select is(pg_temp.error_of($$select public.mark_charge_paid((select id from pg_temp.charge((select a from ids))),
            (select version from pg_temp.charge((select a from ids))), 'cash')$$),
          'ALREADY_PAID', 'NT-29: a paid charge cannot be paid again');
select is(pg_temp.error_of($$select public.mark_charge_paid((select id from pg_temp.charge((select f from race))),
            (select version from pg_temp.charge((select f from race))), 'cash')$$),
          'SLOT_RESERVED', 'EC-13: the second overlapping payment is refused');
select is((select status::text from public.enquiries where id = (select f from race)), 'approved',
          'the refused booking keeps its state');
select public.mark_charge_paid((select id from pg_temp.charge((select g from ids))),
                               (select version from pg_temp.charge((select g from ids))), 'cash');
reset role;

-- ---------------------------------------------------------------- address release (AC-08)
set local role anon;
select is(public.enquiry_status(pg_temp.token('pay.a')) -> 'address' ->> 'text', 'Test Studio, 1 Jalan Ujian',
          'a Reserved booking shows the address');
select is(public.enquiry_status(pg_temp.token('pay.a')) -> 'payment', 'null'::jsonb,
          'nothing is offered for payment once everything is paid');
reset role;
update public.enquiries set starts_at = now() - interval '25 hours', ends_at = now() - interval '24 hours'
where id = (select g from ids);
set local role anon;
select ok(not public.enquiry_status(pg_temp.token('pay.g')) ? 'address',
          'the address is gone 24 hours after the booking ends');
reset role;
update public.enquiries set starts_at = now() - interval '25 hours', ends_at = now() - interval '23 hours'
where id = (select g from ids);
set local role anon;
select ok(public.enquiry_status(pg_temp.token('pay.g')) ? 'address', 'and still there just before');
reset role;

-- ---------------------------------------------------------------- extensions (AC-17)
create temp table later as select pg_temp.enquiry('pay.e', '00000000-0000-0000-0000-0000000005c1',
                                                   pg_temp.at(50, '14:30'), pg_temp.at(50, '15:30')) e;
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000005b1');
select is(pg_temp.error_of($$select public.extend_booking((select a from ids),
            (select version from public.enquiries where id = (select a from ids)), 45, 'adult')$$),
          'VALIDATION', 'extensions are whole half hours');
select is(pg_temp.error_of($$select public.extend_booking((select a from ids),
            (select version from public.enquiries where id = (select a from ids)), 60, 'adult')$$),
          'COLLISION', 'extra time over another enquiry is reported');
select is(pg_temp.error_of($$select public.extend_booking((select a from ids),
            (select version from public.enquiries where id = (select a from ids)), 720, 'adult', true)$$),
          'ONE_DAY', 'a booking cannot run past midnight');
select is((public.extend_booking((select a from ids),
            (select version from public.enquiries where id = (select a from ids)), 60, 'adult', true)
          ->> 'new_end')::timestamptz, pg_temp.at(50, '15:00'), 'the admin can override and the end moves');
select is((select amount from pg_temp.charge((select a from ids), 'extension')), 120,
          'the extension is charged at the extra-hour rate');
select is((select label from pg_temp.charge((select a from ids), 'extension')), '1 extra hour, adult rate',
          'the charge says what it is for');
select is((select status::text from public.enquiries where id = (select a from ids)), 'reserved',
          'the booking stays reserved while the extension is unpaid');
reset role;
update public.packages set adult_extra_hour = null where id = 'basic';
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000005b1');
select is(pg_temp.error_of($$select public.extend_booking((select a from ids),
            (select version from public.enquiries where id = (select a from ids)), 30, 'adult', true)$$),
          'NO_PRICE', 'no extension is charged at RM0 when the package has no extra-hour price');
reset role;
update public.packages set adult_extra_hour = 120 where id = 'basic';
set local role anon;
select is(public.enquiry_status(pg_temp.token('pay.a')) -> 'payment', '{"qr_path": null}'::jsonb,
          'the status page offers payment for the extension');
reset role;

-- ---------------------------------------------------------------- expiry (AC-09, EC-16)
update public.enquiries set payment_deadline = now() where id = (select c from ids);
set local role service_role;
select is(pg_temp.error_of($$select public.submit_payment_proof('$$ || pg_temp.token('pay.c') || $$',
            (select id from pg_temp.charge((select c from ids))), pg_temp.receipt())$$),
          'CHARGE_NOT_UNPAID', 'EC-14: a receipt at the deadline is refused even before the job runs');
reset role;
update public.enquiries set payment_deadline = now() + interval '1 minute' where id = (select d from ids);
select ok(public.expire_overdue() >= 1, 'the cron job (no signed-in user) expires overdue enquiries');
select is((select status::text from public.enquiries where id = (select c from ids)), 'expired',
          'EC-16: an enquiry expires exactly at its deadline');
select is((select status::text from public.enquiries where id = (select d from ids)), 'approved',
          'an enquiry before its deadline stays approved');
select is((select status::text from pg_temp.charge((select c from ids))), 'void', 'the expired charge is voided');
select is((public.health() ->> 'expiry_job_ran_at')::timestamptz, now(), 'the health check shows the job heartbeat');
set local role service_role;
select is(pg_temp.error_of($$select public.submit_payment_proof('$$ || pg_temp.token('pay.c') || $$',
            (select id from pg_temp.charge((select c from ids))), pg_temp.receipt())$$),
          'CHARGE_NOT_UNPAID', 'EC-14: no receipt is accepted after expiry');
reset role;

-- ---------------------------------------------------------------- setup status and cancellation
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-0000000005b1');
select is(public.admin_setup_status(), '{"payment_qr": false, "address": true}'::jsonb,
          'EC-04: admins see which setup is missing');
select is(pg_temp.error_of($$select public.cancel_enquiry((select a from ids),
            (select version from public.enquiries where id = (select a from ids)), ' ')$$),
          'REASON_REQUIRED', 'cancelling needs a reason');
select is(public.cancel_enquiry((select a from ids), (select version from public.enquiries where id = (select a from ids)),
            'Closed for repairs.') ->> 'status', 'cancelled', 'an admin cancels a reserved booking');
select is((select status::text from pg_temp.charge((select a from ids), 'extension')), 'void',
          'the unpaid extension is voided');
select is((select status::text from pg_temp.charge((select a from ids))), 'paid',
          'the paid booking charge stays paid (refunds happen outside the app)');
select is(pg_temp.error_of($$select public.cancel_enquiry((select a from ids),
            (select version from public.enquiries where id = (select a from ids)), 'Again')$$),
          'INVALID_STATE', 'a cancelled booking cannot be cancelled again');
reset role;
set local role anon;
select is(public.enquiry_status(pg_temp.token('pay.a')) ->> 'cancel_reason', 'Closed for repairs.',
          'the customer sees the reason');
select ok(not public.enquiry_status(pg_temp.token('pay.a')) ? 'address', 'a cancelled booking hides the address');
reset role;

-- ---------------------------------------------------------------- collision properties (TC-U-P1)
-- 60 random bookings, half of them reserved, on a theme with 15 minutes of setup and 30 of teardown.
insert into public.themes (id, slug, set_no, title, setup_buffer_minutes, teardown_buffer_minutes) values
  ('00000000-0000-0000-0000-0000000005c3', 'pgtap-pay-three', 93, 'Pay Three', 15, 30);
create temp table prop_bookings as
  select pg_temp.enquiry('prop.' || lpad(i::text, 3, '0'), '00000000-0000-0000-0000-0000000005c3', s, s + make_interval(mins => 30 * len)) id
  from (select i, pg_temp.at(60, '10:00') + make_interval(mins => 30 * floor(random() * 20)::int) s,
               2 + floor(random() * 6)::int len
        from generate_series(1, 60) i) r;
update public.enquiries set status = 'reserved', price_lines = quote -> 'lines', total = (quote ->> 'total')::int,
                            payment_deadline = now(), reserved_at = now()
where id in (select id from prop_bookings) and random() < 0.5;
create function pg_temp.collides(a uuid, b uuid) returns boolean language sql as $$
  select exists (select 1 from public.enquiries e,
                   private.check_collisions(array['00000000-0000-0000-0000-0000000005c3']::uuid[], e.starts_at, e.ends_at, e.id) c
                 where e.id = a and c.enquiry_id = b);
$$;
select is((select count(*)::int from prop_bookings x, prop_bookings y
           where x.id < y.id and pg_temp.collides(x.id, y.id) <> pg_temp.collides(y.id, x.id)), 0,
          'property: collisions are symmetric');

-- 500 random windows: the free ranges and the reserved time (buffers included) split each window exactly.
create temp table prop_windows as
  select w, private.free_ranges('00000000-0000-0000-0000-0000000005c3', lower(w), upper(w)) free,
         tstzmultirange(w) * coalesce((select range_agg(tstzrange(e.starts_at - interval '45 minutes',
                                                                   e.ends_at + interval '45 minutes'))
                                       from public.enquiries e where e.id in (select id from prop_bookings)
                                         and e.status = 'reserved'), '{}'::tstzmultirange) held
  from (select tstzrange(s, s + make_interval(mins => 30 * (1 + floor(random() * 16)::int))) w
        from (select pg_temp.at(60, '08:00') + make_interval(mins => 30 * floor(random() * 28)::int) s
              from generate_series(1, 500)) r) q;
select is((select count(*)::int from prop_windows where free + held <> tstzmultirange(w)), 0,
          'property: free and reserved time together cover the window');
select is((select count(*)::int from prop_windows where not isempty(free * held)), 0,
          'property: free and reserved time never overlap');
select ok((select count(*) from prop_windows where not isempty(free) and not isempty(held)) > 0,
          'the random windows include partly reserved ones');

select * from finish();
rollback;
