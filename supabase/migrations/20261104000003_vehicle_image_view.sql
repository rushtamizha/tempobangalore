-- Label each vehicle photo with the angle it shows, so the vehicle page gallery can filter
-- (All / Exterior / Interior …) like an e-commerce product gallery.
alter table vehicle_images
  add column view text not null default 'exterior'
  check (view in ('exterior', 'interior', 'seats', 'luggage', 'other'));
