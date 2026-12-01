-- Photos of each vehicle type a vendor offers: one cover photo and up to 12 more (inside, seats, other angles).
-- One row per vendor and vehicle type. The number plates for that type live in vehicles, the prices in vendor_rates.
-- Private like the other CRM tables: row-level security on, no grants; server code uses the service role.
create table vendor_models (
  vendor_id uuid not null references vendors (id) on delete cascade,
  model_id uuid not null references vehicle_models (id) on delete cascade,
  cover_url text check (cover_url is null or cover_url like 'https://res.cloudinary.com/%'),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 12),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (vendor_id, model_id)
);
create index vendor_models_model_idx on vendor_models (model_id);
create trigger vendor_models_updated_at before update on vendor_models for each row execute function set_updated_at();
alter table vendor_models enable row level security;
alter table vendor_models force row level security;
revoke all on vendor_models from anon, authenticated;
comment on table vendor_models is 'Photos for each vehicle type a vendor offers. Server code only.';
