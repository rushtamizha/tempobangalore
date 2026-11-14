-- Row Level Security: deny by default everywhere, then open published content for reads.

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence booking_ref_seq from anon, authenticated;

-- Admin = authenticated, allow-listed profile, and MFA-verified (aal2) session.
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
     and exists (select 1 from admin_profiles p where p.id = auth.uid() and p.is_active);
$$;
revoke all on function is_admin() from public;
grant execute on function is_admin() to authenticated;

-- Public read of published content ------------------------------------------
grant select on vehicle_categories, vehicle_models, vehicle_images, fare_rules, route_fares, local_packages,
  airports, airport_fares, permit_charges, pages, page_sections, redirects, services, faqs, testimonials,
  partners, navigation_links, homepage_sections to anon, authenticated;
grant select (key, value, is_public) on settings to anon, authenticated;

create policy pub_read on vehicle_categories for select using (is_published);
create policy pub_read on vehicle_models for select using (
  availability <> 'hidden' and exists (select 1 from vehicle_categories c where c.id = category_id and c.is_published));
create policy pub_read on vehicle_images for select using (
  exists (select 1 from vehicle_models m where m.id = model_id and m.availability <> 'hidden'));
create policy pub_read on fare_rules for select using (is_active);
create policy pub_read on route_fares for select using (is_active);
create policy pub_read on local_packages for select using (is_active);
create policy pub_read on airports for select using (is_active);
create policy pub_read on airport_fares for select using (is_active);
create policy pub_read on permit_charges for select using (is_active);
create policy pub_read on pages for select using (status = 'published');
create policy pub_read on page_sections for select using (
  is_enabled and exists (select 1 from pages p where p.id = page_id and p.status = 'published'));
create policy pub_read on redirects for select using (is_active);
create policy pub_read on services for select using (is_published);
create policy pub_read on faqs for select using (
  is_published and (page_id is null or exists (select 1 from pages p where p.id = page_id and p.status = 'published')));
create policy pub_read on testimonials for select using (is_published);
create policy pub_read on partners for select using (is_published and permission_confirmed);
create policy pub_read on navigation_links for select using (is_published);
create policy pub_read on homepage_sections for select using (is_enabled);
create policy pub_read on settings for select using (is_public);

-- Defense in depth: MFA-verified admins may read everything through their own JWT.
-- All admin writes go through server code (requireAdmin + service role + audit log).
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename not in ('rate_limits') loop
    execute format('grant select on %I to authenticated', t);
    execute format('create policy admin_read on %I for select to authenticated using (is_admin())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Rate limiting (fixed window). Returns true when the call is allowed.
-- ---------------------------------------------------------------------------
create or replace function rate_limit_hit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_hits int;
begin
  insert into rate_limits as r (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  return v_hits <= p_limit;
end $$;

-- ---------------------------------------------------------------------------
-- Enquiry creation: upsert lead + enquiry + single deduplicated admin email, atomically.
-- ---------------------------------------------------------------------------
create or replace function create_enquiry(p jsonb, p_admin_email text, p_email_subject text, p_email_html text)
returns table (enquiry_id uuid, created boolean)
language plpgsql security definer set search_path = public as $$
declare v_lead uuid; v_id uuid;
begin
  select e.id into v_id from enquiries e where e.idempotency_key = (p ->> 'idempotency_key')::uuid;
  if v_id is not null then
    return query select v_id, false; return;
  end if;

  insert into guest_leads as g (full_name, phone, email, enquiry_count)
  values (p ->> 'full_name', p ->> 'phone', nullif(p ->> 'email', ''), 1)
  on conflict (phone) do update set
    full_name = excluded.full_name,
    email = coalesce(excluded.email, g.email),
    enquiry_count = g.enquiry_count + 1,
    last_seen_at = now()
  returning id into v_lead;

  insert into enquiries (lead_id, access_token_hash, idempotency_key, trip_type, journey, category_id, capacity,
                         pickup_address, notes, ip, user_agent)
  values (v_lead, p ->> 'access_token_hash', (p ->> 'idempotency_key')::uuid, (p ->> 'trip_type')::trip_type,
          p -> 'journey', nullif(p ->> 'category_id', '')::uuid, nullif(p ->> 'capacity', '')::int,
          p ->> 'pickup_address', nullif(p ->> 'notes', ''), nullif(p ->> 'ip', '')::inet, p ->> 'user_agent')
  returning id into v_id;

  if p_admin_email is not null and p_admin_email <> '' then
    insert into email_outbox (dedupe_key, template, to_email, subject, html, enquiry_id)
    values ('enquiry-admin:' || v_id, 'enquiry_admin', p_admin_email, p_email_subject, p_email_html, v_id)
    on conflict (dedupe_key) do nothing;
  end if;

  return query select v_id, true;
end $$;

-- ---------------------------------------------------------------------------
-- Booking creation: idempotent and transactional. Emails are queued in the same transaction
-- so they are never lost and never duplicated (dedupe_key).
-- p.emails = [{ "key": "...", "template": "...", "to": "...", "subject": "...", "html": "..." }]
-- HTML may contain the literal token {{REFERENCE}} which is replaced with the generated reference.
-- ---------------------------------------------------------------------------
create or replace function create_booking(p jsonb)
returns table (booking_id uuid, reference text, created boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid; v_ref text; v_lead uuid; v_mail jsonb; v_pax jsonb;
begin
  select b.id, b.reference into v_id, v_ref from bookings b where b.idempotency_key = (p ->> 'idempotency_key')::uuid;
  if v_id is not null then
    return query select v_id, v_ref, false; return;
  end if;

  v_lead := (p ->> 'lead_id')::uuid;
  v_ref := 'TIB' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || lpad(nextval('booking_ref_seq')::text, 5, '0');

  insert into bookings (reference, view_token_hash, idempotency_key, enquiry_id, lead_id, model_id, trip_type, journey,
                        start_at, end_at, guest_name, guest_phone, contact_email, pickup_address, notes, coupon_code,
                        fare_snapshot, fare_total, is_custom_quote, consent_at, ip)
  values (v_ref, p ->> 'view_token_hash', (p ->> 'idempotency_key')::uuid, nullif(p ->> 'enquiry_id', '')::uuid, v_lead,
          (p ->> 'model_id')::uuid, (p ->> 'trip_type')::trip_type, p -> 'journey',
          (p ->> 'start_at')::timestamptz, (p ->> 'end_at')::timestamptz, p ->> 'guest_name', p ->> 'guest_phone',
          p ->> 'contact_email', p ->> 'pickup_address', nullif(p ->> 'notes', ''), nullif(p ->> 'coupon_code', ''),
          p -> 'fare_snapshot', nullif(p ->> 'fare_total', '')::numeric, coalesce((p ->> 'is_custom_quote')::boolean, false),
          now(), nullif(p ->> 'ip', '')::inet)
  returning id into v_id;

  for v_pax in select * from jsonb_array_elements(coalesce(p -> 'passengers', '[]'::jsonb)) loop
    insert into booking_passengers (booking_id, full_name, age, phone)
    values (v_id, v_pax ->> 'full_name', nullif(v_pax ->> 'age', '')::int, nullif(v_pax ->> 'phone', ''));
  end loop;

  insert into booking_events (booking_id, to_status, note) values (v_id, 'pending_confirmation', 'Booking request submitted');

  update guest_leads set booking_count = booking_count + 1, last_seen_at = now() where id = v_lead;
  if p ->> 'enquiry_id' is not null then
    update enquiries set status = 'converted' where id = (p ->> 'enquiry_id')::uuid;
  end if;

  if p ->> 'discount_id' is not null then
    update discount_rules set used_count = used_count + 1
    where id = (p ->> 'discount_id')::uuid and (usage_limit is null or used_count < usage_limit);
    if not found then raise exception 'COUPON_EXHAUSTED'; end if;
  end if;

  for v_mail in select * from jsonb_array_elements(coalesce(p -> 'emails', '[]'::jsonb)) loop
    insert into email_outbox (dedupe_key, template, to_email, subject, html, booking_id)
    values (replace(v_mail ->> 'key', '{{ID}}', v_id::text), v_mail ->> 'template', v_mail ->> 'to',
            replace(v_mail ->> 'subject', '{{REFERENCE}}', v_ref), replace(v_mail ->> 'html', '{{REFERENCE}}', v_ref), v_id)
    on conflict (dedupe_key) do nothing;
  end loop;

  return query select v_id, v_ref, true;
end $$;

-- ---------------------------------------------------------------------------
-- Status transitions with an allow-list state machine.
-- ---------------------------------------------------------------------------
create or replace function transition_booking(p_booking uuid, p_to booking_status, p_actor uuid, p_note text, p_vehicle uuid default null)
returns booking_status language plpgsql security definer set search_path = public as $$
declare v_from booking_status;
begin
  select status into v_from from bookings where id = p_booking for update;
  if v_from is null then raise exception 'BOOKING_NOT_FOUND'; end if;

  if not (
    (v_from = 'pending_confirmation' and p_to in ('confirmed', 'declined', 'cancelled')) or
    (v_from = 'confirmed' and p_to in ('assigned', 'cancelled', 'completed')) or
    (v_from = 'assigned' and p_to in ('assigned', 'completed', 'cancelled', 'confirmed'))
  ) then
    raise exception 'INVALID_TRANSITION % -> %', v_from, p_to;
  end if;

  if p_to = 'assigned' and p_vehicle is null then raise exception 'VEHICLE_REQUIRED'; end if;

  update bookings set
    status = p_to,
    vehicle_id = case when p_to = 'assigned' then p_vehicle when p_to = 'confirmed' then null else vehicle_id end,
    confirmed_at = case when p_to = 'confirmed' and confirmed_at is null then now() else confirmed_at end,
    cancelled_at = case when p_to in ('cancelled', 'declined') then now() else cancelled_at end,
    completed_at = case when p_to = 'completed' then now() else completed_at end
  where id = p_booking;

  insert into booking_events (booking_id, from_status, to_status, note, actor_id) values (p_booking, v_from, p_to, p_note, p_actor);
  return v_from;
end $$;

-- Claim due emails with SKIP LOCKED so concurrent workers never double-send.
create or replace function claim_email_batch(p_limit int)
returns setof email_outbox language sql security definer set search_path = public as $$
  update email_outbox set status = 'sending', attempts = attempts + 1
  where id in (
    select id from email_outbox
    where status in ('queued', 'failed') and next_attempt_at <= now() and attempts < max_attempts
    order by next_attempt_at limit p_limit for update skip locked
  ) returning *;
$$;

-- Only the service role may call privileged functions.
do $$
declare f text;
begin
  foreach f in array array['rate_limit_hit(text,int,int)', 'create_enquiry(jsonb,text,text,text)', 'create_booking(jsonb)',
    'transition_booking(uuid,booking_status,uuid,text,uuid)', 'claim_email_batch(int)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
