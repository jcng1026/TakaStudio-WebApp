-- Phase 1: packages, themes, photos, price overrides, promotions, admins, audit log, media storage.
-- Money is whole ringgit (integer). Dates are studio dates (Asia/Kuala_Lumpur); times are timestamptz.

create extension if not exists pgcrypto with schema extensions;

-- Private schema: not exposed through the API. Only security-definer functions in public reach it;
-- Edge Functions call those functions (some are granted to service_role only).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------- helpers

create or replace function public.studio_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Kuala_Lumpur')::date;
$$;

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end;
$$;

-- ---------------------------------------------------------------- admins and sign-in state

create type public.admin_role as enum ('owner', 'admin');

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.admin_role not null default 'admin',
  display_name text not null check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

-- One row per signed-in session that has passed the emailed code (or a trusted-device check).
-- Deleting the auth session (sign-out, revoke) removes it through the foreign key.
create table private.verified_sessions (
  session_id uuid primary key references auth.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  verified_at timestamptz not null default now()
);

create table private.login_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  session_id uuid not null,
  code_hash text not null,
  expires_at timestamptz not null,
  failed_attempts smallint not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create table private.trusted_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,
  label text not null default 'Device',
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  expires_at timestamptz not null
);

-- Counters for rate limits (per user / per IP / per endpoint), written by Edge Functions.
create table private.rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (bucket, window_start)
);

-- Changing an admin's password revokes their trusted devices (AC-13).
create or replace function private.revoke_devices_on_password_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    delete from private.trusted_devices where user_id = new.id;
  end if;
  return new;
end;
$$;

create trigger revoke_devices_on_password_change
after update of encrypted_password on auth.users
for each row execute function private.revoke_devices_on_password_change();

-- True only for an admin whose current session passed the emailed-code step.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admins a
    join private.verified_sessions v on v.user_id = a.user_id
    where a.user_id = auth.uid()
      and v.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
  );
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
     and exists (select 1 from public.admins where user_id = auth.uid() and role = 'owner');
$$;

-- What the signed-in user may see about their own admin status (before and after the code step).
create or replace function public.my_admin_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'is_admin_account', exists (select 1 from public.admins where user_id = auth.uid()),
    'role', (select role from public.admins where user_id = auth.uid()),
    'display_name', (select display_name from public.admins where user_id = auth.uid()),
    'verified', public.is_admin()
  );
$$;

revoke all on function public.is_admin(), public.is_owner(), public.my_admin_status()
  from public, anon, authenticated;
grant execute on function public.is_admin(), public.is_owner() to anon, authenticated;
grant execute on function public.my_admin_status() to authenticated;
grant execute on function public.studio_today() to anon, authenticated;

create policy "admins see themselves; the owner sees everyone"
on public.admins for select to authenticated
using (user_id = auth.uid() or public.is_owner());

-- ---------------------------------------------------------------- audit log (AC-15)

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  action text not null,
  table_name text not null,
  row_id text,
  before jsonb,
  after jsonb
);
alter table public.audit_log enable row level security;

create policy "only the owner reads the audit log"
on public.audit_log for select to authenticated
using (public.is_owner());

create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.audit_log (actor, action, table_name, row_id, before, after)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(changed ->> 'id', changed ->> 'user_id', changed ->> 'theme_id'),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

create trigger admins_audit after insert or update or delete on public.admins
for each row execute function private.audit_row();

-- ---------------------------------------------------------------- packages (spec 1.5.3, read-only for now)

create table public.packages (
  id text primary key check (id ~ '^[a-z]+$'),
  name text not null,
  included_people smallint not null check (included_people > 0),
  theme_count smallint check (theme_count > 0), -- null = all themes
  duration_hours smallint check (duration_hours > 0), -- null = booked by the hour
  adult_price integer not null check (adult_price >= 0),
  student_price integer not null check (student_price >= 0),
  adult_extra_hour integer check (adult_extra_hour >= 0),
  student_extra_hour integer check (student_extra_hour >= 0),
  extra_person_price integer not null default 50 check (extra_person_price >= 0),
  sort_order smallint not null
);
alter table public.packages enable row level security;

create policy "anyone reads packages" on public.packages for select to anon, authenticated using (true);

insert into public.packages
  (id, name, included_people, theme_count, duration_hours, adult_price, student_price, adult_extra_hour, student_extra_hour, sort_order)
values
  ('basic', 'Basic', 4, 1, null, 170, 120, 120, 70, 1),
  ('small', 'Small Group', 6, 2, 3, 328, 208, 120, 70, 2),
  ('medium', 'Medium Group', 9, 3, 5, 520, 320, 120, 70, 3),
  ('full', 'Full Studio', 12, null, 7, 712, 432, 120, 70, 4);

-- ---------------------------------------------------------------- themes

create table public.themes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  set_no smallint not null unique check (set_no between 1 and 99),
  title text not null check (char_length(title) between 1 and 80),
  description text not null default '' check (char_length(description) <= 2000),
  props text[] not null default '{}' check (cardinality(props) <= 30),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  available_from date,
  available_to date,
  setup_buffer_minutes smallint not null default 0 check (setup_buffer_minutes between 0 and 120),
  teardown_buffer_minutes smallint not null default 0 check (teardown_buffer_minutes between 0 and 120),
  is_disabled boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  check (available_from is null or available_to is null or available_from <= available_to)
);
alter table public.themes enable row level security;

create trigger themes_touch before update on public.themes
for each row execute function private.touch_updated_at();
create trigger themes_audit after insert or update or delete on public.themes
for each row execute function private.audit_row();

-- Lifecycle (spec 1.5.5): deleted > disabled > upcoming > expired > active. 'limited' is an Active theme
-- with an end date (shown as "Limited time").
-- Exposed as a computed column: select=*,status
create or replace function public.status(t public.themes)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when t.deleted_at is not null then 'deleted'
    when t.is_disabled then 'disabled'
    when t.available_from is not null and t.available_from > public.studio_today() then 'upcoming'
    when t.available_to is not null and t.available_to < public.studio_today() then 'expired'
    when t.available_to is not null then 'limited'
    else 'active'
  end;
$$;
grant execute on function public.status(public.themes) to anon, authenticated;

create policy "visitors see listed themes; admins see all"
on public.themes for select to anon, authenticated
using ((deleted_at is null and not is_disabled) or public.is_admin());
create policy "admins add themes" on public.themes for insert to authenticated
with check (public.is_admin());
create policy "admins edit themes" on public.themes for update to authenticated
using (public.is_admin()) with check (public.is_admin());
-- Hard delete has no table policy: it goes through public.delete_theme() so an Admin gets a clear
-- OWNER_ONLY error (AC-14). From Phase 2 a foreign key from bookings makes it fail with HAS_BOOKINGS.

create table public.theme_photos (
  id uuid primary key default gen_random_uuid(),
  theme_id uuid not null references public.themes (id) on delete cascade,
  storage_path text not null unique check (storage_path ~ '^themes/[0-9a-f-]+/[0-9a-f-]+\.webp$'),
  position smallint not null check (position between 0 and 9), -- 0 is the cover
  focal_point text not null default '50% 50%' check (focal_point ~ '^\d{1,3}% \d{1,3}%$'),
  alt text not null default '' check (char_length(alt) <= 200),
  width integer check (width > 0),
  height integer check (height > 0),
  created_at timestamptz not null default now(),
  unique (theme_id, position) deferrable initially deferred
);
alter table public.theme_photos enable row level security;

create trigger theme_photos_audit after insert or update or delete on public.theme_photos
for each row execute function private.audit_row();

create policy "photos follow their theme's visibility"
on public.theme_photos for select to anon, authenticated
using (exists (select 1 from public.themes t where t.id = theme_id));
create policy "admins add photos" on public.theme_photos for insert to authenticated
with check (public.is_admin());
create policy "admins edit photos" on public.theme_photos for update to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy "admins remove photos" on public.theme_photos for delete to authenticated
using (public.is_admin());

create table public.theme_price_overrides (
  theme_id uuid not null references public.themes (id) on delete cascade,
  package_id text not null references public.packages (id),
  adult_price integer not null check (adult_price >= 0),
  student_price integer not null check (student_price >= 0),
  adult_extra_hour integer check (adult_extra_hour >= 0),
  student_extra_hour integer check (student_extra_hour >= 0),
  primary key (theme_id, package_id)
);
alter table public.theme_price_overrides enable row level security;

create trigger theme_price_overrides_audit after insert or update or delete on public.theme_price_overrides
for each row execute function private.audit_row();

create policy "overrides follow their theme's visibility"
on public.theme_price_overrides for select to anon, authenticated
using (exists (select 1 from public.themes t where t.id = theme_id));
create policy "admins add overrides" on public.theme_price_overrides for insert to authenticated
with check (public.is_admin());
create policy "admins edit overrides" on public.theme_price_overrides for update to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy "admins remove overrides" on public.theme_price_overrides for delete to authenticated
using (public.is_admin());

-- ---------------------------------------------------------------- promotions (home page posters)

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 600),
  fine_print text not null default '' check (char_length(fine_print) <= 300),
  when_label text not null default '' check (char_length(when_label) <= 40),
  poster_path text check (poster_path ~ '^promotions/[0-9a-f-]+\.webp$'),
  button_label text not null default '' check (char_length(button_label) <= 40),
  -- Site paths (e.g. /themes/cyberpunk or /#packages) or https links. Never javascript:, data: or
  -- protocol-relative //host links.
  button_link text not null default '' check (
    button_link = ''
    or button_link ~ '^(/([A-Za-z0-9_-][A-Za-z0-9/_-]*)?(#[A-Za-z0-9_-]+)?|https://[^\s]+)$'
  ),
  show_from date,
  show_until date,
  sort_order smallint not null default 0,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  check (show_from is null or show_until is null or show_from <= show_until)
);
alter table public.promotions enable row level security;

create trigger promotions_touch before update on public.promotions
for each row execute function private.touch_updated_at();
create trigger promotions_audit after insert or update or delete on public.promotions
for each row execute function private.audit_row();

-- The one definition of a running promotion; the public page filters on it (select=...,is_running).
create or replace function public.is_running(p public.promotions)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p.is_enabled
     and (p.show_from is null or p.show_from <= public.studio_today())
     and (p.show_until is null or p.show_until >= public.studio_today());
$$;
grant execute on function public.is_running(public.promotions) to anon, authenticated;

create policy "visitors see running promotions; admins see all"
on public.promotions for select to anon, authenticated
using (public.is_running(promotions) or public.is_admin());
create policy "admins add promotions" on public.promotions for insert to authenticated
with check (public.is_admin());
create policy "admins edit promotions" on public.promotions for update to authenticated
using (public.is_admin()) with check (public.is_admin());
create policy "admins remove promotions" on public.promotions for delete to authenticated
using (public.is_admin());

-- ---------------------------------------------------------------- media storage (public reads, admin writes)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 2097152, array['image/webp', 'image/png'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "admins upload media" on storage.objects for insert to authenticated
with check (bucket_id = 'media' and public.is_admin());
create policy "admins replace media" on storage.objects for update to authenticated
using (bucket_id = 'media' and public.is_admin());
create policy "admins delete media" on storage.objects for delete to authenticated
using (bucket_id = 'media' and public.is_admin());

-- ---------------------------------------------------------------- pricing and run length (computed columns)

-- The one place a theme's package prices are worked out (spec 1.5.3): the package price unless the theme
-- has its own price for that package; an override without extra-hour prices keeps the package's.
-- Exposed as a computed column: select=...,prices
create or replace function public.prices(t public.themes)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'package_id', p.id,
      'name', p.name,
      'included_people', p.included_people,
      'theme_count', p.theme_count,
      'duration_hours', p.duration_hours,
      'adult', coalesce(o.adult_price, p.adult_price),
      'student', coalesce(o.student_price, p.student_price),
      'adult_extra_hour', coalesce(o.adult_extra_hour, p.adult_extra_hour),
      'student_extra_hour', coalesce(o.student_extra_hour, p.student_extra_hour),
      'extra_person_price', p.extra_person_price,
      'is_override', o.theme_id is not null
    ) order by p.sort_order), '[]'::jsonb)
  from public.packages p
  left join public.theme_price_overrides o on o.package_id = p.id and o.theme_id = t.id;
$$;

-- Days left in a running limited-time theme, counting the last day (null otherwise).
create or replace function public.days_left(t public.themes)
returns integer
language sql
stable
set search_path = ''
as $$
  select case when public.status(t) = 'limited' then t.available_to - public.studio_today() + 1 end;
$$;

-- Length of a limited run in days, counting both ends (null when open-ended).
create or replace function public.run_length_days(t public.themes)
returns integer
language sql
stable
set search_path = ''
as $$
  select case when t.available_from is not null and t.available_to is not null
              then t.available_to - t.available_from + 1 end;
$$;

grant execute on function public.prices(public.themes), public.days_left(public.themes),
  public.run_length_days(public.themes) to anon, authenticated;

-- ---------------------------------------------------------------- hard delete (Owner only, AC-14, AC-16)

-- Returns the storage paths of the deleted theme's photos so the app can remove the files.
create or replace function public.delete_theme(p_theme_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  paths text[];
begin
  if not public.is_owner() then
    raise exception 'OWNER_ONLY' using errcode = '42501', hint = 'Only the Owner can delete a theme permanently.';
  end if;
  select coalesce(array_agg(storage_path), '{}') into paths from public.theme_photos where theme_id = p_theme_id;
  delete from public.themes where id = p_theme_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  return paths;
exception
  when foreign_key_violation then
    raise exception 'HAS_BOOKINGS' using errcode = '23503', hint = 'Themes with bookings cannot be deleted.';
end;
$$;
revoke all on function public.delete_theme(uuid) from public, anon, authenticated;
grant execute on function public.delete_theme(uuid) to authenticated;

-- ---------------------------------------------------------------- admin theme writes (one transaction each)
-- security invoker: row-level security still decides who may write (verified admins only).

-- Saves a theme's details and its own prices together, only if nobody saved since p_version was loaded.
create or replace function public.save_theme(p_theme_id uuid, p_version integer, p_theme jsonb, p_prices jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_version integer;
begin
  update public.themes t
  set title = r.title,
      slug = r.slug,
      set_no = r.set_no,
      description = r.description,
      props = r.props,
      tags = r.tags,
      available_from = r.available_from,
      available_to = r.available_to,
      setup_buffer_minutes = r.setup_buffer_minutes,
      teardown_buffer_minutes = r.teardown_buffer_minutes
  from jsonb_populate_record(null::public.themes, p_theme) r
  where t.id = p_theme_id and t.version = p_version
  returning t.version into new_version;
  if new_version is null then
    if exists (select 1 from public.themes where id = p_theme_id) then
      raise exception 'STALE_VERSION' using errcode = 'P0001', hint = 'Someone else changed this theme.';
    end if;
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;

  delete from public.theme_price_overrides where theme_id = p_theme_id;
  insert into public.theme_price_overrides
    (theme_id, package_id, adult_price, student_price, adult_extra_hour, student_extra_hour)
  select p_theme_id, o.package_id, o.adult_price, o.student_price, o.adult_extra_hour, o.student_extra_hour
  from jsonb_to_recordset(coalesce(p_prices, '[]'::jsonb))
    as o(package_id text, adult_price integer, student_price integer, adult_extra_hour integer, student_extra_hour integer);
  return new_version;
end;
$$;

-- Puts a theme's photos in the given order (the first is the cover). Positions are unique only at
-- commit, so swapping inside this one transaction is safe.
create or replace function public.reorder_theme_photos(p_theme_id uuid, p_photo_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select count(*) from public.theme_photos where theme_id = p_theme_id) <> cardinality(p_photo_ids) then
    raise exception 'PHOTOS_CHANGED' using errcode = 'P0001', hint = 'The photos changed. Reload and try again.';
  end if;
  update public.theme_photos p
  set position = o.idx - 1
  from unnest(p_photo_ids) with ordinality as o(id, idx)
  where p.id = o.id and p.theme_id = p_theme_id and p.position <> o.idx - 1;
end;
$$;

-- Removes one photo and closes the gap in the order. Returns the file path for the app to delete.
create or replace function public.remove_theme_photo(p_photo_id uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  removed public.theme_photos;
begin
  delete from public.theme_photos where id = p_photo_id returning * into removed;
  if removed.id is null then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  update public.theme_photos set position = position - 1
  where theme_id = removed.theme_id and position > removed.position;
  return removed.storage_path;
end;
$$;

revoke all on function public.save_theme(uuid, integer, jsonb, jsonb), public.reorder_theme_photos(uuid, uuid[]),
  public.remove_theme_photo(uuid) from public, anon, authenticated;
grant execute on function public.save_theme(uuid, integer, jsonb, jsonb), public.reorder_theme_photos(uuid, uuid[]),
  public.remove_theme_photo(uuid) to authenticated;

-- ---------------------------------------------------------------- promotions admin helpers

-- For the admin list: 'showing', 'scheduled', 'ended' or 'off' (select=...,display_state).
create or replace function public.display_state(p public.promotions)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when not p.is_enabled then 'off'
    when public.is_running(p) then 'showing'
    when p.show_from is not null and p.show_from > public.studio_today() then 'scheduled'
    else 'ended'
  end;
$$;
revoke all on function public.display_state(public.promotions) from public, anon, authenticated;
grant execute on function public.display_state(public.promotions) to authenticated;

-- Puts promotions in the given order in one transaction (row-level security: verified admins only).
create or replace function public.reorder_promotions(p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.promotions p
  set sort_order = o.idx
  from unnest(p_ids) with ordinality as o(id, idx)
  where p.id = o.id and p.sort_order <> o.idx;
$$;
revoke all on function public.reorder_promotions(uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_promotions(uuid[]) to authenticated;
