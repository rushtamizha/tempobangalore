-- Driver payments: money paid to our own drivers (friends or freelancers driving our vehicles), per trip or for a
-- period. Like vendor payments, they are never edited or deleted; a wrong entry is voided and entered again.
-- Private like the other CRM tables: row-level security on, no grants; server code uses the service role.
create table driver_payments (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references drivers (id) on delete restrict,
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
create index driver_payments_driver_idx on driver_payments (driver_id, paid_on desc);
create index driver_payments_booking_idx on driver_payments (booking_id) where booking_id is not null;
alter table driver_payments enable row level security;
alter table driver_payments force row level security;
revoke all on driver_payments from anon, authenticated;

-- A trip's profit also takes off what was paid to drivers for that trip. driver_paid is added as the last column.
create or replace view booking_finance with (security_invoker = true) as
select
  b.id as booking_id,
  coalesce(d.billed, 0)::numeric(12, 2) as billed,
  coalesce(d.revenue, 0)::numeric(12, 2) as revenue,
  (case when d.finals > 0 then coalesce(d.billed, 0)
        else greatest(coalesce(b.customer_total, b.fare_total, 0), coalesce(d.billed, 0)) end)::numeric(12, 2) as expected_total,
  coalesce(p.received, 0)::numeric(12, 2) as received,
  coalesce(p.refunded, 0)::numeric(12, 2) as refunded,
  ((case when d.finals > 0 then coalesce(d.billed, 0)
         else greatest(coalesce(b.customer_total, b.fare_total, 0), coalesce(d.billed, 0)) end)
    - coalesce(p.received, 0) + coalesce(p.refunded, 0))::numeric(12, 2) as balance_due,
  (coalesce(b.vendor_cost, 0) + coalesce(c.vendor_extra, 0))::numeric(12, 2) as vendor_payable,
  coalesce(v.paid, 0)::numeric(12, 2) as vendor_paid,
  (coalesce(b.vendor_cost, 0) + coalesce(c.vendor_extra, 0) - coalesce(v.paid, 0))::numeric(12, 2) as vendor_balance,
  coalesce(c.company_cost, 0)::numeric(12, 2) as company_cost,
  (coalesce(d.revenue, 0) - coalesce(b.vendor_cost, 0) - coalesce(c.vendor_extra, 0) - coalesce(c.company_cost, 0)
    - coalesce(dp.paid, 0))::numeric(12, 2) as profit,
  coalesce(dp.paid, 0)::numeric(12, 2) as driver_paid
from bookings b
left join lateral (
  select
    count(*) filter (where kind = 'invoice' and coalesce(data ->> 'purpose', 'final') = 'final') as finals,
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
) v on true
left join lateral (
  select sum(amount) as paid from driver_payments where booking_id = b.id and voided_at is null
) dp on true;
revoke all on booking_finance from anon, authenticated;
