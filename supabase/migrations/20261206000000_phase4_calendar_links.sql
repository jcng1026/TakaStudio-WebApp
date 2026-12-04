-- Phase 4: calendar, time blocks, direct enquiry and reservation links (spec 1.5.5, 2.2 AC-02, AC-11, AC-12,
-- 2.3). One file on purpose: production applies the whole phase in one transaction or none of it.
--
-- Who reads what (AC-02, AC-23):
--   * get_availability() is the only calendar read for visitors: theme, start, end and kind (enquired or
--     reserved). No names, handles or enquiry ids (TC-U-09). Time blocks show as reserved.
--   * Admins read time_blocks and direct_links through row-level security; all writes go through functions.
--   * A direct link's token is the only way in for a customer: direct_link() returns its pre-filled fields,
--     and the enquiry-submit Edge Function sends it with the form (submit_enquiry marks it used in the same
--     transaction that creates the booking, so a link works once, F16). Only its SHA-256 hash is stored, so the
--     table, its audit entries and the rate-limit keys never hold a working link (2.5.8).

-- ---------------------------------------------------------------- settings

alter table public.studio_settings
  add column enquiry_link_hours smallint not null default 168 check (enquiry_link_hours between 1 and 720),
  add column reservation_link_hours smallint not null default 48 check (reservation_link_hours between 1 and 720);

-- Direct enquiry links can bypass the participant rules (spec 1.5.5), so a single person is allowed.
alter table public.enquiries drop constraint enquiries_people_check;
alter table public.enquiries add constraint enquiries_people_check check (people between 1 and 60);

-- Messages that go with a new link. Placeholders: {theme} {date} {time} {total} {expires} {link}.
alter table public.message_templates drop constraint message_templates_key_check;
alter table public.message_templates
  add constraint message_templates_key_check check (key in ('received', 'approved', 'rejected', 'reserved', 'cancelled',
                                                            'enquiry_link', 'reservation_link'));
insert into public.message_templates (key, label, body) values
('enquiry_link', 'Enquiry link', 'Hi! Here is your enquiry for {theme} on {date}, {time}, already filled in. Check it, change anything you like and send it: {link} (the link works once, until {expires})'),
('reservation_link', 'Reservation link', 'Hi! {theme} on {date}, {time} is ready for you at RM{total}. Fill in your details here and it''s reserved for you: {link} The time is only yours once you send the form, and the link works once, until {expires}.');

-- ---------------------------------------------------------------- time blocks (spec 1.5.5 "Phase 4 implementation decisions")

-- Time an admin takes out on one or more themes (maintenance, a private shoot). Shows publicly as Reserved.
create table public.time_blocks (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text not null default '' check (char_length(note) <= 200),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
alter table public.time_blocks enable row level security;
create index time_blocks_time_idx on public.time_blocks (starts_at, ends_at);

create table public.time_block_themes (
  block_id uuid not null references public.time_blocks (id) on delete cascade,
  theme_id uuid not null references public.themes (id) on delete cascade,
  primary key (block_id, theme_id)
);
alter table public.time_block_themes enable row level security;
create index time_block_themes_theme_idx on public.time_block_themes (theme_id);

create trigger time_blocks_audit after insert or update or delete on public.time_blocks
for each row execute function private.audit_row();
create trigger time_block_themes_audit after insert or update or delete on public.time_block_themes
for each row execute function private.audit_row();

create policy "admins read time blocks" on public.time_blocks for select to authenticated using (public.is_admin());
create policy "admins read time block themes" on public.time_block_themes
for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------- collisions now include time blocks

-- Bookings that hold time on these themes, and time blocks, colliding with [p_start, p_end), buffers included
-- (spec 2.3 check_collisions). A block comes back as kind 'reserved' with no enquiry and its block_id.
drop function private.check_collisions(uuid[], timestamptz, timestamptz, uuid);
create function private.check_collisions(
  p_theme_ids uuid[], p_start timestamptz, p_end timestamptz, p_exclude uuid default null)
returns table (theme_id uuid, enquiry_id uuid, status public.enquiry_status, kind text,
               starts_at timestamptz, ends_at timestamptz, block_id uuid)
language sql
stable
set search_path = ''
as $$
  select et.theme_id, e.id, e.status, private.hold_kind(e.status), e.starts_at, e.ends_at, null::uuid
  from public.enquiry_themes et
  join public.enquiries e on e.id = et.enquiry_id
  where et.theme_id = any(p_theme_ids)
    and private.hold_kind(e.status) is not null
    and e.id is distinct from p_exclude
    and e.starts_at - private.theme_gap(et.theme_id) < p_end
    and p_start < e.ends_at + private.theme_gap(et.theme_id)
  union all
  select bt.theme_id, null, null, 'reserved', b.starts_at, b.ends_at, b.id
  from public.time_block_themes bt
  join public.time_blocks b on b.id = bt.block_id
  where bt.theme_id = any(p_theme_ids)
    and b.starts_at - private.theme_gap(bt.theme_id) < p_end
    and p_start < b.ends_at + private.theme_gap(bt.theme_id);
$$;

-- Why a block's time is not allowed, or null: a 30-minute grid on one studio day.
create or replace function private.block_time_error(p_start timestamptz, p_end timestamptz)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_start is null or p_end is null then 'TIME_MISSING'
    when extract(second from p_start) <> 0 or extract(second from p_end) <> 0
         or extract(minute from p_start at time zone 'Asia/Kuala_Lumpur') not in (0, 30)
         or extract(minute from p_end at time zone 'Asia/Kuala_Lumpur') not in (0, 30) then 'TIME_GRID'
    when p_end <= p_start then 'TOO_SHORT'
    when (p_start at time zone 'Asia/Kuala_Lumpur')::date
         <> ((p_end - interval '1 microsecond') at time zone 'Asia/Kuala_Lumpur')::date then 'ONE_DAY'
  end;
$$;

-- Blocks time on themes (spec 2.3 create_time_block). Refused when any of it is already reserved or blocked.
create or replace function public.create_time_block(p_theme_ids uuid[], p_start timestamptz, p_end timestamptz,
                                                    p_note text default '')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  ids uuid[];
  problem text := private.block_time_error(p_start, p_end);
  new_id uuid;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select coalesce(array_agg(distinct t.id), '{}') into ids
  from public.themes t where t.id = any(coalesce(p_theme_ids, '{}')) and t.deleted_at is null;
  if problem is not null or cardinality(ids) = 0
     or cardinality(ids) <> cardinality(array(select distinct unnest(p_theme_ids)))
     or char_length(coalesce(p_note, '')) > 200 then
    raise exception 'VALIDATION' using errcode = 'P0001', detail = coalesce(problem, 'THEMES');
  end if;

  perform private.lock_themes(ids);
  if exists (select 1 from private.check_collisions(ids, p_start, p_end) c where c.kind = 'reserved') then
    raise exception 'SLOT_RESERVED' using errcode = 'P0001';
  end if;

  insert into public.time_blocks (starts_at, ends_at, note, created_by)
  values (p_start, p_end, trim(coalesce(p_note, '')), auth.uid())
  returning id into new_id;
  insert into public.time_block_themes (block_id, theme_id) select new_id, unnest(ids);
  return jsonb_build_object('block_id', new_id);
end;
$$;

create or replace function public.delete_time_block(p_block_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from public.time_blocks where id = p_block_id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('deleted', true);
end;
$$;

-- ---------------------------------------------------------------- public calendar (AC-02, TC-U-09)

-- Taken time on listed themes between p_from and p_to: theme, start, end and kind only. Done, No-show and
-- closed enquiries are not included (hold_kind). Null themes means every listed theme. At most 62 days.
-- Each range is widened by the theme's setup and teardown buffers, so the free time visitors see is exactly
-- the time check_collisions allows.
create or replace function public.get_availability(p_theme_ids uuid[], p_from timestamptz, p_to timestamptz)
returns table (theme_id uuid, starts_at timestamptz, ends_at timestamptz, kind text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '62 days'
     or cardinality(p_theme_ids) > 50 then
    raise exception 'VALIDATION' using errcode = 'P0001';
  end if;
  return query
  select distinct c.theme_id, c.starts_at - private.theme_gap(c.theme_id), c.ends_at + private.theme_gap(c.theme_id),
                  c.kind
  from private.check_collisions(
         array(select t.id from public.themes t
               where t.deleted_at is null and not t.is_disabled
                 and (p_theme_ids is null or t.id = any(p_theme_ids))),
         p_from, p_to) c
  order by 1, 2, 3, 4;
end;
$$;

-- ---------------------------------------------------------------- direct links (AC-11, AC-12, F16)

create type public.direct_link_kind as enum ('enquiry', 'reservation');

-- An enquiry link opens the form filled in and editable; a reservation link fixes package, themes, time and
-- price and reserves the time when the customer sends it (spec 1.5.5). Both work once and expire.
create table public.direct_links (
  id uuid primary key default gen_random_uuid(),
  kind public.direct_link_kind not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  package_id text not null references public.packages (id),
  theme_ids uuid[] not null check (cardinality(theme_ids) between 1 and 30),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  ig_handle text check (ig_handle ~ '^[a-z0-9._]{1,30}$'),
  special_request text not null default '' check (char_length(special_request) <= 1000),
  total integer check (total between 0 and 1000000),
  bypass_participant_limit boolean not null default false,
  expires_at timestamptz not null,
  opened_at timestamptz,
  used_at timestamptz,
  enquiry_id uuid references public.enquiries (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check ((kind = 'reservation') = (total is not null))
);
alter table public.direct_links enable row level security;
create index direct_links_time_idx on public.direct_links (starts_at, ends_at) where used_at is null;

create trigger direct_links_audit after insert or update or delete on public.direct_links
for each row execute function private.audit_row();

create policy "admins read direct links" on public.direct_links for select to authenticated using (public.is_admin());

-- The stored form of a link token: its SHA-256 hash in hex. The token itself is shown once, when it is made.
create or replace function private.link_token_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(pg_catalog.sha256(pg_catalog.convert_to(p_token, 'UTF8')), 'hex');
$$;

-- Creates a link (spec 2.3 create_direct_link). Refused for reserved time (NT-22); another open link for
-- overlapping time on a shared theme is reported as OPEN_LINK_EXISTS unless the admin overrides it. Full Studio
-- links take every theme that is open and free for the whole time. Expiry defaults to the studio settings.
create or replace function public.create_direct_link(
  p_kind public.direct_link_kind, p_package_id text, p_theme_ids uuid[], p_start timestamptz, p_end timestamptz,
  p_ig_handle text default null, p_special_request text default '', p_total integer default null,
  p_bypass_participant_limit boolean default false, p_expires_at timestamptz default null,
  p_override boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  settings public.studio_settings;
  pkg public.packages;
  day date := (p_start at time zone 'Asia/Kuala_Lumpur')::date;
  ids uuid[];
  tid uuid;
  handle text := nullif(lower(regexp_replace(trim(coalesce(p_ig_handle, '')), '^@', '')), '');
  expires timestamptz;
  problem text;
  open_links integer;
  new_token text := private.new_status_token();
  new_id uuid;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into settings from public.studio_settings;
  select * into pkg from public.packages where id = p_package_id;
  if p_kind is null or not found then raise exception 'VALIDATION' using errcode = 'P0001', detail = 'PACKAGE'; end if;
  problem := private.time_error(pkg.id, p_start, p_end);
  if problem is not null then raise exception 'VALIDATION' using errcode = 'P0001', detail = problem; end if;
  if handle is not null and handle !~ '^[a-z0-9._]{1,30}$' then
    raise exception 'VALIDATION' using errcode = 'P0001', detail = 'HANDLE';
  end if;
  if char_length(coalesce(p_special_request, '')) > 1000 then
    raise exception 'VALIDATION' using errcode = 'P0001', detail = 'SPECIAL_REQUEST';
  end if;
  if (p_kind = 'reservation') <> (p_total is not null) or p_total not between 0 and 1000000 then
    raise exception 'VALIDATION' using errcode = 'P0001', detail = 'TOTAL';
  end if;
  expires := coalesce(p_expires_at, now() + make_interval(hours => case p_kind
               when 'reservation' then settings.reservation_link_hours else settings.enquiry_link_hours end));
  if expires <= now() or expires > now() + interval '30 days' then
    raise exception 'VALIDATION' using errcode = 'P0001', detail = 'EXPIRES';
  end if;

  if pkg.theme_count is null then
    select coalesce(array_agg(t.id order by t.set_no), '{}') into ids
    from public.themes t where private.theme_bookable_on(t.id, day);
  else
    select coalesce(array_agg(distinct x), '{}') into ids from unnest(coalesce(p_theme_ids, '{}')) x;
    if cardinality(ids) not between 1 and pkg.theme_count then
      raise exception 'VALIDATION' using errcode = 'P0001', detail = 'THEMES';
    end if;
    foreach tid in array ids loop
      if not private.theme_bookable_on(tid, day) then raise exception 'THEME_NOT_BOOKABLE' using errcode = 'P0001'; end if;
    end loop;
  end if;

  perform private.lock_themes(ids);
  if pkg.theme_count is null then
    -- Full Studio: themes reserved for any part of the time are left out, as on the form.
    select coalesce(array_agg(t), '{}') into ids from unnest(ids) t
    where private.free_ranges(t, p_start, p_end) = tstzmultirange(tstzrange(p_start, p_end));
    if cardinality(ids) = 0 then raise exception 'SLOT_RESERVED' using errcode = 'P0001'; end if;
  elsif exists (select 1 from private.check_collisions(ids, p_start, p_end) c where c.kind = 'reserved') then
    raise exception 'SLOT_RESERVED' using errcode = 'P0001';
  end if;

  select count(*) into open_links
  from public.direct_links l
  where l.used_at is null and l.expires_at > now() and l.theme_ids && ids
    and l.starts_at < p_end and p_start < l.ends_at;
  if open_links > 0 and not coalesce(p_override, false) then
    raise exception 'OPEN_LINK_EXISTS' using errcode = 'P0001', detail = open_links::text;
  end if;

  insert into public.direct_links (kind, token_hash, package_id, theme_ids, starts_at, ends_at, ig_handle,
                                   special_request, total, bypass_participant_limit, expires_at, created_by)
  values (p_kind, private.link_token_hash(new_token), pkg.id, ids, p_start, p_end, handle, trim(coalesce(p_special_request, '')),
          p_total, coalesce(p_bypass_participant_limit, false), expires, auth.uid())
  returning id into new_id;
  return jsonb_build_object('id', new_id, 'token', new_token, 'expires_at', expires);
end;
$$;

-- Withdraws a link that has not been used.
create or replace function public.delete_direct_link(p_link_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from public.direct_links where id = p_link_id and used_at is null;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('deleted', true);
end;
$$;

-- What a customer's link opens (AC-11, AC-12). Unknown tokens raise NOT_FOUND; used or expired ones
-- LINK_EXPIRED (NT-20, NT-21). The first read records when the link was opened.
create or replace function public.direct_link(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  l public.direct_links;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32}$' then raise exception 'NOT_FOUND'; end if;
  select * into l from public.direct_links where token_hash = private.link_token_hash(p_token);
  if not found then raise exception 'NOT_FOUND'; end if;
  if not private.hit_rate_limit('link:' || l.token_hash,
                                (select status_reads_per_minute from public.studio_settings), interval '1 minute') then
    raise exception 'RATE_LIMITED';
  end if;
  if l.used_at is not null or l.expires_at <= now() then raise exception 'LINK_EXPIRED'; end if;
  if l.opened_at is null then update public.direct_links set opened_at = now() where id = l.id; end if;

  return jsonb_build_object(
    'kind', l.kind,
    'package_id', l.package_id,
    'theme_ids', to_jsonb(l.theme_ids),
    'starts_at', l.starts_at,
    'ends_at', l.ends_at,
    'ig_handle', l.ig_handle,
    'special_request', l.special_request,
    'total', l.total,
    'bypass_participant_limit', l.bypass_participant_limit,
    'expires_at', l.expires_at);
end;
$$;

-- ---------------------------------------------------------------- submission through a link

-- Phase 2's submit_enquiry plus direct links (payload.link_token). An enquiry link marks itself used and may
-- bypass the participant rules. A reservation link takes package, themes, time and price from the link,
-- creates the booking as Reserved with an unpaid booking charge, turns overlapping Pending enquiries into
-- Slot taken, and is refused while an overlapping enquiry is Approved or Payment submitted (SLOT_HELD). Link
-- submissions skip the per-IP and per-handle limits: each link works once.
-- Errors: VALIDATION (detail = {field: message}), SLOT_RESERVED, SLOT_HELD, ACK_REQUIRED (detail = theme ids),
-- THEME_NOT_BOOKABLE, NOT_FOUND, TERMS_CHANGED, RATE_LIMITED, LINK_NOT_FOUND, LINK_EXPIRED.
create or replace function public.submit_enquiry(p jsonb, p_ip text, p_images text[] default '{}')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  settings public.studio_settings;
  pkg public.packages;
  key uuid;
  existing record;
  link public.direct_links;
  is_link boolean := coalesce(p ->> 'link_token', '') <> '';
  is_reservation boolean := false;
  bypass boolean := false;
  errors jsonb := '{}'::jsonb;
  handle text := lower(regexp_replace(trim(coalesce(p #>> '{customer,ig_handle}', '')), '^@', ''));
  name text := trim(coalesce(p #>> '{customer,name}', ''));
  phone text := regexp_replace(coalesce(p #>> '{customer,phone}', ''), '[\s+()-]', '', 'g');
  starts timestamptz;
  ends timestamptz;
  day date;
  time_problem text;
  theme_ids uuid[];
  acknowledged uuid[];
  people jsonb := coalesce(p -> 'participants', '[]'::jsonb);
  people_count integer := 0;
  student_count integer;
  nsfw public.nsfw_level;
  terms_id uuid;
  privacy_id uuid;
  tid uuid;
  free tstzmultirange;
  needs_ack uuid[] := '{}';
  quote jsonb;
  new_id uuid;
  token text := private.new_status_token();
  overlapping integer;
begin
  select * into settings from public.studio_settings;

  begin
    key := (p ->> 'idempotency_key')::uuid;
  exception when others then key := null;
  end;
  if key is null then raise exception 'VALIDATION' using detail = '{"form":"Reload the page and try again."}'; end if;

  -- A double tap sends the same key twice at once; the second waits here and then finds the first enquiry.
  perform pg_advisory_xact_lock(hashtextextended(key::text, 0));
  select e.id, e.status, c.status_token into existing
  from public.enquiries e join private.enquiry_contacts c on c.enquiry_id = e.id
  where e.idempotency_key = key;
  if found then
    return jsonb_build_object('enquiry_id', existing.id, 'status', existing.status,
                              'token', existing.status_token, 'overlapping_count', 0, 'repeated', true);
  end if;

  -- The link is locked until the transaction ends, so it can only be used once (F16, NT-20).
  if is_link then
    select * into link from public.direct_links l
    where l.token_hash = private.link_token_hash(p ->> 'link_token') for update;
    if not found then raise exception 'LINK_NOT_FOUND'; end if;
    if link.used_at is not null or link.expires_at <= now() then raise exception 'LINK_EXPIRED'; end if;
    is_reservation := link.kind = 'reservation';
    bypass := link.bypass_participant_limit;
    if is_reservation then
      -- Fixed fields come from the link, whatever the form sent.
      p := p || jsonb_build_object('package_id', link.package_id, 'theme_ids', to_jsonb(link.theme_ids),
                                   'acknowledged_theme_ids', '[]'::jsonb,
                                   'start', link.starts_at, 'end', link.ends_at);
    end if;
  end if;

  -- Fields
  select * into pkg from public.packages where id = p ->> 'package_id';
  if not found then errors := errors || '{"package":"Choose a package."}'; end if;

  begin
    starts := (p ->> 'start')::timestamptz;
    ends := (p ->> 'end')::timestamptz;
  exception when others then starts := null; ends := null;
  end;
  day := (starts at time zone 'Asia/Kuala_Lumpur')::date;
  time_problem := case when pkg.id is null then null else private.time_error(pkg.id, starts, ends) end;
  if time_problem is not null then
    errors := errors || jsonb_build_object('time', case time_problem
      when 'TIME_MISSING' then 'Choose a date, start and end time.'
      when 'TIME_GRID' then 'Times start on the hour or half hour.'
      when 'TOO_SHORT' then 'The minimum booking is 1 hour.'
      when 'ONE_DAY' then 'Start and end on the same day.'
      when 'OUTSIDE_HOURS' then format('Choose a time between %s and %s.',
                                       to_char(settings.opens_at, 'HH24:MI'), to_char(settings.closes_at, 'HH24:MI'))
      when 'IN_THE_PAST' then 'Choose a time in the future.'
      when 'SHORTER_THAN_PACKAGE' then format('%s is at least %s hours.', pkg.name, pkg.duration_hours)
      else 'Choose another time.' end);
  end if;

  begin
    select coalesce(array_agg(distinct x::uuid), '{}') into theme_ids
    from jsonb_array_elements_text(coalesce(p -> 'theme_ids', '[]'::jsonb)) x;
    select coalesce(array_agg(distinct x::uuid), '{}') into acknowledged
    from jsonb_array_elements_text(coalesce(p -> 'acknowledged_theme_ids', '[]'::jsonb)) x;
  exception when others then
    theme_ids := '{}'; acknowledged := '{}';
    errors := errors || '{"themes":"Choose your themes again."}';
  end;
  if pkg.id is not null and pkg.theme_count is not null
     and (cardinality(theme_ids) < 1 or cardinality(theme_ids) > pkg.theme_count) then
    errors := errors || jsonb_build_object('themes', format('Choose 1 to %s theme%s.',
                                           pkg.theme_count, case when pkg.theme_count = 1 then '' else 's' end));
  end if;

  -- People: at least 1 model and 1 photographer, unless the studio's link lifts that rule.
  if jsonb_typeof(people) = 'array' then people_count := jsonb_array_length(people); end if;
  if jsonb_typeof(people) <> 'array' or people_count < (case when bypass then 1 else 2 end) or people_count > 60
     or exists (select 1 from jsonb_array_elements(people) x
                where jsonb_typeof(x) <> 'object'
                   or char_length(trim(coalesce(x ->> 'nickname', ''))) not between 1 and 40
                   or coalesce(x ->> 'role', '') not in ('model', 'photographer', 'helper')
                   or jsonb_typeof(x -> 'is_student') is distinct from 'boolean') then
    errors := errors || '{"participants":"Give every person a nickname (up to 40 characters)."}';
  elsif not bypass
     and (not exists (select 1 from jsonb_array_elements(people) x where x ->> 'role' = 'model')
          or not exists (select 1 from jsonb_array_elements(people) x where x ->> 'role' = 'photographer')) then
    errors := errors || '{"participants":"Add at least 1 model and 1 photographer."}';
  end if;
  select count(*) into student_count
  from jsonb_array_elements(case when jsonb_typeof(people) = 'array' then people else '[]' end) x
  where x ->> 'is_student' = 'true';

  if handle !~ '^[a-z0-9._]{1,30}$' then
    errors := errors || '{"ig_handle":"Use your Instagram handle: letters, numbers, dots and underscores."}';
  end if;
  if char_length(name) not between 1 and 80 then errors := errors || '{"name":"Add your name."}'; end if;
  if phone !~ '^[0-9]{9,15}$' then errors := errors || '{"phone":"Add a phone number, e.g. 012-345 6789."}'; end if;

  if coalesce(p #>> '{nsfw,enabled}', 'false') = 'true' then
    begin
      nsfw := (p #>> '{nsfw,level}')::public.nsfw_level;
    exception when others then nsfw := null;
    end;
    if nsfw is null then errors := errors || '{"nsfw":"Choose a level."}'; end if;
  end if;

  if char_length(coalesce(p ->> 'appliances', '')) > 500 then
    errors := errors || '{"appliances":"Keep this under 500 characters."}';
  end if;
  if char_length(coalesce(p ->> 'special_request', '')) > 1000 then
    errors := errors || '{"special_request":"Keep this under 1000 characters."}';
  end if;
  if cardinality(p_images) > 3 then errors := errors || '{"images":"Up to 3 reference images."}'; end if;

  select id into terms_id from public.terms_versions where kind = 'terms' order by version desc limit 1;
  select id into privacy_id from public.terms_versions where kind = 'privacy' order by version desc limit 1;
  if p ->> 'terms_version_id' is null then
    errors := errors || '{"terms":"Please accept the booking terms."}';
  end if;
  if p ->> 'privacy_version_id' is null then
    errors := errors || '{"privacy":"Please read and accept the privacy notice."}';
  end if;

  if errors <> '{}'::jsonb then raise exception 'VALIDATION' using detail = errors::text; end if;

  if p ->> 'terms_version_id' <> terms_id::text or p ->> 'privacy_version_id' <> privacy_id::text then
    raise exception 'TERMS_CHANGED';
  end if;

  -- Themes and collisions, serialised per theme so two submissions cannot both pass the check.
  if pkg.theme_count is null and not is_reservation then
    select coalesce(array_agg(t.id), '{}') into theme_ids
    from public.themes t where private.theme_bookable_on(t.id, day);
  end if;
  perform private.lock_themes(theme_ids);

  if pkg.theme_count is null and not is_reservation then
    -- Full Studio: themes reserved for any part of the time are left out (the form listed them).
    select coalesce(array_agg(t), '{}') into theme_ids from unnest(theme_ids) t
    where private.free_ranges(t, starts, ends) = tstzmultirange(tstzrange(starts, ends));
    if cardinality(theme_ids) = 0 then raise exception 'SLOT_RESERVED'; end if;
  else
    foreach tid in array theme_ids loop
      if not exists (select 1 from public.themes t where t.id = tid and t.deleted_at is null and not t.is_disabled)
      then
        raise exception 'NOT_FOUND'; -- disabled, deleted or unknown (NT-12)
      end if;
      if not private.theme_bookable_on(tid, day) then raise exception 'THEME_NOT_BOOKABLE'; end if;
      free := private.free_ranges(tid, starts, ends);
      if isempty(free) then raise exception 'SLOT_RESERVED'; end if;
      if free <> tstzmultirange(tstzrange(starts, ends)) then
        -- Basic and reservation links: any overlap blocks (the first link submitted wins).
        if pkg.theme_count = 1 or is_reservation then raise exception 'SLOT_RESERVED'; end if;
        if not tid = any(acknowledged) then needs_ack := needs_ack || tid; end if;
      end if;
    end loop;
    if cardinality(needs_ack) > 0 then
      raise exception 'ACK_REQUIRED' using detail = to_jsonb(needs_ack)::text;
    end if;
  end if;

  if is_reservation and exists (select 1 from private.check_collisions(theme_ids, starts, ends) c
                                where c.status in ('approved', 'payment_submitted')) then
    raise exception 'SLOT_HELD';
  end if;

  -- Rate limits count only enquiries that get through (a refused one rolls its count back).
  if not is_link
     and (not private.hit_rate_limit('enquiry-ip:' || coalesce(p_ip, 'unknown'), settings.enquiries_per_ip_hour,
                                     interval '1 hour')
          or not private.hit_rate_limit('enquiry-handle:' || handle, settings.enquiries_per_handle_day,
                                        interval '1 day')) then
    raise exception 'RATE_LIMITED';
  end if;

  quote := public.quote_enquiry(pkg.id, theme_ids, people_count, student_count, starts, ends);

  insert into public.enquiries (status, package_id, starts_at, ends_at, ig_handle, people, students, extra_people,
                                appliances, special_request, quote, price_lines, total, reserved_at,
                                terms_version_id, privacy_version_id, idempotency_key)
  values (case when is_reservation then 'reserved'::public.enquiry_status else 'pending' end,
          pkg.id, starts, ends, handle, people_count, student_count, (quote ->> 'extra_people')::int,
          trim(coalesce(p ->> 'appliances', '')), trim(coalesce(p ->> 'special_request', '')),
          jsonb_build_object('lines', quote -> 'lines', 'total', quote -> 'total'),
          case when is_reservation
               then jsonb_build_array(jsonb_build_object('label', pkg.name || ', price agreed with the studio',
                                                         'amount', link.total)) end,
          case when is_reservation then link.total end,
          case when is_reservation then now() end,
          terms_id, privacy_id, key)
  returning id into new_id;

  insert into public.enquiry_themes (enquiry_id, theme_id, acknowledged_partial)
  select new_id, t, t = any(acknowledged) from unnest(theme_ids) t;

  insert into private.enquiry_contacts (enquiry_id, name, phone, nsfw_level, status_token)
  values (new_id, name, phone, nsfw, token);

  insert into private.participants (enquiry_id, position, nickname, role, is_student)
  select new_id, (ord - 1)::smallint, trim(x ->> 'nickname'), (x ->> 'role')::public.participant_role,
         (x ->> 'is_student')::boolean
  from jsonb_array_elements(people) with ordinality as a(x, ord);

  insert into private.reference_images (enquiry_id, position, storage_path)
  select new_id, (ord - 1)::smallint, path from unnest(p_images) with ordinality as i(path, ord);

  if is_reservation then
    insert into public.charges (enquiry_id, kind, label, amount, created_by)
    values (new_id, 'booking', 'Booking', link.total, link.created_by);
    update public.enquiries o set status = 'slot_taken'
    where o.status = 'pending'
      and o.id in (select c.enquiry_id from private.check_collisions(theme_ids, starts, ends, new_id) c);
  end if;
  if is_link then
    update public.direct_links set used_at = now(), enquiry_id = new_id where id = link.id;
  end if;

  select count(distinct c.enquiry_id) into overlapping
  from private.check_collisions(theme_ids, starts, ends, new_id) c where c.kind = 'enquired';

  return jsonb_build_object('enquiry_id', new_id,
                            'status', case when is_reservation then 'reserved' else 'pending' end,
                            'token', token, 'overlapping_count', overlapping, 'repeated', false);
end;
$$;

-- ---------------------------------------------------------------- address release after payment (AC-08)

-- A reservation link reserves before anything is paid, so the address also waits for the booking charge.
create or replace function private.release_window(e public.enquiries)
returns boolean
language sql
stable
set search_path = ''
as $$
  select e.status in ('reserved', 'awaiting_closeout') and now() < e.ends_at + interval '24 hours'
     and not exists (select 1 from public.charges c
                     where c.enquiry_id = e.id and c.kind = 'booking' and c.status <> 'paid');
$$;

-- ---------------------------------------------------------------- admin views that list collisions

-- Receipts waiting to be checked: Payment submitted, or a receipt on a reserved booking's charge (an
-- extension, or a booking from a reservation link). Used for the admin "To check" tab.
create or replace function public.needs_check(e public.enquiries)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() and (
    e.status = 'payment_submitted'
    or (e.status in ('reserved', 'awaiting_closeout')
        and exists (select 1 from public.charges c where c.enquiry_id = e.id and c.status = 'proof_uploaded')));
$$;

-- Extensions report time blocks too (they have no enquiry, so the join is a left join).
create or replace function public.extend_booking(
  p_enquiry_id uuid, p_version integer, p_minutes integer, p_rate text, p_override boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  e public.enquiries;
  theme_ids uuid[];
  new_end timestamptz;
  hourly integer;
  hours numeric := p_minutes / 60.0;
  collisions jsonb;
  new_charge uuid;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_minutes is null or p_minutes not between 30 and 720 or p_minutes % 30 <> 0
     or p_rate is null or p_rate not in ('adult', 'student') then
    raise exception 'VALIDATION' using errcode = 'P0001';
  end if;
  select array_agg(theme_id) into theme_ids from public.enquiry_themes where enquiry_id = p_enquiry_id;
  perform private.lock_themes(theme_ids);
  select * into e from public.enquiries where id = p_enquiry_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if e.version <> p_version then raise exception 'STALE_VERSION' using errcode = 'P0001'; end if;
  if e.status not in ('reserved', 'awaiting_closeout') then raise exception 'INVALID_STATE' using errcode = 'P0001'; end if;

  new_end := e.ends_at + make_interval(mins => p_minutes);
  if ((new_end - interval '1 microsecond') at time zone 'Asia/Kuala_Lumpur')::date
     <> (e.starts_at at time zone 'Asia/Kuala_Lumpur')::date then
    raise exception 'ONE_DAY' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(distinct jsonb_build_object(
           'enquiry_id', x.enquiry_id, 'ig_handle', o.ig_handle, 'status', x.status, 'kind', x.kind,
           'block_note', b.note, 'starts_at', x.starts_at, 'ends_at', x.ends_at)), '[]')
    into collisions
  from private.check_collisions(theme_ids, e.ends_at, new_end, e.id) x
  left join public.enquiries o on o.id = x.enquiry_id
  left join public.time_blocks b on b.id = x.block_id;
  if jsonb_array_length(collisions) > 0 and not coalesce(p_override, false) then
    raise exception 'COLLISION' using errcode = 'P0001', detail = collisions::text;
  end if;

  select case when p_rate = 'adult' then (p ->> 'adult_extra_hour')::int else (p ->> 'student_extra_hour')::int end
    into hourly
  from public.themes t, jsonb_array_elements(public.prices(t)) p
  where t.id = any(theme_ids) and p ->> 'package_id' = e.package_id
  order by (p ->> 'adult')::int desc, (p ->> 'student')::int desc
  limit 1;
  if hourly is null then raise exception 'NO_PRICE' using errcode = 'P0001'; end if;

  insert into public.charges (enquiry_id, kind, label, amount, created_by)
  values (e.id, 'extension',
          format('%s extra hour%s, %s rate', trim_scale(hours), case when hours = 1 then '' else 's' end, p_rate),
          round(hours * hourly), auth.uid())
  returning id into new_charge;
  update public.enquiries set ends_at = new_end where id = e.id;

  return jsonb_build_object('charge_id', new_charge, 'new_end', new_end, 'collisions', collisions);
end;
$$;

-- The review page's collisions include time blocks (no enquiry: handle and status are null, block_note set).
create or replace function public.admin_enquiry_detail(p_enquiry_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  e public.enquiries;
  contact private.enquiry_contacts;
  theme_ids uuid[];
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into e from public.enquiries where id = p_enquiry_id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  select * into contact from private.enquiry_contacts where enquiry_id = e.id;
  select array_agg(theme_id) into theme_ids from public.enquiry_themes where enquiry_id = e.id;

  insert into public.audit_log (actor, action, table_name, row_id)
  values (auth.uid(), 'view', 'enquiry_contacts', e.id::text);

  return jsonb_build_object(
    'name', contact.name,
    'phone', contact.phone,
    'nsfw_level', contact.nsfw_level,
    'status_token', contact.status_token,
    'participants', (select coalesce(jsonb_agg(jsonb_build_object(
                        'nickname', nickname, 'role', role, 'is_student', is_student) order by position), '[]')
                     from private.participants where enquiry_id = e.id),
    'reference_images', (select coalesce(jsonb_agg(storage_path order by position), '[]')
                         from private.reference_images where enquiry_id = e.id),
    'receipts', (select coalesce(jsonb_agg(jsonb_build_object(
                    'charge_id', r.charge_id, 'storage_path', r.storage_path, 'uploaded_at', r.uploaded_at)), '[]')
                 from private.charge_receipts r join public.charges c on c.id = r.charge_id
                 where c.enquiry_id = e.id),
    'history', (select jsonb_build_object(
                   'enquiries', count(*),
                   'done', count(*) filter (where o.status = 'done'),
                   'no_shows', count(*) filter (where o.status = 'no_show'))
                from public.enquiries o
                left join private.enquiry_contacts oc on oc.enquiry_id = o.id
                where o.id <> e.id and (o.ig_handle = e.ig_handle or oc.phone = contact.phone)),
    'collisions', (select coalesce(jsonb_agg(jsonb_build_object(
                      'enquiry_id', c.enquiry_id, 'ig_handle', o.ig_handle, 'status', c.status, 'kind', c.kind,
                      'block_note', b.note, 'theme_title', t.title, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
                      'acknowledged', et.acknowledged_partial) order by c.starts_at), '[]')
                   from private.check_collisions(theme_ids, e.starts_at, e.ends_at, e.id) c
                   left join public.enquiries o on o.id = c.enquiry_id
                   left join public.time_blocks b on b.id = c.block_id
                   join public.themes t on t.id = c.theme_id
                   join public.enquiry_themes et on et.enquiry_id = e.id and et.theme_id = c.theme_id));
end;
$$;

-- The admin list's collision count also counts time blocks over the enquiry (a block added after it arrived).
create or replace function public.overlap_count(e public.enquiries)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_admin() and private.hold_kind(e.status) is not null then
    (select count(distinct coalesce(c.enquiry_id, c.block_id))::int
     from private.check_collisions((select array_agg(theme_id) from public.enquiry_themes where enquiry_id = e.id),
                                   e.starts_at, e.ends_at, e.id) c)
  end;
$$;

-- ---------------------------------------------------------------- grants

revoke all on function
  private.check_collisions(uuid[], timestamptz, timestamptz, uuid),
  private.block_time_error(timestamptz, timestamptz),
  private.link_token_hash(text),
  public.create_time_block(uuid[], timestamptz, timestamptz, text),
  public.delete_time_block(uuid),
  public.get_availability(uuid[], timestamptz, timestamptz),
  public.create_direct_link(public.direct_link_kind, text, uuid[], timestamptz, timestamptz, text, text, integer,
                            boolean, timestamptz, boolean),
  public.delete_direct_link(uuid),
  public.direct_link(text),
  public.needs_check(public.enquiries)
from public, anon, authenticated;

grant execute on function
  public.get_availability(uuid[], timestamptz, timestamptz),
  public.direct_link(text)
to anon, authenticated;

grant execute on function
  public.create_time_block(uuid[], timestamptz, timestamptz, text),
  public.delete_time_block(uuid),
  public.create_direct_link(public.direct_link_kind, text, uuid[], timestamptz, timestamptz, text, text, integer,
                            boolean, timestamptz, boolean),
  public.delete_direct_link(uuid),
  public.needs_check(public.enquiries)
to authenticated;
