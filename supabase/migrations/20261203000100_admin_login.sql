-- Admin sign-in, step 2 (AC-13): a 6-digit code emailed after the password, 5 wrong codes lock sign-in
-- for 15 minutes, and "trust this device" skips the code for 30 days. Codes and device tokens are stored
-- only as SHA-256 hashes.

-- Counts one hit in a fixed time window; true while the bucket is within its limit.
create or replace function private.hit_rate_limit(p_bucket text, p_limit integer, p_window interval)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  hits_now integer;
begin
  insert into private.rate_limits (bucket, window_start, hits)
  values (p_bucket, date_bin(p_window, now(), timestamptz '2000-01-01'), 1)
  on conflict (bucket, window_start) do update set hits = private.rate_limits.hits + 1
  returning hits into hits_now;
  return hits_now <= p_limit;
end;
$$;

create or replace function private.sha256_hex(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(p_value, 'sha256'), 'hex');
$$;

-- Called only by the login-code Edge Function (service role), which emails the returned code.
create or replace function public.admin_issue_login_code(p_user_id uuid, p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  random_bytes bytea := extensions.gen_random_bytes(4);
  new_code text;
  user_email text;
begin
  if not exists (select 1 from public.admins where user_id = p_user_id) then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.sessions where id = p_session_id and user_id = p_user_id) then
    raise exception 'NO_SESSION' using errcode = '42501';
  end if;
  if exists (select 1 from private.login_codes where user_id = p_user_id and locked_until > now()) then
    raise exception 'LOCKED' using errcode = 'P0001';
  end if;
  if not private.hit_rate_limit('login-code:' || p_user_id, 5, interval '1 hour') then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;

  new_code := lpad((
    ((get_byte(random_bytes, 0)::bigint << 24) | (get_byte(random_bytes, 1) << 16)
      | (get_byte(random_bytes, 2) << 8) | get_byte(random_bytes, 3)) % 1000000
  )::text, 6, '0');
  select email into user_email from auth.users where id = p_user_id;

  insert into private.login_codes (user_id, session_id, code_hash, expires_at, failed_attempts, locked_until, created_at)
  values (p_user_id, p_session_id, private.sha256_hex(new_code || ':' || p_user_id), now() + interval '10 minutes', 0, null, now())
  -- A new code keeps the wrong-code count, so asking for codes again cannot dodge the lockout (F7).
  -- The count starts again only once a lock has run out.
  on conflict (user_id) do update
  set session_id = excluded.session_id,
      code_hash = excluded.code_hash,
      expires_at = excluded.expires_at,
      failed_attempts = case when private.login_codes.locked_until <= now() then 0
                             else private.login_codes.failed_attempts end,
      locked_until = case when private.login_codes.locked_until <= now() then null
                          else private.login_codes.locked_until end,
      created_at = now();

  return jsonb_build_object('email', user_email, 'code', new_code);
end;
$$;

-- Checks the code for the caller's current session. Returns { ok, error?, attempts_left?, device_token? }
-- instead of raising, so a wrong attempt is still counted (an exception would roll the count back).
create or replace function public.verify_login_code(p_code text, p_remember boolean, p_device_label text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  pending private.login_codes;
  attempts smallint;
  device_token text;
begin
  if caller is null or session is null or not exists (select 1 from public.admins where user_id = caller) then
    return jsonb_build_object('ok', false, 'error', 'NOT_ADMIN');
  end if;
  select * into pending from private.login_codes where user_id = caller for update;
  if not found or pending.session_id <> session then
    return jsonb_build_object('ok', false, 'error', 'NO_CODE');
  end if;
  if pending.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'LOCKED', 'locked_until', pending.locked_until);
  end if;
  if pending.expires_at < now() then
    return jsonb_build_object('ok', false, 'error', 'CODE_EXPIRED');
  end if;
  if pending.code_hash <> private.sha256_hex(coalesce(p_code, '') || ':' || caller) then
    attempts := pending.failed_attempts + 1;
    update private.login_codes
    set failed_attempts = attempts,
        locked_until = case when attempts >= 5 then now() + interval '15 minutes' end
    where user_id = caller;
    if attempts >= 5 then
      return jsonb_build_object('ok', false, 'error', 'LOCKED', 'locked_until', now() + interval '15 minutes');
    end if;
    return jsonb_build_object('ok', false, 'error', 'WRONG_CODE', 'attempts_left', 5 - attempts);
  end if;

  delete from private.login_codes where user_id = caller;
  insert into private.verified_sessions (session_id, user_id) values (session, caller)
  on conflict (session_id) do nothing;
  if p_remember then
    device_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into private.trusted_devices (user_id, token_hash, label, expires_at)
    values (caller, private.sha256_hex(device_token), left(coalesce(nullif(p_device_label, ''), 'Device'), 60),
            now() + interval '30 days');
  end if;
  return jsonb_build_object('ok', true, 'device_token', device_token);
end;
$$;

-- A trusted device (30 days) verifies the caller's new session without a code.
create or replace function public.verify_trusted_device(p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  session uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if caller is null or session is null or p_token is null
     or not exists (select 1 from public.admins where user_id = caller) then
    return false;
  end if;
  update private.trusted_devices
  set last_used_at = now()
  where user_id = caller and token_hash = private.sha256_hex(p_token) and expires_at > now();
  if not found then
    return false;
  end if;
  insert into private.verified_sessions (session_id, user_id) values (session, caller)
  on conflict (session_id) do nothing;
  return true;
end;
$$;

revoke all on function public.admin_issue_login_code(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_issue_login_code(uuid, uuid) to service_role;
revoke all on function public.verify_login_code(text, boolean, text), public.verify_trusted_device(text)
  from public, anon, authenticated;
grant execute on function public.verify_login_code(text, boolean, text), public.verify_trusted_device(text)
  to authenticated;
