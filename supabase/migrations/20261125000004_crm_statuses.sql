-- CRM statuses. Kept in their own migration: Postgres can't use a new enum value in the transaction that adds it.
alter type booking_status add value if not exists 'in_progress' after 'assigned';
alter type enquiry_status add value if not exists 'quoted' after 'contacted';
