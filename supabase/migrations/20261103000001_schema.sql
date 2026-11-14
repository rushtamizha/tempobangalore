-- Tempo in Bangalore — core schema
-- Public content tables are readable by anon only when published (see RLS migration).
-- Private tables (leads, enquiries, bookings, outbox, audit…) have NO anon/authenticated policies
-- and are accessed only server-side via the service role after explicit admin authorization.

create extension if not exists pgcrypto;
create extension if not exists btree_gist;
create extension if not exists citext;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type trip_type as enum ('round_trip', 'one_way', 'local', 'airport');
create type availability_status as enum ('available', 'enquiry_only', 'hidden');
create type booking_status as enum ('pending_confirmation', 'confirmed', 'assigned', 'completed', 'cancelled', 'declined');
create type enquiry_status as enum ('new', 'contacted', 'converted', 'closed', 'spam');
create type content_status as enum ('draft', 'preview', 'published', 'unpublished');
create type page_type as enum ('vehicle_category', 'vehicle', 'route', 'location', 'service', 'blog', 'custom');
create type discount_kind as enum ('percent', 'flat');
create type airport_direction as enum ('pickup', 'drop');
create type email_status as enum ('queued', 'sending', 'sent', 'failed', 'dead');
create type physical_vehicle_status as enum ('active', 'maintenance', 'retired');

-- updated_at helper
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------------------------------------------------------------------------
-- Admins
-- ---------------------------------------------------------------------------
create table admin_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email citext not null unique,
  full_name text,
  role text not null default 'admin' check (role in ('owner', 'admin', 'editor')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table login_attempts (
  id bigint generated always as identity primary key,
  email citext not null,
  ip inet,
  success boolean not null,
  created_at timestamptz not null default now()
);
create index login_attempts_email_idx on login_attempts (email, created_at desc);
create index login_attempts_ip_idx on login_attempts (ip, created_at desc);

-- ---------------------------------------------------------------------------
-- Fleet
-- ---------------------------------------------------------------------------
create table vehicle_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  short_description text,
  description text,
  seat_range text,
  image_url text,
  image_public_id text,
  is_published boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table vehicle_models (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references vehicle_categories (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  seats int not null check (seats between 1 and 80),
  seating_layout text,
  is_ac boolean not null default true,
  is_luxury boolean not null default false,
  amenities text[] not null default '{}',
  inclusions text[] not null default '{}',
  exclusions text[] not null default '{}',
  description text,
  availability availability_status not null default 'available',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vehicle_models_category_idx on vehicle_models (category_id, availability, sort_order);

create table vehicle_images (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references vehicle_models (id) on delete cascade,
  public_id text,
  url text not null,
  alt text not null default '',
  width int not null default 1200,
  height int not null default 800,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index vehicle_images_model_idx on vehicle_images (model_id, sort_order);

-- Physical, schedulable vehicles (private)
create table vehicles (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references vehicle_models (id) on delete restrict,
  registration_no text not null unique,
  status physical_vehicle_status not null default 'active',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Pricing (all money stored in whole rupees as numeric(10,2))
-- ---------------------------------------------------------------------------
create table fare_rules (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references vehicle_models (id) on delete cascade,
  trip_type trip_type not null check (trip_type in ('round_trip', 'one_way')),
  per_km numeric(10, 2) not null check (per_km > 0),
  min_km_per_day int not null default 0 check (min_km_per_day >= 0),
  min_km_one_way int not null default 0 check (min_km_one_way >= 0),
  driver_allowance_per_day numeric(10, 2) not null default 0 check (driver_allowance_per_day >= 0),
  night_allowance numeric(10, 2) not null default 0 check (night_allowance >= 0),
  extra_km_rate numeric(10, 2),
  extra_hour_rate numeric(10, 2),
  tax_percent numeric(5, 2) not null default 0 check (tax_percent between 0 and 40),
  notes text,
  effective_from date not null default current_date,
  effective_to date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (effective_to is null or effective_to >= effective_from)
);
create index fare_rules_lookup_idx on fare_rules (model_id, trip_type, effective_from desc) where is_active;

create table route_fares (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references vehicle_models (id) on delete cascade,
  origin text not null,
  destination text not null,
  destination_aliases text[] not null default '{}',
  distance_km int check (distance_km > 0),
  duration_text text,
  distance_verified boolean not null default false,
  one_way_fare numeric(10, 2) check (one_way_fare > 0),
  permit_charge numeric(10, 2) not null default 0 check (permit_charge >= 0),
  toll_included boolean not null default false,
  tax_percent numeric(5, 2) not null default 0,
  effective_from date not null default current_date,
  effective_to date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index route_fares_lookup_idx on route_fares (model_id, lower(destination)) where is_active;

create table local_packages (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references vehicle_models (id) on delete cascade,
  label text not null,
  hours int not null check (hours > 0),
  km int not null check (km > 0),
  price numeric(10, 2) not null check (price > 0),
  extra_km_rate numeric(10, 2),
  extra_hour_rate numeric(10, 2),
  tax_percent numeric(5, 2) not null default 0,
  effective_from date not null default current_date,
  effective_to date,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index local_packages_lookup_idx on local_packages (model_id, hours, km) where is_active;

create table airports (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  city text not null default 'Bengaluru',
  terminals text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table airport_fares (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references vehicle_models (id) on delete cascade,
  airport_id uuid not null references airports (id) on delete cascade,
  direction airport_direction not null,
  price numeric(10, 2) not null check (price > 0),
  included_km int not null default 0,
  extra_km_rate numeric(10, 2),
  tax_percent numeric(5, 2) not null default 0,
  effective_from date not null default current_date,
  effective_to date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Permit charges for interstate trips by destination state
create table permit_charges (
  id uuid primary key default gen_random_uuid(),
  model_id uuid references vehicle_models (id) on delete cascade,
  state_name text not null,
  keywords text[] not null default '{}',
  amount numeric(10, 2) not null check (amount >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table discount_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code citext unique,
  kind discount_kind not null,
  value numeric(10, 2) not null check (value > 0),
  max_discount numeric(10, 2),
  min_fare numeric(10, 2) not null default 0,
  trip_types trip_type[] not null default '{}',
  model_ids uuid[] not null default '{}',
  auto_apply boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit int,
  used_count int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 100)
);

-- ---------------------------------------------------------------------------
-- Leads, enquiries, bookings (PRIVATE)
-- ---------------------------------------------------------------------------
create table guest_leads (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  email citext,
  enquiry_count int not null default 0,
  booking_count int not null default 0,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (phone)
);

create table enquiries (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references guest_leads (id) on delete cascade,
  access_token_hash text not null unique,
  idempotency_key uuid not null unique,
  trip_type trip_type not null,
  journey jsonb not null,
  category_id uuid references vehicle_categories (id) on delete set null,
  capacity int,
  pickup_address text not null,
  notes text,
  status enquiry_status not null default 'new',
  source text not null default 'website',
  ip inet,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index enquiries_created_idx on enquiries (created_at desc);
create index enquiries_status_idx on enquiries (status, created_at desc);

create sequence booking_ref_seq start 1001;

create table bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  view_token_hash text not null,
  idempotency_key uuid not null unique,
  enquiry_id uuid references enquiries (id) on delete set null,
  lead_id uuid not null references guest_leads (id) on delete restrict,
  model_id uuid not null references vehicle_models (id) on delete restrict,
  vehicle_id uuid references vehicles (id) on delete set null,
  trip_type trip_type not null,
  journey jsonb not null,
  start_at timestamptz not null,
  end_at timestamptz not null,
  status booking_status not null default 'pending_confirmation',
  guest_name text not null,
  guest_phone text not null,
  contact_email citext not null,
  pickup_address text not null,
  notes text,
  coupon_code citext,
  -- Immutable copy of the server-calculated fare at submission time
  fare_snapshot jsonb not null,
  fare_total numeric(10, 2),
  is_custom_quote boolean not null default false,
  consent_at timestamptz not null,
  internal_notes text,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  completed_at timestamptz,
  ip inet,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at >= start_at),
  -- Fleet scheduling: one physical vehicle can never hold two overlapping active trips
  constraint bookings_no_vehicle_overlap exclude using gist (
    vehicle_id with =,
    tstzrange(start_at, end_at, '[]') with &&
  ) where (vehicle_id is not null and status in ('confirmed', 'assigned'))
);
create index bookings_status_idx on bookings (status, created_at desc);
create index bookings_start_idx on bookings (start_at);
create index bookings_lead_idx on bookings (lead_id);

create table booking_passengers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings (id) on delete cascade,
  full_name text not null,
  age int check (age between 0 and 120),
  phone text,
  created_at timestamptz not null default now()
);

create table booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references bookings (id) on delete cascade,
  from_status booking_status,
  to_status booking_status,
  note text,
  actor_id uuid references admin_profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index booking_events_booking_idx on booking_events (booking_id, created_at);

-- ---------------------------------------------------------------------------
-- CMS
-- ---------------------------------------------------------------------------
create table pages (
  id uuid primary key default gen_random_uuid(),
  type page_type not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*$'),
  title text not null,
  h1 text not null,
  excerpt text,
  intro text,
  body text,
  hero_image_url text,
  hero_image_public_id text,
  -- SEO metadata (independent per page)
  meta_title text,
  meta_description text,
  canonical_url text,
  robots_index boolean not null default true,
  robots_follow boolean not null default true,
  og_image_url text,
  structured_data jsonb,
  -- Context links
  category_id uuid references vehicle_categories (id) on delete set null,
  model_id uuid references vehicle_models (id) on delete set null,
  route_origin text,
  route_destination text,
  route_distance_km int,
  route_duration_text text,
  route_verified boolean not null default false,
  prefill_trip_type trip_type,
  author_name text,
  tags text[] not null default '{}',
  status content_status not null default 'draft',
  preview_token uuid not null default gen_random_uuid(),
  published_at timestamptz,
  show_in_directory boolean not null default true,
  featured boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pages_status_type_idx on pages (status, type, sort_order);

create table page_sections (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references pages (id) on delete cascade,
  kind text not null check (kind in (
    'rich_text', 'gallery', 'pricing_table', 'vehicle_cards', 'itinerary', 'attractions',
    'route_info', 'faq', 'internal_links', 'cta', 'benefits', 'comparison', 'booking_form'
  )),
  heading text,
  data jsonb not null default '{}'::jsonb,
  is_enabled boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index page_sections_page_idx on page_sections (page_id, sort_order);

create table redirects (
  id uuid primary key default gen_random_uuid(),
  from_path text not null unique check (from_path like '/%'),
  to_path text not null,
  permanent boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table services (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text,
  image_url text,
  image_public_id text,
  link_href text,
  is_published boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table faqs (
  id uuid primary key default gen_random_uuid(),
  page_id uuid references pages (id) on delete cascade, -- null = global FAQ
  question text not null,
  answer text not null,
  is_published boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index faqs_page_idx on faqs (page_id, sort_order);

create table testimonials (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  location text,
  trip_description text,
  quote text not null,
  rating int check (rating between 1 and 5),
  source text not null default 'direct',
  verified boolean not null default false,
  is_published boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  logo_url text not null,
  logo_public_id text,
  website_url text,
  permission_confirmed boolean not null default false,
  is_published boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Logos can only go live once usage permission is recorded
  check (not is_published or permission_confirmed)
);

create table navigation_links (
  id uuid primary key default gen_random_uuid(),
  location text not null check (location in ('header', 'footer', 'footer_legal')),
  group_label text,
  label text not null,
  href text not null,
  is_published boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table homepage_sections (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key in (
    'hero', 'services', 'fleet', 'why_us', 'testimonials', 'google_reviews', 'partners',
    'faqs', 'seo_directory', 'newsletter', 'contact_cta'
  )),
  is_enabled boolean not null default true,
  sort_order int not null default 0,
  heading text,
  subheading text,
  background_image_url text,
  display_style text not null default 'default',
  cta_label text,
  cta_href text,
  max_items int not null default 6 check (max_items between 1 and 48),
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  status text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  ip inet,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table media_assets (
  id uuid primary key default gen_random_uuid(),
  public_id text not null unique,
  url text not null,
  width int,
  height int,
  bytes int,
  format text,
  alt text not null default '',
  folder text,
  uploaded_by uuid references admin_profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Infrastructure (PRIVATE)
-- ---------------------------------------------------------------------------
create table email_outbox (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text not null unique,
  template text not null,
  to_email citext not null,
  subject text not null,
  html text not null,
  text_body text,
  status email_status not null default 'queued',
  attempts int not null default 0,
  max_attempts int not null default 6,
  last_error text,
  provider_id text,
  next_attempt_at timestamptz not null default now(),
  sent_at timestamptz,
  booking_id uuid references bookings (id) on delete set null,
  enquiry_id uuid references enquiries (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index email_outbox_due_idx on email_outbox (next_attempt_at) where status in ('queued', 'failed');

create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references admin_profiles (id) on delete set null,
  actor_email text,
  action text not null,
  entity text not null,
  entity_id text,
  diff jsonb,
  ip inet,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on audit_logs (created_at desc);
create index audit_logs_entity_idx on audit_logs (entity, entity_id);

create table rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits int not null
);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array[
    'admin_profiles','vehicle_categories','vehicle_models','vehicles','fare_rules','route_fares','local_packages',
    'airports','airport_fares','permit_charges','discount_rules','guest_leads','enquiries','bookings','pages',
    'page_sections','redirects','services','faqs','testimonials','partners','navigation_links','homepage_sections',
    'newsletter_subscribers','email_outbox'
  ] loop
    execute format('create trigger %I_updated_at before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;
