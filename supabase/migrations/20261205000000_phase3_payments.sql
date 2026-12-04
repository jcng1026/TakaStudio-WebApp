-- Phase 3: payments and charges, reservation, address release, expiry, cancellation and extensions
-- (spec 1.5.4, 2.2 AC-07 to AC-09 and AC-17, 2.3). One file on purpose: production applies the whole phase in
-- one transaction or none of it.
--
-- Who reads what (AC-23):
--   * public.charges holds what each booking owes and whether it is paid. Only verified admins read it.
--   * Receipts are private files (uploads bucket, receipts/...). Their paths are in private.charge_receipts and
--     reach admins only through admin_enquiry_detail(), which audits every view.
--   * The studio address, arrival instructions and the payment QR's path are in private.studio_details. The
--     customer's status page returns the address only inside the release window (release_window()) and the QR
--     only while something is unpaid.
--   * Receipts are sent by the payment-proof Edge Function (service role) through submit_payment_proof().
--   * Approved enquiries past their payment deadline expire every minute (pg_cron, expire_overdue()).

-- ---------------------------------------------------------------- settings

alter table public.studio_settings
  add column proofs_per_link_day smallint not null default 10 check (proofs_per_link_day > 0);

-- The address, arrival instructions, maps link and the DuitNow QR (a file in the public media bucket under a
-- name nobody can guess; anonymous visitors cannot list that bucket). Set by SQL until the settings page.
create table private.studio_details (
  id boolean primary key default true check (id),
  address text check (char_length(address) between 1 and 500),
  arrival_instructions text not null default '' check (char_length(arrival_instructions) <= 2000),
  maps_url text check (maps_url ~ '^https://[^\s]+$' and char_length(maps_url) <= 500),
  payment_qr_path text check (payment_qr_path ~ '^payment/[A-Za-z0-9_-]{16,64}\.(webp|png)$'),
  updated_at timestamptz not null default now()
);
create trigger studio_details_audit after insert or update or delete on private.studio_details
for each row execute function private.audit_row();
insert into private.studio_details default values;

-- Messages for the new outcomes ({status_link} leads to the address once reserved; never the address itself).
alter table public.message_templates drop constraint message_templates_key_check;
alter table public.message_templates
  add constraint message_templates_key_check check (key in ('received', 'approved', 'rejected', 'reserved', 'cancelled'));
insert into public.message_templates (key, label, body) values
('reserved', 'Reserved', 'Hi {name}, your payment is confirmed and {date}, {time} is reserved for you. The address and arrival instructions are on your status page: {status_link}'),
('cancelled', 'Cancelled', 'Hi {name}, your booking for {date}, {time} has been cancelled. The reason is on your status page: {status_link}');

-- ---------------------------------------------------------------- enquiries: reservation and cancellation

alter table public.enquiries
  add column reserved_at timestamptz,
  add column cancel_reason text check (char_length(cancel_reason) between 1 and 1000),
  add column cancelled_at timestamptz,
  add constraint enquiries_cancelled_has_reason check (status <> 'cancelled' or cancel_reason is not null);

-- ---------------------------------------------------------------- charges (spec 1.5.4 "Charges per booking")

create type public.charge_kind as enum ('booking', 'extension');
-- void: no longer owed because the enquiry expired or was cancelled before it was paid.
create type public.charge_status as enum ('unpaid', 'proof_uploaded', 'paid', 'void');
create type public.payment_method as enum ('duitnow', 'cash');

create table public.charges (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  kind public.charge_kind not null,
  label text not null check (char_length(label) between 1 and 80),
  amount integer not null check (amount between 0 and 1000000),
  status public.charge_status not null default 'unpaid',
  method public.payment_method,
  proof_uploaded_at timestamptz,
  paid_at timestamptz,
  paid_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  check ((status = 'paid') = (method is not null and paid_at is not null))
);
alter table public.charges enable row level security;
create index charges_enquiry_idx on public.charges (enquiry_id);
create index charges_open_idx on public.charges (status) where status in ('unpaid', 'proof_uploaded');
create unique index charges_one_booking_idx on public.charges (enquiry_id) where kind = 'booking';

create trigger charges_touch before update on public.charges
for each row execute function private.touch_updated_at();
create trigger charges_audit after insert or update or delete on public.charges
for each row execute function private.audit_row();

create policy "admins read charges" on public.charges for select to authenticated using (public.is_admin());

-- The latest receipt for a charge. Replacing it returns the old file's path so the function can delete it.
create table private.charge_receipts (
  charge_id uuid primary key references public.charges (id) on delete cascade,
  storage_path text not null unique check (storage_path ~ '^receipts/[0-9a-f-]{36}\.webp$'),
  uploaded_at timestamptz not null default now()
);
create trigger charge_receipts_audit after insert or update or delete on private.charge_receipts
for each row execute function private.audit_row();

-- Approval creates the booking's charge for the frozen total (AC-07).
create or replace function private.create_booking_charge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.charges (enquiry_id, kind, label, amount, created_by)
  values (new.id, 'booking', 'Booking', new.total, auth.uid())
  on conflict do nothing;
  return new;
end;
$$;
create trigger enquiries_booking_charge after update of status on public.enquiries
for each row when (old.status = 'pending' and new.status = 'approved')
execute function private.create_booking_charge();

-- Approvals made before this migration get their charge now.
insert into public.charges (enquiry_id, kind, label, amount, created_by)
select e.id, 'booking', 'Booking', e.total, e.reviewed_by
from public.enquiries e
where e.status = 'approved' and not exists (select 1 from public.charges c where c.enquiry_id = e.id);

-- Unpaid charges of an enquiry that ends without payment are no longer owed.
create or replace function private.void_open_charges(p_enquiry_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  update public.charges set status = 'void'
  where enquiry_id = any(p_enquiry_ids) and status in ('unpaid', 'proof_uploaded');
$$;

-- ---------------------------------------------------------------- address release (AC-08)

-- True only while the booking holds its reservation and until 24 hours after it ends.
create or replace function private.release_window(e public.enquiries)
returns boolean
language sql
stable
set search_path = ''
as $$
  select e.status in ('reserved', 'awaiting_closeout') and now() < e.ends_at + interval '24 hours';
$$;

-- ---------------------------------------------------------------- customer status page (AC-04, AC-07, AC-08)

-- Phase 2's status page plus charges, the payment QR while anything is unpaid, the address inside the release
-- window, and the cancellation reason. Unknown tokens raise NOT_FOUND.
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
  details private.studio_details;
  theme_ids uuid[];
  overlapping integer;
  open_charges boolean;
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
  select * into details from private.studio_details;
  select array_agg(theme_id) into theme_ids from public.enquiry_themes where enquiry_id = e.id;
  select count(distinct c.enquiry_id) into overlapping
  from private.check_collisions(theme_ids, e.starts_at, e.ends_at, e.id) c where c.kind = 'enquired';
  open_charges := e.status in ('approved', 'payment_submitted', 'reserved', 'awaiting_closeout')
                  and exists (select 1 from public.charges
                              where enquiry_id = e.id and status in ('unpaid', 'proof_uploaded'));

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
    'charges', (select coalesce(jsonb_agg(jsonb_build_object(
                   'id', c.id, 'kind', c.kind, 'label', c.label, 'amount', c.amount, 'status', c.status)
                   order by c.created_at), '[]')
                from public.charges c where c.enquiry_id = e.id and c.status <> 'void'),
    'payment', case when open_charges then jsonb_build_object('qr_path', details.payment_qr_path) end,
    'payment_deadline', e.payment_deadline,
    'rejection_reason', e.rejection_reason,
    'cancel_reason', e.cancel_reason,
    'notices', case when e.status in ('pending', 'approved') and overlapping > 0
                    then jsonb_build_array(jsonb_build_object('kind', 'overlap', 'count', overlapping))
                    else '[]'::jsonb end,
    'submitted_at', e.submitted_at)
    -- The address key exists only inside the release window (AC-08, NT-17).
    || case when private.release_window(e)
            then jsonb_build_object('address', jsonb_build_object(
                   'text', details.address,
                   'instructions', details.arrival_instructions,
                   'maps_url', details.maps_url))
            else '{}'::jsonb end;
end;
$$;

-- ---------------------------------------------------------------- receipts (AC-07, NT-18, NT-19, EC-14)

-- Records a receipt the payment-proof Edge Function has already uploaded. The enquiry row is locked, so a
-- receipt and the expiry job cannot both win (EC-14): after expiry the charge is void and the receipt is
-- refused. A first receipt moves an Approved enquiry to Payment submitted, which stops the deadline.
create or replace function public.submit_payment_proof(p_token text, p_charge_id uuid, p_path text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  e public.enquiries;
  c public.charges;
  old_path text;
  new_status public.enquiry_status;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32}$' then raise exception 'NOT_FOUND'; end if;
  if p_path is null or p_path !~ '^receipts/[0-9a-f-]{36}\.webp$' then raise exception 'VALIDATION'; end if;

  select en.* into e
  from private.enquiry_contacts ct join public.enquiries en on en.id = ct.enquiry_id
  where ct.status_token = p_token
  for update of en;
  if not found then raise exception 'NOT_FOUND'; end if;

  if not private.hit_rate_limit('proof:' || p_token,
                                (select proofs_per_link_day from public.studio_settings), interval '1 day') then
    raise exception 'RATE_LIMITED';
  end if;

  select * into c from public.charges where id = p_charge_id and enquiry_id = e.id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  -- Past the deadline the enquiry is expired even if the minute job has not run yet (EC-14, EC-16).
  if c.status not in ('unpaid', 'proof_uploaded')
     or e.status not in ('approved', 'payment_submitted', 'reserved', 'awaiting_closeout')
     or (e.status = 'approved' and e.payment_deadline <= now()) then
    raise exception 'CHARGE_NOT_UNPAID';
  end if;

  select storage_path into old_path from private.charge_receipts where charge_id = c.id;
  insert into private.charge_receipts (charge_id, storage_path) values (c.id, p_path)
  on conflict (charge_id) do update set storage_path = excluded.storage_path, uploaded_at = now();
  update public.charges set status = 'proof_uploaded', proof_uploaded_at = now() where id = c.id;

  new_status := case when e.status = 'approved' then 'payment_submitted'::public.enquiry_status else e.status end;
  if new_status <> e.status then
    update public.enquiries set status = new_status where id = e.id;
  end if;

  return jsonb_build_object('charge_status', 'proof_uploaded', 'enquiry_status', new_status, 'old_path', old_path);
end;
$$;

-- ---------------------------------------------------------------- mark paid and reserve (AC-07, EC-13, EC-22)

-- Marks one charge paid. Paying the booking charge of an Approved or Payment submitted enquiry reserves it and
-- turns overlapping Pending enquiries into Slot taken, all in one transaction. Themes are locked first, so two
-- admins paying overlapping bookings at once get one Reserved and one SLOT_RESERVED.
create or replace function public.mark_charge_paid(p_charge_id uuid, p_version integer, p_method public.payment_method)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c public.charges;
  e public.enquiries;
  theme_ids uuid[];
  taken uuid[] := '{}';
  reserves boolean;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_method is null then raise exception 'VALIDATION' using errcode = 'P0001'; end if;
  select * into c from public.charges where id = p_charge_id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  select array_agg(theme_id) into theme_ids from public.enquiry_themes where enquiry_id = c.enquiry_id;
  perform private.lock_themes(theme_ids);
  select * into e from public.enquiries where id = c.enquiry_id for update;
  select * into c from public.charges where id = p_charge_id for update;

  if c.version <> p_version then raise exception 'STALE_VERSION' using errcode = 'P0001'; end if;
  if c.status = 'paid' then raise exception 'ALREADY_PAID' using errcode = 'P0001'; end if;
  if c.status = 'void' or e.status not in ('approved', 'payment_submitted', 'reserved', 'awaiting_closeout') then
    raise exception 'INVALID_STATE' using errcode = 'P0001';
  end if;

  reserves := c.kind = 'booking' and e.status in ('approved', 'payment_submitted');
  if reserves then
    if exists (select 1 from private.check_collisions(theme_ids, e.starts_at, e.ends_at, e.id) x
               join public.enquiry_themes et on et.enquiry_id = e.id and et.theme_id = x.theme_id
               where x.kind = 'reserved' and not et.acknowledged_partial) then
      raise exception 'SLOT_RESERVED' using errcode = 'P0001';
    end if;
    update public.enquiries set status = 'reserved', reserved_at = now() where id = e.id;
    with taken_rows as (
      update public.enquiries o set status = 'slot_taken'
      where o.status = 'pending'
        and o.id in (select x.enquiry_id from private.check_collisions(theme_ids, e.starts_at, e.ends_at, e.id) x)
      returning o.id)
    select coalesce(array_agg(id), '{}') into taken from taken_rows;
  end if;

  update public.charges set status = 'paid', method = p_method, paid_at = now(), paid_by = auth.uid()
  where id = c.id;

  return jsonb_build_object('charge_status', 'paid',
                            'enquiry_status', case when reserves then 'reserved' else e.status::text end,
                            'slot_taken_ids', to_jsonb(taken));
end;
$$;

-- ---------------------------------------------------------------- cancellation

-- Cancels an Approved, Payment submitted or Reserved booking with a reason the customer sees. Pending enquiries
-- are rejected instead. Unpaid charges are voided; paid ones stay paid (refunds are handled outside the app).
create or replace function public.cancel_enquiry(p_enquiry_id uuid, p_version integer, p_reason text)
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
  if e.status not in ('approved', 'payment_submitted', 'reserved', 'awaiting_closeout') then
    raise exception 'INVALID_STATE' using errcode = 'P0001';
  end if;

  update public.enquiries set status = 'cancelled', cancel_reason = trim(p_reason), cancelled_at = now()
  where id = e.id;
  perform private.void_open_charges(array[e.id]);
  return jsonb_build_object('status', 'cancelled');
end;
$$;

-- ---------------------------------------------------------------- extensions (AC-17)

-- Adds time to a Reserved booking as a new charge at the adult or student extra-hour rate (the dearest theme's,
-- like the quote). Time other bookings hold is reported as COLLISION unless the admin overrides it.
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
           'starts_at', x.starts_at, 'ends_at', x.ends_at)), '[]')
    into collisions
  from private.check_collisions(theme_ids, e.ends_at, new_end, e.id) x
  join public.enquiries o on o.id = x.enquiry_id;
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

-- ---------------------------------------------------------------- expiry (AC-09, EC-16)

create table private.job_runs (
  job text primary key,
  last_run_at timestamptz not null
);

-- Approved enquiries whose deadline has been reached expire, their time is freed and unpaid charges are voided.
-- Runs every minute from pg_cron (no signed-in user) and from the admin "Expire overdue now" button.
create or replace function public.expire_overdue()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  expired_ids uuid[];
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  with expired as (
    update public.enquiries set status = 'expired'
    where status = 'approved' and payment_deadline <= now()
    returning id)
  select coalesce(array_agg(id), '{}') into expired_ids from expired;
  perform private.void_open_charges(expired_ids);

  insert into private.job_runs (job, last_run_at) values ('expire_overdue', now())
  on conflict (job) do update set last_run_at = excluded.last_run_at;
  return cardinality(expired_ids);
end;
$$;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('expire-overdue', '* * * * *', 'select public.expire_overdue()');

-- The health check also reports when the expiry job last ran, so a stopped job shows on /health.
create or replace function public.health()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('status', 'ok', 'db_time', now(),
                            'expiry_job_ran_at', (select last_run_at from private.job_runs where job = 'expire_overdue'));
$$;

-- ---------------------------------------------------------------- admin

-- Receipts join the audited customer details (AC-15, AC-23).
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
                      'theme_title', t.title, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
                      'acknowledged', et.acknowledged_partial) order by c.starts_at), '[]')
                   from private.check_collisions(theme_ids, e.starts_at, e.ends_at, e.id) c
                   join public.enquiries o on o.id = c.enquiry_id
                   join public.themes t on t.id = c.theme_id
                   join public.enquiry_themes et on et.enquiry_id = e.id and et.theme_id = c.theme_id));
end;
$$;

-- What the studio still has to set up before customers can pay and find the studio (EC-04).
create or replace function public.admin_setup_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return (select jsonb_build_object('payment_qr', payment_qr_path is not null, 'address', address is not null)
          from private.studio_details);
end;
$$;

-- ---------------------------------------------------------------- grants

revoke all on function
  private.create_booking_charge(), private.void_open_charges(uuid[]), private.release_window(public.enquiries),
  public.submit_payment_proof(text, uuid, text),
  public.mark_charge_paid(uuid, integer, public.payment_method),
  public.cancel_enquiry(uuid, integer, text),
  public.extend_booking(uuid, integer, integer, text, boolean),
  public.expire_overdue(),
  public.admin_setup_status()
from public, anon, authenticated;

grant execute on function public.submit_payment_proof(text, uuid, text) to service_role;
grant execute on function
  public.mark_charge_paid(uuid, integer, public.payment_method),
  public.cancel_enquiry(uuid, integer, text),
  public.extend_booking(uuid, integer, integer, text, boolean),
  public.expire_overdue(),
  public.admin_setup_status()
to authenticated;
