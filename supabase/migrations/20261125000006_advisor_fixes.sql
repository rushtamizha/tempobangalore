-- Fixes from the Supabase security and performance advisors (25 Nov 2026).

-- 1. The admin signs in with its own login (ADMIN_EMAIL / staff_users) and reads data with the server's service key.
--    Supabase Auth isn't used: the project has no auth users and no admin_profiles rows. The original admin_read
--    policies for signed-in users could therefore never match anyone, and they made every public table evaluate two
--    policies per query. Remove them, and stop exposing is_admin() through the API.
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public' and policyname = 'admin_read' and qual = 'is_admin()' loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;
revoke execute on function public.is_admin() from public, anon, authenticated;

-- 2. Pin the search path of the shared updated_at trigger function (it only calls now()).
alter function public.set_updated_at() set search_path = '';

-- 3. Indexes for foreign keys on the older tables (the CRM migration already indexed its own).
create index if not exists airport_fares_airport_idx on airport_fares (airport_id);
create index if not exists airport_fares_model_idx on airport_fares (model_id);
create index if not exists audit_logs_actor_idx on audit_logs (actor_id);
create index if not exists booking_events_actor_idx on booking_events (actor_id);
create index if not exists booking_passengers_booking_idx on booking_passengers (booking_id);
create index if not exists bookings_enquiry_idx on bookings (enquiry_id);
create index if not exists bookings_model_idx on bookings (model_id);
create index if not exists email_outbox_booking_idx on email_outbox (booking_id);
create index if not exists email_outbox_enquiry_idx on email_outbox (enquiry_id);
create index if not exists enquiries_category_idx on enquiries (category_id);
create index if not exists enquiries_lead_idx on enquiries (lead_id);
create index if not exists media_assets_uploaded_by_idx on media_assets (uploaded_by);
create index if not exists pages_category_idx on pages (category_id);
create index if not exists pages_model_idx on pages (model_id);
create index if not exists permit_charges_model_idx on permit_charges (model_id);
create index if not exists vehicles_model_idx on vehicles (model_id);

-- Left as they are, on purpose:
-- * "RLS enabled, no policy" on the CRM tables and rate_limits: deny-all is intended; only the service key reads them.
-- * citext and btree_gist in the public schema: moving them can change how email comparisons behave inside functions
--   whose search_path is public. Their functions are harmless type helpers.
