-- Booking CRM (admin only): staff, vendors, drivers, quotations, documents, payments, charges and tasks.
-- Every table here is private: row-level security on, no grants to anon or authenticated. Server code uses the
-- service role behind requireAdmin() permission checks.

-- ---------------------------------------------------------------------------
-- Staff logins (the ADMIN_EMAIL owner login from the environment keeps working alongside these)
-- ---------------------------------------------------------------------------
create table staff_users (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  full_name text not null,
  phone text,
  role text not null check (role in ('owner', 'accounts', 'sales')),
  password_hash text not null,
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Vendors, their rates and drivers
-- ---------------------------------------------------------------------------
create table vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_person text,
  phone text,
  whatsapp text,
  email citext,
  city text,
  address text,
  gstin text,
  pan text,
  bank_details text,
  upi_id text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table vendor_rates (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors (id) on delete cascade,
  model_id uuid not null references vehicle_models (id) on delete cascade,
  trip_type trip_type not null,
  per_km numeric(10, 2),
  min_km_per_day int not null default 0,
  min_km_one_way int not null default 0,
  driver_allowance_per_day numeric(10, 2) not null default 0,
  night_allowance numeric(10, 2) not null default 0,
  package_label text,
  package_hours int,
  package_km int,
  package_price numeric(10, 2),
  airport_price numeric(10, 2),
  airport_included_km int,
  extra_km_rate numeric(10, 2),
  extra_hour_rate numeric(10, 2),
  effective_from date not null default current_date,
  effective_to date,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (effective_to is null or effective_to >= effective_from)
);
create index vendor_rates_lookup_idx on vendor_rates (model_id, trip_type, vendor_id);

create table drivers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  license_no text,
  vendor_id uuid references vendors (id) on delete set null, -- null = the company's own driver
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Customers, enquiries and bookings: CRM fields
-- ---------------------------------------------------------------------------
alter table guest_leads
  add column company text,
  add column billing_address text,
  add column gstin text,
  add column state text,
  add column state_code text;

alter table enquiries
  add column assigned_to uuid references staff_users (id) on delete set null,
  add column next_follow_up_at timestamptz,
  add column lost_reason text,
  add column passenger_count int check (passenger_count between 1 and 100),
  add column model_id uuid references vehicle_models (id) on delete set null,
  add column service_type text check (service_type in ('airport', 'local', 'round_trip', 'one_way', 'package', 'custom')),
  add column created_by text,
  add column is_test boolean not null default false;
create index enquiries_follow_up_idx on enquiries (next_follow_up_at) where status in ('new', 'contacted', 'quoted');

alter table bookings
  add column service_type text check (service_type in ('airport', 'local', 'round_trip', 'one_way', 'package', 'custom')),
  add column source text not null default 'website',
  add column created_by text,
  add column passenger_count int check (passenger_count between 1 and 100),
  add column billing_name text,
  add column billing_company text,
  add column billing_address text,
  add column billing_gstin text,
  add column billing_state text,
  add column billing_state_code text,
  add column trip_details jsonb not null default '{}'::jsonb, -- flight, package, inclusions, custom description
  add column customer_total numeric(12, 2),                    -- agreed price including GST
  add column quotation_id uuid,
  add column vendor_id uuid references vendors (id) on delete set null,
  add column vendor_cost numeric(12, 2),
  add column vehicle_reg text,                                -- vendor vehicle number; own vehicles use vehicle_id
  add column driver_id uuid references drivers (id) on delete set null,
  add column driver_name text,
  add column driver_phone text,
  add column trip_started_at timestamptz,
  add column trip_ended_at timestamptz,
  add column start_km int check (start_km >= 0),
  add column end_km int check (end_km >= 0),
  add column cancellation_reason text,
  add column cancellation_charge numeric(12, 2),
  add column settled_at timestamptz,
  add column is_test boolean not null default false,
  add column voucher_token text unique,                      -- share link for the booking voucher
  add constraint bookings_km_order check (end_km is null or start_km is null or end_km >= start_km);
update bookings set service_type = trip_type::text where service_type is null;
create index bookings_vendor_idx on bookings (vendor_id) where vendor_id is not null;

-- Website bookings don't send a service type: take it from the trip type.
create or replace function bookings_default_service_type() returns trigger language plpgsql set search_path = public as $$
begin
  if new.service_type is null then new.service_type := new.trip_type::text; end if;
  return new;
end $$;
create trigger bookings_service_type before insert on bookings for each row execute function bookings_default_service_type();

-- One physical vehicle still can't hold two overlapping active trips, now including trips under way.
alter table bookings drop constraint bookings_no_vehicle_overlap;
alter table bookings add constraint bookings_no_vehicle_overlap exclude using gist (
  vehicle_id with =,
  tstzrange(start_at, end_at, '[]') with &&
) where (vehicle_id is not null and status in ('confirmed', 'assigned', 'in_progress'));

alter table booking_events add column actor_email text;

-- ---------------------------------------------------------------------------
-- Quotations and documents (proforma, tax invoice, credit note, debit note)
-- ---------------------------------------------------------------------------
create table quotations (
  id uuid primary key default gen_random_uuid(),
  number text unique,
  enquiry_id uuid references enquiries (id) on delete set null,
  booking_id uuid references bookings (id) on delete set null,
  lead_id uuid references guest_leads (id) on delete set null,
  customer_name text not null,
  customer_phone text,
  customer_email citext,
  service_type text not null check (service_type in ('airport', 'local', 'round_trip', 'one_way', 'package', 'custom')),
  model_id uuid references vehicle_models (id) on delete set null,
  trip jsonb not null default '{}'::jsonb,
  lines jsonb not null default '[]'::jsonb,
  discount numeric(12, 2) not null default 0,
  taxable numeric(12, 2) not null default 0,
  gst_rate numeric(5, 2) not null default 0,
  tax numeric(12, 2) not null default 0,
  total numeric(12, 2) not null default 0,
  valid_until date,
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'rejected', 'expired')),
  notes text,
  share_token text unique,
  is_test boolean not null default false,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quotations_enquiry_idx on quotations (enquiry_id);
alter table bookings add constraint bookings_quotation_fk foreign key (quotation_id) references quotations (id) on delete set null;

create table documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('proforma', 'invoice', 'credit_note', 'debit_note')),
  number text unique,
  booking_id uuid not null references bookings (id) on delete restrict,
  parent_id uuid references documents (id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'issued', 'cancelled')),
  doc_date date not null default current_date,
  data jsonb not null default '{}'::jsonb, -- frozen snapshot of everything printed
  taxable numeric(12, 2) not null default 0,
  cgst numeric(12, 2) not null default 0,
  sgst numeric(12, 2) not null default 0,
  igst numeric(12, 2) not null default 0,
  round_off numeric(6, 2) not null default 0,
  total numeric(12, 2) not null default 0,
  share_token text unique,
  issued_at timestamptz,
  issued_by text,
  cancelled_at timestamptz,
  cancelled_by text,
  cancel_reason text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index documents_booking_idx on documents (booking_id, created_at);
create index documents_status_idx on documents (kind, status, doc_date desc);

-- Issued documents are frozen. Only the status may move to cancelled (with its reason) and a share link may be added.
-- Drafts and documents of test bookings may be deleted; issued ones are corrected with credit or debit notes.
create or replace function documents_guard() returns trigger language plpgsql set search_path = public as $$
declare v_test boolean;
begin
  if tg_op = 'DELETE' then
    if old.status = 'draft' then return old; end if;
    select is_test into v_test from bookings where id = old.booking_id;
    if coalesce(v_test, false) then return old; end if;
    raise exception 'DOCUMENT_LOCKED: issued documents cannot be deleted. Issue a credit note instead.';
  end if;
  if old.status = 'draft' then return new; end if;
  if (new.kind, new.number, new.booking_id, new.parent_id, new.doc_date, new.data, new.taxable, new.cgst, new.sgst, new.igst,
      new.round_off, new.total, new.issued_at, new.issued_by)
     is distinct from
     (old.kind, old.number, old.booking_id, old.parent_id, old.doc_date, old.data, old.taxable, old.cgst, old.sgst, old.igst,
      old.round_off, old.total, old.issued_at, old.issued_by) then
    raise exception 'DOCUMENT_LOCKED: issued documents cannot be edited. Issue a credit or debit note instead.';
  end if;
  if old.status = 'cancelled' and new.status <> 'cancelled' then
    raise exception 'DOCUMENT_LOCKED: a cancelled document stays cancelled.';
  end if;
  if new.status = 'draft' then
    raise exception 'DOCUMENT_LOCKED: an issued document cannot return to draft.';
  end if;
  return new;
end $$;
create trigger documents_guard before update or delete on documents for each row execute function documents_guard();

-- Number series per financial year, e.g. "TTB/26-27" → 1, 2, 3 …
create table document_counters (
  series text primary key,
  last_value int not null default 0
);

create or replace function next_document_number(p_series text) returns int
language sql security definer set search_path = public as $$
  insert into document_counters (series, last_value) values (p_series, 1)
  on conflict (series) do update set last_value = document_counters.last_value + 1
  returning last_value;
$$;

-- Bookings created by staff use the same reference format as website bookings.
create or replace function next_booking_reference() returns text
language sql security definer set search_path = public as $$
  select 'TIB' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || lpad(nextval('booking_ref_seq')::text, 5, '0');
$$;

-- ---------------------------------------------------------------------------
-- Money: customer payments and refunds, vendor payments, trip charges
-- ---------------------------------------------------------------------------
create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings (id) on delete restrict,
  document_id uuid references documents (id) on delete set null,
  kind text not null check (kind in ('advance', 'balance', 'other', 'refund')),
  amount numeric(12, 2) not null check (amount > 0),
  paid_on date not null default current_date,
  mode text not null check (mode in ('cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other')),
  reference text,
  notes text,
  receipt_number text unique,
  share_token text unique,
  voided_at timestamptz,
  voided_by text,
  void_reason text,
  created_by text,
  created_at timestamptz not null default now()
);
create index payments_booking_idx on payments (booking_id, paid_on);
create index payments_date_idx on payments (paid_on desc);

create table vendor_payments (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references vendors (id) on delete restrict,
  booking_id uuid references bookings (id) on delete set null,
  amount numeric(12, 2) not null check (amount > 0),
  paid_on date not null default current_date,
  mode text not null check (mode in ('cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other')),
  reference text,
  notes text,
  voided_at timestamptz,
  voided_by text,
  void_reason text,
  created_by text,
  created_at timestamptz not null default now()
);
create index vendor_payments_vendor_idx on vendor_payments (vendor_id, paid_on desc);
create index vendor_payments_booking_idx on vendor_payments (booking_id);

-- Payments can't be edited or deleted (test bookings excepted). A mistake is voided with a reason and recorded again.
create or replace function payments_guard() returns trigger language plpgsql set search_path = public as $$
declare v_test boolean := false;
begin
  if old.booking_id is not null then
    select coalesce(is_test, false) into v_test from bookings where id = old.booking_id;
  end if;
  if tg_op = 'DELETE' then
    if v_test then return old; end if;
    raise exception 'PAYMENT_LOCKED: payments cannot be deleted. Void the payment instead.';
  end if;
  if (to_jsonb(new) - array['voided_at', 'voided_by', 'void_reason', 'notes', 'share_token'])
     is distinct from (to_jsonb(old) - array['voided_at', 'voided_by', 'void_reason', 'notes', 'share_token']) then
    raise exception 'PAYMENT_LOCKED: payments cannot be edited. Void it and record the payment again.';
  end if;
  if old.voided_at is not null and new.voided_at is null then
    raise exception 'PAYMENT_LOCKED: a voided payment stays voided.';
  end if;
  return new;
end $$;
create trigger payments_guard before update or delete on payments for each row execute function payments_guard();
create trigger vendor_payments_guard before update or delete on vendor_payments for each row execute function payments_guard();

-- Charges added during or after the trip. bill_customer adds them to the invoice; cost_to says who bears the cost:
-- 'vendor' (we owe the vendor), 'company' (we paid it ourselves), 'none' (pass-through, not our cost).
create table booking_charges (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings (id) on delete cascade,
  kind text not null check (kind in ('extra_km', 'extra_hour', 'driver_allowance', 'night_allowance', 'toll', 'parking', 'permit', 'waiting', 'other')),
  description text,
  qty numeric(10, 2) not null default 1,
  rate numeric(12, 2) not null default 0,
  amount numeric(12, 2) not null check (amount >= 0),
  bill_customer boolean not null default true,
  cost_to text not null default 'none' check (cost_to in ('none', 'vendor', 'company')),
  created_by text,
  created_at timestamptz not null default now()
);
create index booking_charges_booking_idx on booking_charges (booking_id);

-- ---------------------------------------------------------------------------
-- Tasks and follow-ups
-- ---------------------------------------------------------------------------
create table tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  notes text,
  kind text not null default 'follow_up' check (kind in ('follow_up', 'call', 'payment', 'document', 'other')),
  priority text not null default 'normal' check (priority in ('normal', 'high')),
  status text not null default 'open' check (status in ('open', 'done')),
  due_at timestamptz,
  assigned_to uuid references staff_users (id) on delete set null,
  enquiry_id uuid references enquiries (id) on delete cascade,
  booking_id uuid references bookings (id) on delete cascade,
  completed_at timestamptz,
  completed_by text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_open_idx on tasks (status, due_at);
create index tasks_assignee_idx on tasks (assigned_to, status, due_at);

-- ---------------------------------------------------------------------------
-- Status changes for the full workflow
-- ---------------------------------------------------------------------------
create or replace function move_booking(p_booking uuid, p_to booking_status, p_actor text, p_note text)
returns booking_status language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;

  if not (
    (b.status = 'pending_confirmation' and p_to in ('confirmed', 'declined', 'cancelled')) or
    (b.status = 'confirmed' and p_to in ('assigned', 'cancelled')) or
    (b.status = 'assigned' and p_to in ('in_progress', 'completed', 'confirmed', 'cancelled')) or
    (b.status = 'in_progress' and p_to in ('completed', 'cancelled'))
  ) then
    raise exception 'INVALID_TRANSITION % -> %', b.status, p_to;
  end if;
  if p_to = 'assigned' and b.vehicle_id is null and coalesce(b.vehicle_reg, '') = '' then raise exception 'VEHICLE_REQUIRED'; end if;
  if p_to = 'assigned' and coalesce(b.driver_name, '') = '' then raise exception 'DRIVER_REQUIRED'; end if;

  update bookings set
    status = p_to,
    -- Back to confirmed = unassign: the vehicle and driver are released, the vendor stays.
    vehicle_id = case when p_to = 'confirmed' then null else vehicle_id end,
    vehicle_reg = case when p_to = 'confirmed' then null else vehicle_reg end,
    driver_id = case when p_to = 'confirmed' then null else driver_id end,
    driver_name = case when p_to = 'confirmed' then null else driver_name end,
    driver_phone = case when p_to = 'confirmed' then null else driver_phone end,
    confirmed_at = case when p_to = 'confirmed' and confirmed_at is null then now() else confirmed_at end,
    trip_started_at = case when p_to = 'in_progress' and trip_started_at is null then now() else trip_started_at end,
    trip_ended_at = case when p_to = 'completed' and trip_ended_at is null then now() else trip_ended_at end,
    cancelled_at = case when p_to in ('cancelled', 'declined') then now() else cancelled_at end,
    completed_at = case when p_to = 'completed' then now() else completed_at end
  where id = p_booking;

  insert into booking_events (booking_id, from_status, to_status, note, actor_email) values (p_booking, b.status, p_to, p_note, p_actor);
  return b.status;
end $$;

-- ---------------------------------------------------------------------------
-- Per-booking money summary
-- ---------------------------------------------------------------------------
create view booking_finance with (security_invoker = true) as
select
  b.id as booking_id,
  coalesce(d.billed, 0)::numeric(12, 2) as billed,
  coalesce(d.revenue, 0)::numeric(12, 2) as revenue,
  -- What the customer owes: the tax invoice once issued, otherwise the agreed price.
  coalesce(case when d.invoices > 0 then d.billed end, b.customer_total, b.fare_total, 0)::numeric(12, 2) as expected_total,
  coalesce(p.received, 0)::numeric(12, 2) as received,
  coalesce(p.refunded, 0)::numeric(12, 2) as refunded,
  (coalesce(case when d.invoices > 0 then d.billed end, b.customer_total, b.fare_total, 0)
    - coalesce(p.received, 0) + coalesce(p.refunded, 0))::numeric(12, 2) as balance_due,
  (coalesce(b.vendor_cost, 0) + coalesce(c.vendor_extra, 0))::numeric(12, 2) as vendor_payable,
  coalesce(v.paid, 0)::numeric(12, 2) as vendor_paid,
  (coalesce(b.vendor_cost, 0) + coalesce(c.vendor_extra, 0) - coalesce(v.paid, 0))::numeric(12, 2) as vendor_balance,
  coalesce(c.company_cost, 0)::numeric(12, 2) as company_cost,
  (coalesce(d.revenue, 0) - coalesce(b.vendor_cost, 0) - coalesce(c.vendor_extra, 0) - coalesce(c.company_cost, 0))::numeric(12, 2) as profit
from bookings b
left join lateral (
  select
    count(*) filter (where kind = 'invoice') as invoices,
    sum(case when kind = 'credit_note' then -total else total end) as billed,
    sum(case when kind = 'credit_note' then -taxable else taxable end) as revenue
  from documents
  where booking_id = b.id and status = 'issued' and kind in ('invoice', 'debit_note', 'credit_note')
) d on true
left join lateral (
  select
    sum(amount) filter (where kind <> 'refund') as received,
    sum(amount) filter (where kind = 'refund') as refunded
  from payments where booking_id = b.id and voided_at is null
) p on true
left join lateral (
  select
    sum(amount) filter (where cost_to = 'vendor') as vendor_extra,
    sum(amount) filter (where cost_to = 'company') as company_cost
  from booking_charges where booking_id = b.id
) c on true
left join lateral (
  select sum(amount) as paid from vendor_payments where booking_id = b.id and voided_at is null
) v on true;

-- ---------------------------------------------------------------------------
-- Test data: one step removes every test booking and enquiry with their documents and payments
-- ---------------------------------------------------------------------------
create or replace function purge_test_data() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from documents where parent_id is not null and booking_id in (select id from bookings where is_test);
  delete from documents where booking_id in (select id from bookings where is_test);
  delete from payments where booking_id in (select id from bookings where is_test);
  delete from vendor_payments where booking_id in (select id from bookings where is_test);
  delete from quotations where is_test or booking_id in (select id from bookings where is_test);
  delete from bookings where is_test;
  get diagnostics n = row_count;
  delete from enquiries where is_test;
  delete from document_counters where series like 'TEST-%';
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Indexes for foreign keys not covered above (lookups and deletes stay fast as data grows)
-- ---------------------------------------------------------------------------
create index vendor_rates_vendor_idx on vendor_rates (vendor_id);
create index drivers_vendor_idx on drivers (vendor_id);
create index enquiries_assigned_idx on enquiries (assigned_to);
create index enquiries_model_idx on enquiries (model_id);
create index bookings_quotation_idx on bookings (quotation_id);
create index bookings_driver_idx on bookings (driver_id);
create index quotations_booking_idx on quotations (booking_id);
create index quotations_lead_idx on quotations (lead_id);
create index quotations_model_idx on quotations (model_id);
create index documents_parent_idx on documents (parent_id);
create index payments_document_idx on payments (document_id);
create index tasks_enquiry_idx on tasks (enquiry_id);
create index tasks_booking_idx on tasks (booking_id);

-- ---------------------------------------------------------------------------
-- Housekeeping: updated_at, row-level security, function access
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['staff_users', 'vendors', 'vendor_rates', 'drivers', 'quotations', 'documents', 'tasks'] loop
    execute format('create trigger %I_updated_at before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
  foreach t in array array['staff_users', 'vendors', 'vendor_rates', 'drivers', 'quotations', 'documents', 'document_counters',
                           'payments', 'vendor_payments', 'booking_charges', 'tasks'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
end $$;
revoke all on booking_finance from anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array['next_document_number(text)', 'next_booking_reference()', 'move_booking(uuid,booking_status,text,text)',
                           'purge_test_data()'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
