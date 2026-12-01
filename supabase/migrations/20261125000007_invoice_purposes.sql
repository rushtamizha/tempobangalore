-- Invoices per payment: an advance invoice, part-payment invoices, then a final invoice for the balance.
-- documents.data->>'purpose' is 'advance', 'part' or 'final' (an invoice without a purpose counts as final).

-- 1. A payment may be linked to the invoice that covers it, once. Everything else about a payment stays locked.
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
  -- Nested so the document_id check is only compiled for customer payments (vendor_payments has no such column).
  if tg_table_name = 'payments' then
    if old.document_id is not null and new.document_id is distinct from old.document_id then
      raise exception 'PAYMENT_LOCKED: this payment is already on an invoice.';
    end if;
  end if;
  if (to_jsonb(new) - array['voided_at', 'voided_by', 'void_reason', 'notes', 'share_token', 'document_id'])
     is distinct from (to_jsonb(old) - array['voided_at', 'voided_by', 'void_reason', 'notes', 'share_token', 'document_id']) then
    raise exception 'PAYMENT_LOCKED: payments cannot be edited. Void it and record the payment again.';
  end if;
  if old.voided_at is not null and new.voided_at is null then
    raise exception 'PAYMENT_LOCKED: a voided payment stays voided.';
  end if;
  return new;
end $$;

-- 2. What the customer owes: the invoices once the final one is issued; before that the agreed price, or what has
--    been invoiced so far if that is already more (for example extra charges on a part invoice).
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
  (coalesce(d.revenue, 0) - coalesce(b.vendor_cost, 0) - coalesce(c.vendor_extra, 0) - coalesce(c.company_cost, 0))::numeric(12, 2) as profit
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
) v on true;
revoke all on booking_finance from anon, authenticated;
