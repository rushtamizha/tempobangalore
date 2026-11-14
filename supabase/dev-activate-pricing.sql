-- LOCAL DEVELOPMENT ONLY: switches on the placeholder rates from seed.sql so the full fare UI can be exercised.
-- Never run against production — real rates must be entered and reviewed by the business in /admin.
update fare_rules set is_active = true;
update local_packages set is_active = true;
update airport_fares set is_active = true;
update route_fares set is_active = true;
update permit_charges set is_active = true;
update pages set status = 'published', published_at = now() where status = 'draft';
update route_fares set distance_verified = true;
