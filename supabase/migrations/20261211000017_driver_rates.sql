-- What one of our own drivers charges us for each vehicle they drive, set on the driver's screen (Admin → Drivers):
-- the same fields as a vendor's prices, one row per kind of trip and one per local package. A vendor's driver has
-- none, because their vehicles go by the vendor's prices. Deleting the driver or the vehicle deletes its prices.
-- Private like the other CRM tables: row-level security on, no grants; server code uses the service role.
create table driver_rates (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references drivers (id) on delete cascade,
  vehicle_id uuid not null references vehicles (id) on delete cascade,
  trip_type trip_type not null,
  per_km numeric(10, 2),
  min_km_per_day int not null default 0,
  min_km_one_way int not null default 0,
  driver_allowance_per_day numeric(10, 2) not null default 0,
  night_allowance numeric(10, 2) not null default 0,
  package_label text,
  package_hours int,
  package_km int,
  package_price numeric(10, 2),
  airport_price numeric(10, 2),
  airport_included_km int,
  extra_km_rate numeric(10, 2),
  extra_hour_rate numeric(10, 2),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index driver_rates_driver_idx on driver_rates (driver_id);
create index driver_rates_vehicle_idx on driver_rates (vehicle_id, trip_type);
create trigger driver_rates_updated_at before update on driver_rates for each row execute function set_updated_at();
alter table driver_rates enable row level security;
alter table driver_rates force row level security;
revoke all on driver_rates from anon, authenticated;
comment on table driver_rates is 'What one of our own drivers charges us for each of their vehicles, per kind of trip. Server code only.';
