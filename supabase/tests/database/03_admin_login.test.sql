-- AC-13: emailed code, lockout after 5 wrong codes, trusted devices, password change revokes devices.
begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000001a1', 'login-admin@takastudio.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000001a2', 'login-visitor@takastudio.test', 'authenticated', 'authenticated');
insert into auth.sessions (id, user_id) values
  ('00000000-0000-0000-0000-0000000001b1', '00000000-0000-0000-0000-0000000001a1'),
  ('00000000-0000-0000-0000-0000000001b2', '00000000-0000-0000-0000-0000000001a1'),
  ('00000000-0000-0000-0000-0000000001b3', '00000000-0000-0000-0000-0000000001a2');
insert into public.admins (user_id, role, display_name) values
  ('00000000-0000-0000-0000-0000000001a1', 'admin', 'Login admin');

create function pg_temp.act_as(user_id uuid, session_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'session_id', session_id, 'role', 'authenticated')::text, true);
  select set_config('request.jwt.claim.sub', user_id::text, true);
$$;

-- ---------------------------------------------------------------- issuing codes (service role only)
select throws_ok(
  $$select public.admin_issue_login_code('00000000-0000-0000-0000-0000000001a2', '00000000-0000-0000-0000-0000000001b3')$$,
  '42501', 'NOT_ADMIN', 'no code for an account that is not an admin'
);
create temp table issued as
  select public.admin_issue_login_code('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b1') as r;
grant select on issued to authenticated;
select ok((select (r ->> 'code') ~ '^\d{6}$' from issued), 'the code is 6 digits');
select is((select r ->> 'email' from issued), 'login-admin@takastudio.test', 'the code goes to the admin''s email');
select isnt(
  (select code_hash from private.login_codes where user_id = '00000000-0000-0000-0000-0000000001a1'),
  (select r ->> 'code' from issued),
  'only a hash of the code is stored'
);

-- ---------------------------------------------------------------- verifying
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b2');
select is(
  public.verify_login_code((select r ->> 'code' from issued), false) ->> 'error',
  'NO_CODE',
  'a code only works for the session that asked for it'
);
select pg_temp.act_as('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b1');
select is(public.verify_login_code('000000x', false) ->> 'attempts_left', '4', 'a wrong code counts an attempt');
select is(public.is_admin(), false, 'a wrong code does not verify the session');
create temp table verified as
  select public.verify_login_code((select r ->> 'code' from issued), true, 'Pixel phone') as v;
select is((select v ->> 'ok' from verified), 'true', 'the right code verifies the session');
select is(public.is_admin(), true, 'the session is now verified');
reset role;
select is(
  (select count(*)::int from private.trusted_devices where user_id = '00000000-0000-0000-0000-0000000001a1'),
  1,
  'trust this device stores one device token (hashed)'
);

-- ---------------------------------------------------------------- trusted device skips the code
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b2');
select is(public.is_admin(), false, 'a new session starts unverified');
select is(public.verify_trusted_device((select v ->> 'device_token' from verified)), true,
  'the trusted-device token verifies a new session without a code');
select is(public.is_admin(), true, 'the new session is verified');
select throws_ok(
  $$select public.admin_issue_login_code('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b2')$$,
  '42501', null, 'signed-in users cannot issue codes themselves'
);
reset role;

-- ---------------------------------------------------------------- lockout after 5 wrong codes
select public.admin_issue_login_code('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b2');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b2');
select public.verify_login_code('bad', false) from generate_series(1, 4);
reset role;
-- Asking for a new code does not reset the count of wrong codes.
select public.admin_issue_login_code('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b2');
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b2');
select is(public.verify_login_code('bad', false) ->> 'error', 'LOCKED',
  'the fifth wrong code locks sign-in, even after asking for a new code');
reset role;
select throws_ok(
  $$select public.admin_issue_login_code('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b2')$$,
  'P0001', 'LOCKED', 'no new code while locked'
);

-- ---------------------------------------------------------------- trusted devices
set local role authenticated;
select pg_temp.act_as('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b2');
select is(public.verify_trusted_device('not-a-real-token'), false, 'an unknown device token does not verify');
reset role;
update auth.users set encrypted_password = 'changed' where id = '00000000-0000-0000-0000-0000000001a1';
select is(
  (select count(*)::int from private.trusted_devices where user_id = '00000000-0000-0000-0000-0000000001a1'),
  0,
  'changing the password revokes trusted devices'
);

set local role anon;
select throws_ok(
  $$select public.admin_issue_login_code('00000000-0000-0000-0000-0000000001a1', '00000000-0000-0000-0000-0000000001b1')$$,
  '42501', null, 'visitors cannot issue codes'
);
reset role;

select * from finish();
rollback;
