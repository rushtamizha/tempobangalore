-- Live smoke test: the same workflow checks as crm_workflow.sql, run on the real database inside one transaction
-- that is rolled back at the end, so nothing is left behind (no bookings, numbers, payments or counters).
-- Run it in the Supabase SQL editor (drop the \set line) or with psql. It passed on the live database on 25 Nov 2026.
\set ON_ERROR_STOP on
begin;

create or replace function pg_temp.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'expected an error like % from: %', p_like, p_sql;
exception when others then
  if sqlerrm not like p_like then raise exception 'wrong error "%" (expected %) from: %', sqlerrm, p_like, p_sql; end if;
end $$;

-- Fixture: a customer, a vendor, a driver and a booking on the first vehicle model.
insert into guest_leads (id, full_name, phone) values ('5e0c0e00-0000-4000-8000-000000000001', 'Test Customer', '+910000000001');
insert into vendors (id, name) values ('5e0c0e00-0000-4000-8000-0000000000a1', 'Test Vendor');
insert into drivers (id, full_name, phone, vendor_id) values ('5e0c0e00-0000-4000-8000-0000000000d1', 'Test Driver', '+910000000002', '5e0c0e00-0000-4000-8000-0000000000a1');
insert into bookings (id, reference, view_token_hash, idempotency_key, lead_id, model_id, trip_type, journey, start_at, end_at,
                      guest_name, guest_phone, contact_email, pickup_address, fare_snapshot, consent_at, customer_total, is_test)
select '5e0c0e00-0000-4000-8000-0000000000b1', 'TESTSMOKE' || substr(md5(random()::text), 1, 8), 'x', gen_random_uuid(), '5e0c0e00-0000-4000-8000-000000000001',
       (select id from vehicle_models order by sort_order limit 1), 'round_trip', '{}'::jsonb, now() + interval '3 days', now() + interval '5 days',
       'Test Customer', '+910000000001', 'test.customer@ttbooking.in', 'MG Road', '{"fare":{"kind":"quote"}}'::jsonb, now(), 25200, false;

do $$ begin
  assert (select service_type from bookings where id = '5e0c0e00-0000-4000-8000-0000000000b1') = 'round_trip', 'service type defaults from trip type';
end $$;

-- Status machine
select move_booking('5e0c0e00-0000-4000-8000-0000000000b1', 'confirmed', 'owner@ttbooking.in', 'ok');
select pg_temp.expect_error($$select move_booking('5e0c0e00-0000-4000-8000-0000000000b1', 'completed', 'x', null)$$, 'INVALID_TRANSITION%');
select pg_temp.expect_error($$select move_booking('5e0c0e00-0000-4000-8000-0000000000b1', 'assigned', 'x', null)$$, 'VEHICLE_REQUIRED%');
update bookings set vehicle_reg = 'KA01AB1234' where id = '5e0c0e00-0000-4000-8000-0000000000b1';
select pg_temp.expect_error($$select move_booking('5e0c0e00-0000-4000-8000-0000000000b1', 'assigned', 'x', null)$$, 'DRIVER_REQUIRED%');
update bookings set driver_id = '5e0c0e00-0000-4000-8000-0000000000d1', driver_name = 'Test Driver', vendor_id = '5e0c0e00-0000-4000-8000-0000000000a1', vendor_cost = 16000
where id = '5e0c0e00-0000-4000-8000-0000000000b1';
select move_booking('5e0c0e00-0000-4000-8000-0000000000b1', 'assigned', 'sales@ttbooking.in', null);
select move_booking('5e0c0e00-0000-4000-8000-0000000000b1', 'in_progress', 'sales@ttbooking.in', null);
select move_booking('5e0c0e00-0000-4000-8000-0000000000b1', 'completed', 'sales@ttbooking.in', null);
do $$ begin
  assert (select count(*) from booking_events where booking_id = '5e0c0e00-0000-4000-8000-0000000000b1' and actor_email is not null) = 4, 'each move is logged with who did it';
  assert (select trip_started_at is not null and trip_ended_at is not null and completed_at is not null from bookings where id = '5e0c0e00-0000-4000-8000-0000000000b1'), 'trip times stamped';
end $$;
select pg_temp.expect_error($$select move_booking('5e0c0e00-0000-4000-8000-0000000000b1', 'cancelled', 'x', null)$$, 'INVALID_TRANSITION%');
select pg_temp.expect_error($$update bookings set start_km = 1000, end_km = 900 where id = '5e0c0e00-0000-4000-8000-0000000000b1'$$, '%bookings_km_order%');

-- Numbering is sequential per series and separate for TEST- series
do $$ begin
  assert next_document_number('TEST-SMOKE/26-27') = 1 and next_document_number('TEST-SMOKE/26-27') = 2 and next_document_number('TEST-SMOKE2/26-27') = 1, 'numbering';
end $$;

-- Documents: drafts change freely, issued ones are locked
insert into documents (id, kind, booking_id, status, data, taxable, cgst, sgst, total)
values ('5e0c0e00-0000-4000-8000-0000000000c1', 'invoice', '5e0c0e00-0000-4000-8000-0000000000b1', 'draft', '{}', 24000, 600, 600, 25200);
update documents set total = 25200 where id = '5e0c0e00-0000-4000-8000-0000000000c1';
update documents set status = 'issued', number = 'TEST-SMOKE-INV/0001', issued_at = now(), issued_by = 'accounts@ttbooking.in', share_token = 'i_smoke_test'
where id = '5e0c0e00-0000-4000-8000-0000000000c1';
select pg_temp.expect_error($$update documents set total = 1 where id = '5e0c0e00-0000-4000-8000-0000000000c1'$$, 'DOCUMENT_LOCKED%');
select pg_temp.expect_error($$update documents set status = 'draft' where id = '5e0c0e00-0000-4000-8000-0000000000c1'$$, 'DOCUMENT_LOCKED%');
select pg_temp.expect_error($$delete from documents where id = '5e0c0e00-0000-4000-8000-0000000000c1'$$, 'DOCUMENT_LOCKED%');
-- A credit note against the invoice
insert into documents (kind, booking_id, parent_id, status, number, data, taxable, cgst, sgst, total, issued_at)
values ('credit_note', '5e0c0e00-0000-4000-8000-0000000000b1', '5e0c0e00-0000-4000-8000-0000000000c1', 'issued', 'TEST-SMOKE-CN/0001', '{}', 1000, 25, 25, 1050, now());

-- Payments: never edited. A wrong entry is deleted and recorded again; older ones may still be voided.
insert into payments (id, booking_id, kind, amount, mode, receipt_number) values
  ('5e0c0e00-0000-4000-8000-0000000000e1', '5e0c0e00-0000-4000-8000-0000000000b1', 'advance', 7560, 'upi', 'TEST-SMOKE-RC/0001'),
  ('5e0c0e00-0000-4000-8000-0000000000e2', '5e0c0e00-0000-4000-8000-0000000000b1', 'balance', 20000, 'cash', 'TEST-SMOKE-RC/0002'),
  ('5e0c0e00-0000-4000-8000-0000000000e3', '5e0c0e00-0000-4000-8000-0000000000b1', 'refund', 2360, 'upi', 'TEST-SMOKE-RC/0003');
select pg_temp.expect_error($$update payments set amount = 1 where id = '5e0c0e00-0000-4000-8000-0000000000e1'$$, 'PAYMENT_LOCKED%');
-- Deleting works. It runs in a block that undoes it, so the totals below still count this payment.
do $$
begin
  begin
    delete from payments where id = '5e0c0e00-0000-4000-8000-0000000000e1';
    if not found then raise exception 'payment delete removed nothing'; end if;
    raise exception 'undo';
  exception when raise_exception then
    if sqlerrm <> 'undo' then raise; end if;
  end;
end $$;
update payments set voided_at = now(), voided_by = 'accounts@ttbooking.in', void_reason = 'typo' where id = '5e0c0e00-0000-4000-8000-0000000000e2';
select pg_temp.expect_error($$update payments set voided_at = null where id = '5e0c0e00-0000-4000-8000-0000000000e2'$$, 'PAYMENT_LOCKED%');
insert into payments (booking_id, kind, amount, mode, receipt_number) values ('5e0c0e00-0000-4000-8000-0000000000b1', 'balance', 18640, 'cash', 'TEST-SMOKE-RC/0004');

-- Vendor side: an extra toll owed to the vendor, parking we paid ourselves, one vendor payment
insert into booking_charges (booking_id, kind, amount, bill_customer, cost_to) values
  ('5e0c0e00-0000-4000-8000-0000000000b1', 'toll', 500, false, 'vendor'),
  ('5e0c0e00-0000-4000-8000-0000000000b1', 'parking', 200, false, 'company');
insert into vendor_payments (vendor_id, booking_id, amount, mode) values ('5e0c0e00-0000-4000-8000-0000000000a1', '5e0c0e00-0000-4000-8000-0000000000b1', 10000, 'bank_transfer');

do $$
declare f booking_finance;
begin
  select * into f from booking_finance where booking_id = '5e0c0e00-0000-4000-8000-0000000000b1';
  assert f.billed = 24150, format('billed = invoice - credit note, got %s', f.billed);            -- 25200 - 1050
  assert f.revenue = 23000, format('revenue before GST, got %s', f.revenue);                     -- 24000 - 1000
  assert f.expected_total = 24150, format('expected total follows the invoices, got %s', f.expected_total);
  assert f.received = 26200 and f.refunded = 2360, format('received %s refunded %s', f.received, f.refunded); -- 7560 + 18640, voided one left out
  assert f.balance_due = 310, format('balance %s', f.balance_due);                               -- 24150 - 26200 + 2360
  assert f.vendor_payable = 16500 and f.vendor_paid = 10000 and f.vendor_balance = 6500, 'vendor money';
  assert f.company_cost = 200, 'own costs';
  assert f.profit = 6300, format('profit = 23000 - 16000 - 500 - 200, got %s', f.profit);
end $$;

-- Test data: a test booking with an issued invoice can be wiped; real data stays
insert into bookings (id, reference, view_token_hash, idempotency_key, lead_id, model_id, trip_type, journey, start_at, end_at,
                      guest_name, guest_phone, contact_email, pickup_address, fare_snapshot, consent_at, is_test)
select '5e0c0e00-0000-4000-8000-0000000000b2', 'TESTSMOKE' || substr(md5(random()::text), 1, 8), 'y', gen_random_uuid(), '5e0c0e00-0000-4000-8000-000000000001',
       (select id from vehicle_models order by sort_order limit 1), 'local', '{}'::jsonb, now() + interval '1 day', now() + interval '1 day',
       'Test Customer', '+910000000001', '', 'MG Road', '{"fare":{"kind":"quote"}}'::jsonb, now(), true;
insert into documents (kind, booking_id, status, number, data, total, issued_at) values ('invoice', '5e0c0e00-0000-4000-8000-0000000000b2', 'issued', 'TEST-SMOKE-INV/0002', '{}', 100, now());
insert into payments (booking_id, kind, amount, mode, receipt_number) values ('5e0c0e00-0000-4000-8000-0000000000b2', 'advance', 100, 'cash', 'TEST-SMOKE-RC/0009');
do $$ begin
  assert purge_test_data() >= 1, 'test bookings removed';
  assert not exists (select 1 from bookings where is_test), 'no test bookings left';
  assert exists (select 1 from bookings where id = '5e0c0e00-0000-4000-8000-0000000000b1'), 'real booking kept';
  assert not exists (select 1 from document_counters where series like 'TEST-%'), 'test number series reset';
end $$;

-- Nothing in the CRM is readable with the public keys
do $$
declare t text;
begin
  foreach t in array array['staff_users', 'vendors', 'vendor_rates', 'drivers', 'quotations', 'documents', 'payments', 'vendor_payments', 'booking_charges', 'tasks', 'booking_finance'] loop
    assert not has_table_privilege('anon', t, 'select'), format('anon can read %s', t);
    assert not has_table_privilege('authenticated', t, 'select'), format('authenticated can read %s', t);
  end loop;
  assert not has_function_privilege('anon', 'move_booking(uuid,booking_status,text,text)', 'execute'), 'anon can move bookings';
end $$;

select 'CRM live smoke test OK, rolling back';
rollback;
