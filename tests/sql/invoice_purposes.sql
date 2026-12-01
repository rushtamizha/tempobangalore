-- Advance, part and final invoices: what the customer owes at each step, and payment links. Run after crm_workflow.sql
-- or on its own (scripts/check-sql.sh .tmp-pg tests/sql/invoice_purposes.sql).
\set ON_ERROR_STOP on

create or replace function pg_temp.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'expected an error like % from: %', p_like, p_sql;
exception when others then
  if sqlerrm not like p_like then raise exception 'wrong error "%" (expected %) from: %', sqlerrm, p_like, p_sql; end if;
end $$;

insert into guest_leads (id, full_name, phone) values ('1a000000-0000-4000-8000-000000000001', 'Invoice Test', '+910000000011');
insert into vendors (id, name) values ('1a000000-0000-4000-8000-0000000000a1', 'Invoice Test Vendor');
insert into bookings (id, reference, view_token_hash, idempotency_key, lead_id, model_id, trip_type, journey, start_at, end_at,
                      guest_name, guest_phone, contact_email, pickup_address, fare_snapshot, consent_at, customer_total, is_test)
select '1a000000-0000-4000-8000-0000000000b1', 'INVTEST0001', 'x', gen_random_uuid(), '1a000000-0000-4000-8000-000000000001',
       (select id from vehicle_models order by sort_order limit 1), 'round_trip', '{}'::jsonb, now() + interval '3 days', now() + interval '5 days',
       'Invoice Test', '+910000000011', '', 'MG Road', '{"fare":{"kind":"quote"}}'::jsonb, now(), 25200, false;

-- Advance paid and invoiced: the customer still owes the rest of the agreed price.
insert into payments (id, booking_id, kind, amount, mode, receipt_number) values
  ('1a000000-0000-4000-8000-0000000000e1', '1a000000-0000-4000-8000-0000000000b1', 'advance', 7560, 'upi', 'INVTEST-RC/0001');
insert into documents (id, kind, booking_id, status, number, data, taxable, cgst, sgst, total, issued_at)
values ('1a000000-0000-4000-8000-0000000000c1', 'invoice', '1a000000-0000-4000-8000-0000000000b1', 'issued', 'INVTEST/0001',
        '{"purpose":"advance"}', 7200, 180, 180, 7560, now());
update payments set document_id = '1a000000-0000-4000-8000-0000000000c1' where id = '1a000000-0000-4000-8000-0000000000e1';
do $$ declare f booking_finance; begin
  select * into f from booking_finance where booking_id = '1a000000-0000-4000-8000-0000000000b1';
  assert f.billed = 7560 and f.expected_total = 25200 and f.balance_due = 17640, format('after advance: billed %s expected %s balance %s', f.billed, f.expected_total, f.balance_due);
  assert f.revenue = 7200, 'revenue counts the advance invoice';
end $$;

-- The link is set once; the payment itself stays locked.
select pg_temp.expect_error($$update payments set document_id = null where id = '1a000000-0000-4000-8000-0000000000e1'$$, 'PAYMENT_LOCKED%');
select pg_temp.expect_error($$update payments set amount = 1 where id = '1a000000-0000-4000-8000-0000000000e1'$$, 'PAYMENT_LOCKED%');

-- Final invoice for the balance plus an extra charge billed at the end.
insert into documents (id, kind, booking_id, status, number, data, taxable, cgst, sgst, total, issued_at)
values ('1a000000-0000-4000-8000-0000000000c2', 'invoice', '1a000000-0000-4000-8000-0000000000b1', 'issued', 'INVTEST/0002',
        '{"purpose":"final"}', 17300, 432.5, 432.5, 18165, now());
insert into payments (booking_id, kind, amount, mode, receipt_number) values ('1a000000-0000-4000-8000-0000000000b1', 'balance', 18165, 'cash', 'INVTEST-RC/0002');
do $$ declare f booking_finance; begin
  select * into f from booking_finance where booking_id = '1a000000-0000-4000-8000-0000000000b1';
  assert f.expected_total = 25725 and f.balance_due = 0, format('after final: expected %s balance %s', f.expected_total, f.balance_due);
  assert f.revenue = 24500, format('revenue %s', f.revenue);
end $$;

-- Vendor payments still void normally through the shared guard.
insert into vendor_payments (id, vendor_id, booking_id, amount, mode) values ('1a000000-0000-4000-8000-0000000000f1', '1a000000-0000-4000-8000-0000000000a1', '1a000000-0000-4000-8000-0000000000b1', 100, 'cash');
update vendor_payments set voided_at = now(), voided_by = 'x', void_reason = 'test' where id = '1a000000-0000-4000-8000-0000000000f1';
select pg_temp.expect_error($$update vendor_payments set amount = 5 where id = '1a000000-0000-4000-8000-0000000000f1'$$, 'PAYMENT_LOCKED%');

select 'invoice purposes OK';
