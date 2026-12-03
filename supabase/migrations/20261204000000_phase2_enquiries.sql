-- Phase 2: enquiries (spec 1.5.4, 1.5.5, 2.2, 2.3). Studio settings, versioned terms, message templates,
-- the enquiry tables, collision checks, the price quote, submission, the customer status page and the
-- admin review (approve with line items and a payment deadline, or reject with a reason). It is one file
-- (over the usual size) on purpose: production applies the whole phase in one transaction or none of it.
--
-- Who reads what (AC-23):
--   * public.enquiries and public.enquiry_themes hold the booking facts. Only verified admins read them.
--   * Customer details (name, phone, NSFW level, participants, reference images, the status-link token)
--     are in the private schema. Admins read them only through admin_enquiry_detail(), which writes an
--     audit entry for every view (AC-15).
--   * Visitors get collision states and counts from check_enquiry() (no names or ids), and a customer gets
--     their own enquiry from enquiry_status(token).
--   * Enquiries are created only by submit_enquiry(), which only the enquiry-submit Edge Function (service
--     role) may call, after it has checked the captcha.
--
-- Times are timestamptz; the studio's day and opening hours are in Asia/Kuala_Lumpur. Ranges are half-open
-- [start, end). Money is whole ringgit.

-- ---------------------------------------------------------------- settings (seeded; editor in a later phase)

create table public.studio_settings (
  id boolean primary key default true check (id),
  opens_at time not null default '10:00',
  closes_at time not null default '22:00',
  payment_deadline_hours smallint not null default 48 check (payment_deadline_hours between 1 and 336),
  enquiries_per_ip_hour smallint not null default 5 check (enquiries_per_ip_hour > 0),
  enquiries_per_handle_day smallint not null default 3 check (enquiries_per_handle_day > 0),
  status_reads_per_minute smallint not null default 60 check (status_reads_per_minute > 0),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  check (opens_at < closes_at),
  check (extract(minute from opens_at) in (0, 30) and extract(second from opens_at) = 0),
  check (extract(minute from closes_at) in (0, 30) and extract(second from closes_at) = 0)
);
alter table public.studio_settings enable row level security;

create trigger studio_settings_touch before update on public.studio_settings
for each row execute function private.touch_updated_at();
create trigger studio_settings_audit after insert or update or delete on public.studio_settings
for each row execute function private.audit_row();

-- Opening hours and limits are not secret; the enquiry form needs the hours.
create policy "anyone reads studio settings" on public.studio_settings
for select to anon, authenticated using (true);

insert into public.studio_settings default values;

-- ---------------------------------------------------------------- terms and privacy notice (versioned)

create type public.terms_kind as enum ('terms', 'privacy');

create table public.terms_versions (
  id uuid primary key default gen_random_uuid(),
  kind public.terms_kind not null,
  version integer not null check (version > 0),
  body text not null check (char_length(body) between 1 and 20000),
  published_at timestamptz not null default now(),
  unique (kind, version)
);
alter table public.terms_versions enable row level security;

create trigger terms_versions_audit after insert or update or delete on public.terms_versions
for each row execute function private.audit_row();

create policy "anyone reads terms" on public.terms_versions for select to anon, authenticated using (true);

insert into public.terms_versions (kind, version, body) values
('terms', 1, $terms$Booking terms

1. You fill in and send an enquiry. Sending an enquiry does not reserve the time.
2. The studio reviews every enquiry. If it is approved, the total price and a payment deadline appear on your status page.
3. Full payment is due by the deadline shown on your status page. If it is not paid in time, the enquiry expires and the time is released.
4. Your booking is confirmed only once full payment has been received. The studio address and arrival instructions then appear on your status page.
5. Prices follow the package and the number of people. Extra people above the package count cost RM50 each. A group smaller than the package count pays the full package price.
6. The studio does not lend lights, cameras or other equipment. Bring your own and list it in your enquiry.
7. Keep your status link private. Anyone with the link can see your enquiry.$terms$),
('privacy', 1, $privacy$Privacy notice

What we collect: your Instagram handle, name and phone number, the nicknames of the people coming and whether they are students, the equipment you bring, your NSFW choice, your special requests and any reference images you upload.

Why: to review and manage your booking, to contact you on Instagram, and to recognise returning customers.

Who can see it: only the studio owner and the studio's admins. Other visitors and other customers cannot see your details. The public calendar shows booked times without names.

How long we keep it: phone numbers and NSFW choices are deleted 365 days after your shoot, and payment receipts 180 days after it. Totals without your details are kept for the studio's accounts.

Your rights: you can ask the studio on Instagram to see, correct or delete your details.$privacy$);

-- ---------------------------------------------------------------- message templates (admins only)

create table public.message_templates (
  key text primary key check (key in ('received', 'approved', 'rejected')),
  label text not null check (char_length(label) between 1 and 40),
  body text not null check (char_length(body) between 1 and 1000),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);
alter table public.message_templates enable row level security;

create trigger message_templates_touch before update on public.message_templates
for each row execute function private.touch_updated_at();
create trigger message_templates_audit after insert or update or delete on public.message_templates
for each row execute function private.audit_row();

create policy "admins read message templates" on public.message_templates
for select to authenticated using (public.is_admin());

-- Placeholders: {name} {handle} {date} {time} {total} {deadline} {status_link}. Never the address (AC-10).
insert into public.message_templates (key, label, body) values
('received', 'Received', 'Hi {name}, thanks for your enquiry for {date}, {time}. We''ll review it soon. You can follow it here: {status_link}'),
('approved', 'Approved', 'Hi {name}, your enquiry for {date}, {time} is approved. Total RM{total}. Please pay by {deadline} here: {status_link}'),
('rejected', 'Not approved', 'Hi {name}, sorry, we couldn''t approve your enquiry for {date}, {time}. The reason is on your status page: {status_link}');

-- ---------------------------------------------------------------- enquiries

create type public.enquiry_status as enum (
  'pending', 'approved', 'payment_submitted', 'reserved', 'awaiting_closeout',
  'done', 'no_show', 'rejected', 'slot_taken', 'expired', 'cancelled'
);
create type public.participant_role as enum ('model', 'photographer', 'helper');
create type public.nsfw_level as enum ('slight', 'moderate', 'heavy');

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  status public.enquiry_status not null default 'pending',
  package_id text not null references public.packages (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  ig_handle text not null check (ig_handle ~ '^[a-z0-9._]{1,30}$'),
  people smallint not null check (people between 2 and 60),
  students smallint not null check (students between 0 and people),
  extra_people smallint not null default 0 check (extra_people >= 0),
  appliances text not null default '' check (char_length(appliances) <= 500),
  special_request text not null default '' check (char_length(special_request) <= 1000),
  quote jsonb not null, -- the estimate shown when the customer sent it: {lines: [{label, amount}], total}
  price_lines jsonb, -- frozen at approval: the quote's lines plus the studio's line items
  total integer, -- frozen at approval
  payment_deadline timestamptz,
  rejection_reason text check (char_length(rejection_reason) between 1 and 1000),
  terms_version_id uuid not null references public.terms_versions (id),
  privacy_version_id uuid not null references public.terms_versions (id),
  idempotency_key uuid not null unique,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  check (ends_at > starts_at),
  check (status <> 'approved' or (total is not null and payment_deadline is not null)),
  check (status <> 'rejected' or rejection_reason is not null)
);
alter table public.enquiries enable row level security;
create index enquiries_status_idx on public.enquiries (status);
create index enquiries_handle_idx on public.enquiries (ig_handle);
create index enquiries_time_idx on public.enquiries (starts_at, ends_at);

create trigger enquiries_touch before update on public.enquiries
for each row execute function private.touch_updated_at();
create trigger enquiries_audit after insert or update or delete on public.enquiries
for each row execute function private.audit_row();

create policy "admins read enquiries" on public.enquiries for select to authenticated using (public.is_admin());

-- A theme with enquiries cannot be hard-deleted (delete_theme reports HAS_BOOKINGS, AC-16).
create table public.enquiry_themes (
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  theme_id uuid not null references public.themes (id) on delete restrict,
  acknowledged_partial boolean not null default false, -- the customer accepted a partly reserved theme
  primary key (enquiry_id, theme_id)
);
alter table public.enquiry_themes enable row level security;
create index enquiry_themes_theme_idx on public.enquiry_themes (theme_id);

create trigger enquiry_themes_audit after insert or update or delete on public.enquiry_themes
for each row execute function private.audit_row();

create policy "admins read enquiry themes" on public.enquiry_themes
for select to authenticated using (public.is_admin());

-- Customer details: private, read through admin_enquiry_detail() only.
create table private.enquiry_contacts (
  enquiry_id uuid primary key references public.enquiries (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  phone text check (phone ~ '^[0-9]{9,15}$'), -- digits only; null once deleted by retention
  nsfw_level public.nsfw_level, -- null = no NSFW content
  status_token text not null unique check (status_token ~ '^[A-Za-z0-9_-]{32}$')
);
create index enquiry_contacts_phone_idx on private.enquiry_contacts (phone);

create table private.participants (
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  position smallint not null check (position between 0 and 59),
  nickname text not null check (char_length(nickname) between 1 and 40),
  role public.participant_role not null,
  is_student boolean not null default false,
  primary key (enquiry_id, position)
);

create table private.reference_images (
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  position smallint not null check (position between 0 and 2),
  storage_path text not null unique check (storage_path ~ '^references/[0-9a-f-]{36}\.webp$'),
  primary key (enquiry_id, position)
);

-- ---------------------------------------------------------------- private uploads (reference images; receipts in Phase 3)

-- No public reads. The enquiry-submit function uploads with the service role; admins read through signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('uploads', 'uploads', false, 2097152, array['image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "admins read uploads" on storage.objects for select to authenticated
using (bucket_id = 'uploads' and public.is_admin());

-- ---------------------------------------------------------------- collision helpers

-- Statuses that hold time: 'enquired' ones can overlap each other, 'reserved' ones block (spec 2.3).
create or replace function private.hold_kind(p_status public.enquiry_status)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_status in ('pending', 'approved', 'payment_submitted') then 'enquired'
    when p_status in ('reserved', 'awaiting_closeout') then 'reserved'
  end;
$$;

-- The gap two bookings on one theme need between them: its setup plus teardown buffer.
create or replace function private.theme_gap(p_theme_id uuid)
returns interval
language sql
stable
set search_path = ''
as $$
  select make_interval(mins => setup_buffer_minutes + teardown_buffer_minutes)
  from public.themes where id = p_theme_id;
$$;

-- Bookings that hold time on these themes and collide with [p_start, p_end), buffers included (AC-04, AC-05).
create or replace function private.check_collisions(
  p_theme_ids uuid[], p_start timestamptz, p_end timestamptz, p_exclude uuid default null)
returns table (theme_id uuid, enquiry_id uuid, status public.enquiry_status, kind text,
               starts_at timestamptz, ends_at timestamptz)
language sql
stable
set search_path = ''
as $$
  select et.theme_id, e.id, e.status, private.hold_kind(e.status), e.starts_at, e.ends_at
  from public.enquiry_themes et
  join public.enquiries e on e.id = et.enquiry_id
  where et.theme_id = any(p_theme_ids)
    and private.hold_kind(e.status) is not null
    and e.id is distinct from p_exclude
    and e.starts_at - private.theme_gap(et.theme_id) < p_end
    and p_start < e.ends_at + private.theme_gap(et.theme_id);
$$;

-- The parts of [p_start, p_end) on a theme that no reservation blocks (AC-05).
create or replace function private.free_ranges(
  p_theme_id uuid, p_start timestamptz, p_end timestamptz, p_exclude uuid default null)
returns tstzmultirange
language sql
stable
set search_path = ''
as $$
  select tstzmultirange(tstzrange(p_start, p_end))
    - coalesce(range_agg(tstzrange(c.starts_at - private.theme_gap(p_theme_id),
                                   c.ends_at + private.theme_gap(p_theme_id))),
               '{}'::tstzmultirange)
  from private.check_collisions(array[p_theme_id], p_start, p_end, p_exclude) c
  where c.kind = 'reserved';
$$;

create or replace function private.ranges_json(p_ranges tstzmultirange)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('start', lower(r), 'end', upper(r)) order by lower(r)), '[]'::jsonb)
  from unnest(p_ranges) r;
$$;

-- A theme can be enquired on a studio date when it is listed and running that day.
create or replace function private.theme_bookable_on(p_theme_id uuid, p_day date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.themes t
    where t.id = p_theme_id
      and t.deleted_at is null
      and not t.is_disabled
      and (t.available_from is null or p_day >= t.available_from)
      and (t.available_to is null or p_day <= t.available_to)
  );
$$;

-- Why a requested time is not allowed, or null when it is (spec 1.5.4): a 30-minute grid inside opening
-- hours on one studio day, in the future, at least 1 hour and at least the package's length.
create or replace function private.time_error(p_package_id text, p_start timestamptz, p_end timestamptz)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  s timestamp := p_start at time zone 'Asia/Kuala_Lumpur';
  e timestamp := p_end at time zone 'Asia/Kuala_Lumpur';
  settings public.studio_settings;
  package_hours smallint;
begin
  if p_start is null or p_end is null then return 'TIME_MISSING'; end if;
  select * into settings from public.studio_settings;
  select duration_hours into package_hours from public.packages where id = p_package_id;
  if extract(second from s) <> 0 or extract(second from e) <> 0
     or extract(minute from s) not in (0, 30) or extract(minute from e) not in (0, 30) then
    return 'TIME_GRID';
  end if;
  if p_end - p_start < interval '1 hour' then return 'TOO_SHORT'; end if;
  if s::date <> e::date then return 'ONE_DAY'; end if;
  if s::time < settings.opens_at or e::time > settings.closes_at then return 'OUTSIDE_HOURS'; end if;
  if p_start <= now() then return 'IN_THE_PAST'; end if;
  if package_hours is not null and p_end - p_start < make_interval(hours => package_hours) then
    return 'SHORTER_THAN_PACKAGE';
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------- price quote (spec 1.5.3, AC-03)

-- Lines and total for an enquiry. Every chosen theme's prices count, and the highest applies when the
-- themes differ (a theme only differs when it has its own prices). The group price is blended:
-- (adults x adult price + students x student price) / people, rounded to whole ringgit; extra hours are
-- blended the same way; extra people above the package count pay a flat amount each, outside the blend.
create or replace function public.quote_enquiry(
  p_package_id text, p_theme_ids uuid[], p_people integer, p_students integer,
  p_start timestamptz, p_end timestamptz)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  pkg public.packages;
  adult integer; student integer; adult_hour integer; student_hour integer;
  people integer; students integer; adults integer;
  hours numeric; extra_hours numeric; extra_people integer;
  base integer; hours_amount integer := 0; people_amount integer := 0;
  lines jsonb;
begin
  select * into pkg from public.packages where id = p_package_id;
  if not found then raise exception 'VALIDATION' using detail = '{"package":"Choose a package."}'; end if;

  -- Several themes: the dearest theme's prices apply, all of them (never one theme's adult price mixed with
  -- another theme's student price).
  select (p ->> 'adult')::int, (p ->> 'student')::int,
         (p ->> 'adult_extra_hour')::int, (p ->> 'student_extra_hour')::int
    into adult, student, adult_hour, student_hour
  from public.themes t, jsonb_array_elements(public.prices(t)) p
  where t.id = any(coalesce(p_theme_ids, '{}')) and p ->> 'package_id' = pkg.id
  order by (p ->> 'adult')::int desc, (p ->> 'student')::int desc
  limit 1;

  adult := coalesce(adult, pkg.adult_price);
  student := coalesce(student, pkg.student_price);
  adult_hour := coalesce(adult_hour, pkg.adult_extra_hour, 0);
  student_hour := coalesce(student_hour, pkg.student_extra_hour, 0);

  people := greatest(coalesce(p_people, pkg.included_people), 1);
  students := least(greatest(coalesce(p_students, 0), 0), people);
  adults := people - students;

  hours := coalesce(extract(epoch from (p_end - p_start)) / 3600, coalesce(pkg.duration_hours, 1));
  extra_hours := greatest(hours - coalesce(pkg.duration_hours, 1), 0);
  extra_people := greatest(people - pkg.included_people, 0);

  -- The package and its extra hours are one blended price, rounded once (spec 1.5.3 and its test cases); the
  -- extra-hours line takes the difference so the lines always add up to the total.
  base := round((adults * adult + students * student)::numeric / people);
  lines := jsonb_build_array(jsonb_build_object(
    'label', pkg.name || case when students = 0 then '' else
      format(', blended for %s adult%s and %s student%s',
             adults, case when adults = 1 then '' else 's' end,
             students, case when students = 1 then '' else 's' end) end,
    'amount', base));

  if extra_hours > 0 then
    hours_amount := round((adults * (adult + extra_hours * adult_hour)
                           + students * (student + extra_hours * student_hour))::numeric / people) - base;
    lines := lines || jsonb_build_object(
      'label', format('%s extra hour%s', trim_scale(extra_hours), case when extra_hours = 1 then '' else 's' end),
      'amount', hours_amount);
  end if;
  if extra_people > 0 then
    people_amount := extra_people * pkg.extra_person_price;
    lines := lines || jsonb_build_object(
      'label', format('%s extra %s x RM%s', extra_people,
                      case when extra_people = 1 then 'person' else 'people' end, pkg.extra_person_price),
      'amount', people_amount);
  end if;

  return jsonb_build_object(
    'lines', lines,
    'total', base + hours_amount + people_amount,
    'extra_people', extra_people,
    'extra_hours', trim_scale(extra_hours));
end;
$$;

-- ---------------------------------------------------------------- collision check for the form (AC-04, AC-05)

-- Per theme: 'closed' (not running that day), 'reserved' (for the whole time), 'partial' (reserved for part
-- of it, with the free ranges), 'enquired' (others enquired, with how many) or 'free'. Full Studio covers
-- every theme running that day. overlapping_count counts other enquiries on the selected themes (all of
-- them when none are given). No names, handles or enquiry ids are returned.
create or replace function public.check_enquiry(
  p_package_id text, p_theme_ids uuid[], p_start timestamptz, p_end timestamptz, p_selected uuid[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pkg public.packages;
  day date := (p_start at time zone 'Asia/Kuala_Lumpur')::date;
  ids uuid[];
  result jsonb := '[]'::jsonb;
  tid uuid;
  free tstzmultirange;
  enquired integer;
  state text;
begin
  select * into pkg from public.packages where id = p_package_id;
  if not found then raise exception 'VALIDATION' using detail = '{"package":"Choose a package."}'; end if;
  if p_start is null or p_end is null or p_end <= p_start or p_end - p_start > interval '1 day' then
    raise exception 'VALIDATION' using detail = '{"time":"Choose a start and end time."}';
  end if;

  if pkg.theme_count is null then
    select coalesce(array_agg(t.id order by t.set_no), '{}') into ids
    from public.themes t where private.theme_bookable_on(t.id, day);
  else
    ids := coalesce(p_theme_ids[1:30], '{}');
  end if;

  foreach tid in array ids loop
    free := private.free_ranges(tid, p_start, p_end);
    select count(distinct c.enquiry_id) into enquired
    from private.check_collisions(array[tid], p_start, p_end) c where c.kind = 'enquired';
    state := case
      when not private.theme_bookable_on(tid, day) then 'closed'
      when isempty(free) then 'reserved'
      when free <> tstzmultirange(tstzrange(p_start, p_end)) then 'partial'
      when enquired > 0 then 'enquired'
      else 'free'
    end;
    result := result || jsonb_build_object(
      'theme_id', tid, 'state', state, 'enquiry_count', enquired, 'free_ranges', private.ranges_json(free));
  end loop;

  return jsonb_build_object(
    'time_error', private.time_error(p_package_id, p_start, p_end),
    'themes', result,
    'overlapping_count', (select count(distinct c.enquiry_id)
                          from private.check_collisions(case when pkg.theme_count is null then ids
                                                             else coalesce(p_selected, ids) end, p_start, p_end) c
                          where c.kind = 'enquired'));
end;
$$;

-- ---------------------------------------------------------------- submission (AC-03, AC-04, AC-05, AC-24)

create or replace function private.new_status_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
$$;

create or replace function private.lock_themes(p_theme_ids uuid[])
returns void
language sql
volatile
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended(id::text, 0))
  from (select distinct unnest(p_theme_ids) as id order by 1) ids;
$$;

-- Called only by the enquiry-submit Edge Function after the captcha check. p_images are storage paths the
-- function has already uploaded. A repeated idempotency key returns the first enquiry instead of a copy.
-- Errors: VALIDATION (detail = {field: message}), SLOT_RESERVED, ACK_REQUIRED (detail = theme ids),
-- THEME_NOT_BOOKABLE, TERMS_CHANGED, RATE_LIMITED.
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

  if jsonb_typeof(people) = 'array' then people_count := jsonb_array_length(people); end if;
  if jsonb_typeof(people) <> 'array' or people_count < 2 or people_count > 60
     or exists (select 1 from jsonb_array_elements(people) x
                where jsonb_typeof(x) <> 'object'
                   or char_length(trim(coalesce(x ->> 'nickname', ''))) not between 1 and 40
                   or coalesce(x ->> 'role', '') not in ('model', 'photographer', 'helper')
                   or jsonb_typeof(x -> 'is_student') is distinct from 'boolean') then
    errors := errors || '{"participants":"Give every person a nickname (up to 40 characters)."}';
  elsif not exists (select 1 from jsonb_array_elements(people) x where x ->> 'role' = 'model')
     or not exists (select 1 from jsonb_array_elements(people) x where x ->> 'role' = 'photographer') then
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
  if pkg.theme_count is null then
    select coalesce(array_agg(t.id), '{}') into theme_ids
    from public.themes t where private.theme_bookable_on(t.id, day);
  end if;
  perform private.lock_themes(theme_ids);

  if pkg.theme_count is null then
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
        if pkg.theme_count = 1 then raise exception 'SLOT_RESERVED'; end if; -- Basic: any overlap blocks
        if not tid = any(acknowledged) then needs_ack := needs_ack || tid; end if;
      end if;
    end loop;
    if cardinality(needs_ack) > 0 then
      raise exception 'ACK_REQUIRED' using detail = to_jsonb(needs_ack)::text;
    end if;
  end if;

  -- Rate limits count only enquiries that get through (a refused one rolls its count back).
  if not private.hit_rate_limit('enquiry-ip:' || coalesce(p_ip, 'unknown'), settings.enquiries_per_ip_hour, interval '1 hour')
     or not private.hit_rate_limit('enquiry-handle:' || handle, settings.enquiries_per_handle_day, interval '1 day') then
    raise exception 'RATE_LIMITED';
  end if;

  quote := public.quote_enquiry(pkg.id, theme_ids, people_count, student_count, starts, ends);

  insert into public.enquiries (package_id, starts_at, ends_at, ig_handle, people, students, extra_people,
                                appliances, special_request, quote, terms_version_id, privacy_version_id,
                                idempotency_key)
  values (pkg.id, starts, ends, handle, people_count, student_count, (quote ->> 'extra_people')::int,
          trim(coalesce(p ->> 'appliances', '')), trim(coalesce(p ->> 'special_request', '')),
          jsonb_build_object('lines', quote -> 'lines', 'total', quote -> 'total'),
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

  select count(distinct c.enquiry_id) into overlapping
  from private.check_collisions(theme_ids, starts, ends, new_id) c where c.kind = 'enquired';

  return jsonb_build_object('enquiry_id', new_id, 'status', 'pending', 'token', token,
                            'overlapping_count', overlapping, 'repeated', false);
end;
$$;

-- ---------------------------------------------------------------- customer status page (AC-04, AC-07, AC-23)

-- The customer's own enquiry, found by the token in their status link. Unknown tokens raise NOT_FOUND.
-- The address and payment details join this in Phase 3.
create or replace function public.enquiry_status(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  e public.enquiries;
  pkg public.packages;
  theme_ids uuid[];
  overlapping integer;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32}$' then raise exception 'NOT_FOUND'; end if;
  select en.* into e
  from private.enquiry_contacts c join public.enquiries en on en.id = c.enquiry_id
  where c.status_token = p_token;
  if not found then raise exception 'NOT_FOUND'; end if;

  if not private.hit_rate_limit('status:' || p_token,
                                (select status_reads_per_minute from public.studio_settings), interval '1 minute') then
    raise exception 'RATE_LIMITED';
  end if;

  select * into pkg from public.packages where id = e.package_id;
  select array_agg(theme_id) into theme_ids from public.enquiry_themes where enquiry_id = e.id;
  select count(distinct c.enquiry_id) into overlapping
  from private.check_collisions(theme_ids, e.starts_at, e.ends_at, e.id) c where c.kind = 'enquired';

  return jsonb_build_object(
    'status', e.status,
    'ig_handle', e.ig_handle,
    'package', jsonb_build_object('id', pkg.id, 'name', pkg.name),
    'themes', (select coalesce(jsonb_agg(jsonb_build_object(
                  'title', t.title, 'slug', t.slug,
                  'cover_path', (select storage_path from public.theme_photos ph
                                 where ph.theme_id = t.id order by position limit 1)) order by t.set_no), '[]')
               from public.themes t where t.id = any(theme_ids)),
    'starts_at', e.starts_at,
    'ends_at', e.ends_at,
    'people', (select jsonb_build_object(
                 'models', count(*) filter (where role = 'model'),
                 'photographers', count(*) filter (where role = 'photographer'),
                 'helpers', count(*) filter (where role = 'helper'),
                 'students', count(*) filter (where is_student))
               from private.participants where enquiry_id = e.id),
    'appliances', e.appliances,
    'special_request', e.special_request,
    'reference_image_count', (select count(*) from private.reference_images where enquiry_id = e.id),
    'price', case when e.total is null
                  then jsonb_build_object('lines', e.quote -> 'lines', 'total', e.quote -> 'total', 'final', false)
                  else jsonb_build_object('lines', e.price_lines, 'total', e.total, 'final', true) end,
    'payment_deadline', e.payment_deadline,
    'rejection_reason', e.rejection_reason,
    'notices', case when e.status in ('pending', 'approved') and overlapping > 0
                    then jsonb_build_array(jsonb_build_object('kind', 'overlap', 'count', overlapping))
                    else '[]'::jsonb end,
    'submitted_at', e.submitted_at);
end;
$$;

-- ---------------------------------------------------------------- admin review (AC-06, AC-10, AC-15)

-- For the admin list: how many other open enquiries collide with this one (select=...,overlap_count).
create or replace function public.overlap_count(e public.enquiries)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_admin() and private.hold_kind(e.status) is not null then
    (select count(distinct c.enquiry_id)::int
     from private.check_collisions((select array_agg(theme_id) from public.enquiry_themes where enquiry_id = e.id),
                                   e.starts_at, e.ends_at, e.id) c)
  end;
$$;

-- For the admin list: other enquiries from the same Instagram handle or phone number (select=...,returning_count).
create or replace function public.returning_count(e public.enquiries)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_admin() then
    (select count(*)::int from public.enquiries o
     left join private.enquiry_contacts oc on oc.enquiry_id = o.id
     where o.id <> e.id
       and (o.ig_handle = e.ig_handle
            or oc.phone = (select phone from private.enquiry_contacts where enquiry_id = e.id)))
  end;
$$;

-- Customer details for one enquiry. Every call is written to the audit log (AC-15, AC-23).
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
    'history', (select jsonb_build_object(
                   'enquiries', count(*),
                   'done', count(*) filter (where o.status = 'done'),
                   'no_shows', count(*) filter (where o.status = 'no_show'))
                from public.enquiries o
                left join private.enquiry_contacts oc on oc.enquiry_id = o.id
                where o.id <> e.id and (o.ig_handle = e.ig_handle or oc.phone = contact.phone)),
    'collisions', (select coalesce(jsonb_agg(jsonb_build_object(
                      'enquiry_id', c.enquiry_id, 'ig_handle', o.ig_handle, 'status', c.status, 'kind', c.kind,
                      'theme_title', t.title, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
                      'acknowledged', et.acknowledged_partial) order by c.starts_at), '[]')
                   from private.check_collisions(theme_ids, e.starts_at, e.ends_at, e.id) c
                   join public.enquiries o on o.id = c.enquiry_id
                   join public.themes t on t.id = c.theme_id
                   join public.enquiry_themes et on et.enquiry_id = e.id and et.theme_id = c.theme_id));
end;
$$;

-- Approves a pending enquiry with optional line items (reason + amount, either sign) and a payment
-- deadline. The total is frozen here (spec 1.5.3). Only one overlapping enquiry can be approved at a time.
create or replace function public.approve_enquiry(
  p_enquiry_id uuid, p_version integer, p_line_items jsonb, p_payment_deadline timestamptz)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  e public.enquiries;
  theme_ids uuid[];
  items jsonb := coalesce(p_line_items, '[]'::jsonb);
  lines jsonb;
  new_total integer;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select array_agg(theme_id) into theme_ids from public.enquiry_themes where enquiry_id = p_enquiry_id;
  perform private.lock_themes(theme_ids);
  select * into e from public.enquiries where id = p_enquiry_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if e.version <> p_version then raise exception 'STALE_VERSION' using errcode = 'P0001'; end if;
  if e.status <> 'pending' then raise exception 'INVALID_STATE' using errcode = 'P0001'; end if;

  if p_payment_deadline is null or p_payment_deadline <= now() then
    raise exception 'DEADLINE_PAST' using errcode = 'P0001';
  end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 20
     or exists (select 1 from jsonb_array_elements(items) x
                where char_length(trim(coalesce(x ->> 'reason', ''))) not between 1 and 80
                   or jsonb_typeof(x -> 'amount') is distinct from 'number'
                   or (x ->> 'amount')::numeric <> trunc((x ->> 'amount')::numeric)
                   or abs((x ->> 'amount')::numeric) > 100000) then
    raise exception 'INVALID_LINE_ITEMS' using errcode = 'P0001';
  end if;

  if exists (select 1 from private.check_collisions(theme_ids, e.starts_at, e.ends_at, e.id) c
             where c.status in ('approved', 'payment_submitted')) then
    raise exception 'OVERLAP_APPROVED' using errcode = 'P0001';
  end if;
  if exists (select 1 from private.check_collisions(theme_ids, e.starts_at, e.ends_at, e.id) c
             join public.enquiry_themes et on et.enquiry_id = e.id and et.theme_id = c.theme_id
             where c.kind = 'reserved' and not et.acknowledged_partial) then
    raise exception 'SLOT_RESERVED' using errcode = 'P0001';
  end if;

  lines := (e.quote -> 'lines') || coalesce((
    select jsonb_agg(jsonb_build_object('label', trim(x ->> 'reason'), 'amount', (x ->> 'amount')::int) order by ord)
    from jsonb_array_elements(items) with ordinality a(x, ord)), '[]'::jsonb);
  select sum((l ->> 'amount')::int) into new_total from jsonb_array_elements(lines) l;
  if new_total < 0 then raise exception 'NEGATIVE_TOTAL' using errcode = 'P0001'; end if;

  update public.enquiries
  set status = 'approved', price_lines = lines, total = new_total, payment_deadline = p_payment_deadline,
      reviewed_at = now(), reviewed_by = auth.uid()
  where id = e.id;

  return jsonb_build_object('status', 'approved', 'total', new_total);
end;
$$;

-- Rejects a pending enquiry. The reason is shown on the customer's status page.
create or replace function public.reject_enquiry(p_enquiry_id uuid, p_version integer, p_reason text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  e public.enquiries;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 1 and 1000 then
    raise exception 'REASON_REQUIRED' using errcode = 'P0001';
  end if;
  select * into e from public.enquiries where id = p_enquiry_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if e.version <> p_version then raise exception 'STALE_VERSION' using errcode = 'P0001'; end if;
  if e.status <> 'pending' then raise exception 'INVALID_STATE' using errcode = 'P0001'; end if;

  update public.enquiries
  set status = 'rejected', rejection_reason = trim(p_reason), reviewed_at = now(), reviewed_by = auth.uid()
  where id = e.id;
  return jsonb_build_object('status', 'rejected');
end;
$$;

-- ---------------------------------------------------------------- grants

revoke all on function
  private.hold_kind(public.enquiry_status), private.theme_gap(uuid),
  private.check_collisions(uuid[], timestamptz, timestamptz, uuid),
  private.free_ranges(uuid, timestamptz, timestamptz, uuid), private.ranges_json(tstzmultirange),
  private.theme_bookable_on(uuid, date), private.time_error(text, timestamptz, timestamptz),
  private.new_status_token(), private.lock_themes(uuid[]),
  public.quote_enquiry(text, uuid[], integer, integer, timestamptz, timestamptz),
  public.check_enquiry(text, uuid[], timestamptz, timestamptz, uuid[]),
  public.submit_enquiry(jsonb, text, text[]),
  public.enquiry_status(text),
  public.overlap_count(public.enquiries), public.returning_count(public.enquiries),
  public.admin_enquiry_detail(uuid),
  public.approve_enquiry(uuid, integer, jsonb, timestamptz),
  public.reject_enquiry(uuid, integer, text)
from public, anon, authenticated;

grant execute on function
  public.quote_enquiry(text, uuid[], integer, integer, timestamptz, timestamptz),
  public.check_enquiry(text, uuid[], timestamptz, timestamptz, uuid[]),
  public.enquiry_status(text)
to anon, authenticated;

grant execute on function public.submit_enquiry(jsonb, text, text[]) to service_role;

grant execute on function
  public.overlap_count(public.enquiries), public.returning_count(public.enquiries),
  public.admin_enquiry_detail(uuid),
  public.approve_enquiry(uuid, integer, jsonb, timestamptz),
  public.reject_enquiry(uuid, integer, text)
to authenticated;
