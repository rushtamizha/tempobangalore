-- A vendor's vehicle can't be double-booked, and a vendor with vehicles can't be deleted.
\set ON_ERROR_STOP on

create or replace function pg_temp.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'expected an error like % from: %', p_like, p_sql;
exception when others then
  if sqlerrm not like p_like then raise exception 'wrong error "%" (expected %) from: %', sqlerrm, p_like, p_sql; end if;
end $$;

insert into guest_leads (id, full_name, phone) values ('2b000000-0000-4000-8000-000000000001', 'Vendor Vehicle Test', '+910000000021');
insert into vendors (id, name) values ('2b000000-0000-4000-8000-0000000000a1', 'VV Test Vendor');
insert into vehicles (id, model_id, registration_no, vendor_id)
select '2b000000-0000-4000-8000-0000000000c1', (select id from vehicle_models order by sort_order limit 1), 'KA99VV0001', '2b000000-0000-4000-8000-0000000000a1';

insert into bookings (id, reference, view_token_hash, idempotency_key, lead_id, model_id, trip_type, journey, start_at, end_at,
                      guest_name, guest_phone, contact_email, pickup_address, fare_snapshot, consent_at, status, vehicle_id, driver_name, vendor_id)
select ('2b000000-0000-4000-8000-0000000000b' || n)::uuid, 'VVTEST000' || n, 'x', gen_random_uuid(), '2b000000-0000-4000-8000-000000000001',
       (select id from vehicle_models order by sort_order limit 1), 'local', '{}'::jsonb, now() + interval '2 days', now() + interval '2 days 8 hours',
       'Vendor Vehicle Test', '+910000000021', '', 'MG Road', '{"fare":{"kind":"quote"}}'::jsonb, now(), 'confirmed',
       case when n = 1 then '2b000000-0000-4000-8000-0000000000c1'::uuid end, 'Driver', '2b000000-0000-4000-8000-0000000000a1'
from generate_series(1, 2) n;

-- Same vendor vehicle on an overlapping trip is refused.
select pg_temp.expect_error($$update bookings set vehicle_id = '2b000000-0000-4000-8000-0000000000c1' where id = '2b000000-0000-4000-8000-0000000000b2'$$, '%bookings_no_vehicle_overlap%');
-- A vendor that still owns vehicles can't be deleted.
select pg_temp.expect_error($$delete from vendors where id = '2b000000-0000-4000-8000-0000000000a1'$$, '%vehicles_vendor_id_fkey%');

select 'vendor vehicles OK';
