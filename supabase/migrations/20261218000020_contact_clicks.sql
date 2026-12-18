-- Presses on the website's Call and WhatsApp buttons (Admin → Call & WhatsApp clicks), so the owner can see which
-- sites, ads, towns and pages bring calls.
--
-- One row per visitor and button: a visitor who presses Call five times is counted once, and once more if they also
-- press WhatsApp. The visitor is `visitor_hash`, an HMAC of their IP address with a key only the server has (see
-- src/modules/analytics/visitor.ts); the IP address itself is never stored. `source` is where the visit came from in
-- words ("Google search", "Instagram", "Direct"), worked out on the server from the referring site and the ad tags
-- in the first page's address. Town, state and country come from the host's lookup of the IP address.
create table contact_clicks (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('call', 'whatsapp')),
  visitor_hash text not null check (char_length(visitor_hash) between 16 and 100),
  page text not null check (char_length(page) between 1 and 300),
  landing_page text check (char_length(landing_page) <= 300),
  source text not null check (char_length(source) between 1 and 80),
  campaign text check (char_length(campaign) <= 120),
  referrer_host text check (char_length(referrer_host) <= 120),
  city text check (char_length(city) <= 80),
  region text check (char_length(region) <= 80),
  country text check (char_length(country) <= 2),
  device text not null check (device in ('phone', 'tablet', 'computer')),
  created_at timestamptz not null default now(),
  unique (kind, visitor_hash)
);
create index contact_clicks_created_idx on contact_clicks (created_at desc);
alter table contact_clicks enable row level security;
alter table contact_clicks force row level security;
revoke all on contact_clicks from anon, authenticated;
comment on table contact_clicks is 'Website Call and WhatsApp presses, one row per visitor and button. No IP addresses. Server code only.';
