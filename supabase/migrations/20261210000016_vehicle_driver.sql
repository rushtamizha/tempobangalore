-- The driver who usually drives a vehicle, set on the driver's screen (Admin → Drivers). Choosing that driver when a
-- trip is assigned fills in this vehicle. A vehicle has at most one usual driver; deleting the driver keeps the vehicle.
alter table vehicles add column driver_id uuid references drivers (id) on delete set null;
create index vehicles_driver_idx on vehicles (driver_id) where driver_id is not null;
comment on column vehicles.driver_id is 'The driver who usually drives this vehicle. Empty when none is set.';
