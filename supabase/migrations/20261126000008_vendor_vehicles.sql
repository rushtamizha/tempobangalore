-- Vendor vehicles: a vehicle row can belong to a vendor. Empty vendor_id means one of our own vehicles.
-- Using the same table keeps one rule for both: a vehicle can't be on two overlapping trips
-- (bookings_no_vehicle_overlap works on vehicle_id).
alter table vehicles add column vendor_id uuid references vendors (id) on delete restrict;
create index vehicles_vendor_idx on vehicles (vendor_id) where vendor_id is not null;
comment on column vehicles.vendor_id is 'Empty for our own vehicles; the vendor that owns the vehicle otherwise.';
