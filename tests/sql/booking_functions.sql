-- Run via: scripts/check-sql.sh <dir> tests/sql/booking_functions.sql
do $$
declare
  v_model uuid; v_veh uuid; v_lead uuid; r record; r2 record; v_b2 uuid; v_ok boolean;
  v_key uuid := gen_random_uuid();
begin
  select id into v_model from vehicle_models where slug = '17-seater-tempo-traveller';
  select id into v_veh from vehicles where model_id = v_model limit 1;

  select enquiry_id, created into r from create_enquiry(jsonb_build_object(
    'idempotency_key', v_key, 'full_name', 'Test Guest', 'phone', '+919876543210', 'email', 'g@example.com',
    'access_token_hash', 'h1', 'trip_type', 'one_way', 'journey', '{}'::jsonb, 'pickup_address', 'MG Road'),
    'ops@example.com', 'New enquiry', '<p>x</p>');
  assert r.created, 'enquiry created';
  select enquiry_id, created into r2 from create_enquiry(jsonb_build_object(
    'idempotency_key', v_key, 'full_name', 'Test Guest', 'phone', '+919876543210', 'access_token_hash', 'h1',
    'trip_type', 'one_way', 'journey', '{}'::jsonb, 'pickup_address', 'MG Road'), 'ops@example.com', 's', 'h');
  assert not r2.created and r2.enquiry_id = r.enquiry_id, 'enquiry idempotent';
  assert (select count(*) from email_outbox where enquiry_id = r.enquiry_id) = 1, 'one admin notification';

  select lead_id into v_lead from enquiries where id = r.enquiry_id;
  v_key := gen_random_uuid();
  select * into r from create_booking(jsonb_build_object('idempotency_key', v_key, 'view_token_hash', 't', 'lead_id', v_lead,
    'enquiry_id', r.enquiry_id, 'model_id', v_model, 'trip_type', 'one_way', 'journey', '{}'::jsonb,
    'start_at', '2027-01-10T06:00:00+05:30', 'end_at', '2027-01-10T20:00:00+05:30', 'guest_name', 'Test Guest',
    'guest_phone', '+919876543210', 'contact_email', 'g@example.com', 'pickup_address', 'MG Road',
    'fare_snapshot', '{"total": 1000}'::jsonb, 'fare_total', 1000,
    'passengers', '[{"full_name": "Co Traveller", "age": "30"}]'::jsonb,
    'emails', '[{"key": "booking-customer:{{ID}}", "template": "t", "to": "g@example.com", "subject": "Ref {{REFERENCE}}", "html": "<b>{{REFERENCE}}</b>"},
                {"key": "booking-customer:{{ID}}", "template": "t", "to": "g@example.com", "subject": "dup", "html": "dup"}]'::jsonb));
  assert r.created and r.reference like 'TIB%', 'booking created';
  assert (select count(*) from create_booking(jsonb_build_object('idempotency_key', v_key)) b where not b.created and b.booking_id = r.booking_id) = 1, 'booking idempotent';
  assert (select count(*) from email_outbox where booking_id = r.booking_id) = 1, 'emails deduplicated';
  assert (select subject from email_outbox where booking_id = r.booking_id) = 'Ref ' || r.reference, 'reference templated';
  assert (select count(*) from booking_passengers where booking_id = r.booking_id) = 1, 'passenger saved';

  -- invalid transition
  begin perform transition_booking(r.booking_id, 'completed', null, null); v_ok := true; exception when others then v_ok := false; end;
  assert not v_ok, 'pending -> completed rejected';
  perform transition_booking(r.booking_id, 'confirmed', null, 'ok');
  perform transition_booking(r.booking_id, 'assigned', null, 'veh', v_veh);

  -- overlapping second booking on same vehicle must fail
  select booking_id into v_b2 from create_booking(jsonb_build_object('idempotency_key', gen_random_uuid(), 'view_token_hash', 't2',
    'lead_id', v_lead, 'model_id', v_model, 'trip_type', 'one_way', 'journey', '{}'::jsonb,
    'start_at', '2027-01-10T12:00:00+05:30', 'end_at', '2027-01-11T08:00:00+05:30', 'guest_name', 'B', 'guest_phone', '+919876543210',
    'contact_email', 'g@example.com', 'pickup_address', 'x', 'fare_snapshot', '{}'::jsonb));
  perform transition_booking(v_b2, 'confirmed', null, null);
  begin perform transition_booking(v_b2, 'assigned', null, null, v_veh); v_ok := true; exception when exclusion_violation then v_ok := false; end;
  assert not v_ok, 'overlapping assignment rejected';

  -- RLS: anon sees no private data
  set local role anon;
  begin perform 1 from bookings; v_ok := true; exception when insufficient_privilege then v_ok := false; end;
  assert not v_ok, 'anon cannot read bookings';
  assert (select count(*) from vehicle_categories) = 2, 'anon sees only published categories';
  reset role;
  raise notice 'booking_functions: ALL PASSED';
end $$;
