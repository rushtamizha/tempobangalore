-- Sample records for TTBooking.in.
-- IMPORTANT: Pricing rows are seeded INACTIVE (is_active = false). They are realistic placeholders only.
-- The business owner must review every rate in /admin → Fare Rules / Local Packages / Airport Pricing /
-- Route Pricing and switch them on. Until then the site shows "Request Custom Quote" instead of prices.
-- For local development only, run supabase/dev-activate-pricing.sql to switch them on.

insert into settings (key, value, is_public) values
('site', '{
  "name": "TTBooking.in",
  "legalName": "TTBooking.in",
  "domain": "ttbooking.in",
  "tagline": "Tempo Traveller & Force Urbania rentals in Bangalore",
  "phone": "+91 00000 00000",
  "whatsapp": "",
  "email": "bookings@ttbooking.in",
  "address": {"street": "Update your street address in Admin → Settings", "locality": "Bengaluru", "region": "Karnataka", "postalCode": "560001", "country": "IN"},
  "geo": null,
  "hours": "Mon–Sun, 6:00 AM – 11:00 PM",
  "socials": {"instagram": "", "facebook": "", "youtube": "", "x": ""},
  "googleReviewsUrl": "",
  "googleRating": null,
  "logoUrl": "",
  "heroImageUrl": "/images/hero.svg",
  "cancellationTerms": "Free cancellation up to 48 hours before pickup. Cancellations within 48 hours may attract a charge of up to one day''s minimum fare. Final terms are confirmed with your booking.",
  "defaultInclusions": ["Driver bata (as per fare)", "Fuel", "Vehicle cleaning"],
  "defaultExclusions": ["Toll charges", "Parking fees", "State permit (unless stated)", "Driver night allowance (unless stated)"]
}', true),
('booking', '{"minLeadHours": 3, "maxAdvanceDays": 365, "maxTripDays": 30, "localPackages": [{"label": "4 hrs / 40 km", "hours": 4, "km": 40}, {"label": "8 hrs / 80 km", "hours": 8, "km": 80}, {"label": "12 hrs / 120 km", "hours": 12, "km": 120}]}', true);

insert into vehicle_categories (slug, name, short_description, description, seat_range, image_url, is_published, sort_order) values
('tempo-traveller', 'Tempo Traveller', 'Spacious, comfortable group travel for 12 to 26 passengers.',
 'Force Tempo Travellers suit family trips, weddings, pilgrimages and corporate outings from Bangalore. They come with pushback seats, generous luggage space and a professional driver.',
 '12 – 26 seats', '/images/hero/tempo/tempo.webp', true, 1),
('urbania', 'Force Urbania', 'Premium monocoque van with car-like comfort for 10 to 17 guests.',
 'Force Urbania has a premium cabin, individual AC vents, wide windows and a smooth ride. It suits executive groups, airport transfers and weekend getaways.',
 '10 – 17 seats', '/images/hero/Urbania Minibus Fleet Showroom.png', true, 2),
('cabs', 'Cabs', 'Sedans and SUVs for small families.', null, '4 – 7 seats', null, false, 3),
('mini-bus', 'Mini Bus', 'Mini buses for mid-sized groups.', null, '21 – 35 seats', null, false, 4),
('bus', 'Bus', 'Full-size coaches for large events.', null, '35 – 50 seats', null, false, 5);

insert into vehicle_models (category_id, slug, name, seats, seating_layout, is_ac, is_luxury, amenities, inclusions, exclusions, description, availability, sort_order)
select c.id, v.slug, v.name, v.seats, v.layout, v.ac, v.lux, v.amen, v.inc, v.exc, v.descr, v.avail::availability_status, v.ord
from vehicle_categories c join (values
 ('tempo-traveller', '12-seater-tempo-traveller', '12 Seater Tempo Traveller', 12, '1 × 1 pushback, 2 + 1 rows', true, false,
   array['Pushback seats','AC','Music system','Charging points','Luggage carrier'], array['Fuel','Driver'], array['Tolls','Parking','Permits'],
   'Compact Tempo Traveller for small groups and families.', 'available', 1),
 ('tempo-traveller', '17-seater-tempo-traveller', '17 Seater Tempo Traveller', 17, '2 + 1 pushback', true, false,
   array['Pushback seats','AC','Music system','Charging points','Luggage carrier'], array['Fuel','Driver'], array['Tolls','Parking','Permits'],
   'Pushback seats and a luggage carrier for weddings and outstation family trips.', 'available', 2),
 ('tempo-traveller', '20-seater-tempo-traveller', '20 Seater Tempo Traveller', 20, '2 + 1 pushback', true, false,
   array['Pushback seats','AC','Music system','LED TV','Luggage carrier'], array['Fuel','Driver'], array['Tolls','Parking','Permits'],
   'Extended Tempo Traveller for larger groups.', 'available', 3),
 ('tempo-traveller', '26-seater-tempo-traveller', '26 Seater Tempo Traveller', 26, '2 + 1 pushback', true, false,
   array['Pushback seats','AC','Music system','Luggage carrier'], array['Fuel','Driver'], array['Tolls','Parking','Permits'],
   'Largest Tempo Traveller in the fleet.', 'enquiry_only', 4),
 ('tempo-traveller', '12-seater-luxury-tempo-traveller', '12 Seater Luxury Tempo Traveller', 12, '1 × 1 captain seats', true, true,
   array['Captain seats','AC','LED TV','Ambient lighting','Charging points','Refrigerator'], array['Fuel','Driver'], array['Tolls','Parking','Permits'],
   'Maharaja-style luxury cabin with 1×1 captain seats.', 'available', 5),
 ('urbania', '10-seater-urbania', '10 Seater Force Urbania', 10, '1 × 1 captain seats', true, true,
   array['Captain seats','Individual AC vents','USB charging','Reading lights','Large windows'], array['Fuel','Driver'], array['Tolls','Parking','Permits'],
   'Executive Urbania with spacious captain seats.', 'available', 1),
 ('urbania', '13-seater-urbania', '13 Seater Force Urbania', 13, '2 + 1 reclining', true, true,
   array['Reclining seats','Individual AC vents','USB charging','Reading lights'], array['Fuel','Driver'], array['Tolls','Parking','Permits'],
   'Reclining seats and individual AC vents for family and corporate groups of up to 13.', 'available', 2),
 ('urbania', '17-seater-urbania', '17 Seater Force Urbania', 17, '2 + 1 reclining', true, true,
   array['Reclining seats','Individual AC vents','USB charging'], array['Fuel','Driver'], array['Tolls','Parking','Permits'],
   'Long-wheelbase Urbania for larger premium groups.', 'available', 3)
) as v(cat, slug, name, seats, layout, ac, lux, amen, inc, exc, descr, avail, ord) on v.cat = c.slug;

insert into vehicle_images (model_id, url, alt, width, height)
select m.id, case when c.slug = 'urbania' then '/images/hero/Urbania Minibus Fleet Showroom.png' else '/images/hero/tempo/tempo.webp' end, m.name, 1200, 800
from vehicle_models m join vehicle_categories c on c.id = m.category_id;

-- Second gallery slide for Tempo Travellers: the real fleet line-up photo (needs migration 3 for `view`)
insert into vehicle_images (model_id, url, alt, width, height, view, sort_order)
select m.id, '/images/hero/Urbania Minibus Fleet Showroom.png', 'Our fleet line-up', 1672, 941, 'other', 10
from vehicle_models m join vehicle_categories c on c.id = m.category_id where c.slug = 'tempo-traveller';

insert into vehicles (model_id, registration_no)
select id, 'KA-01-DEMO-' || lpad(row_number() over ()::text, 3, '0') from vehicle_models;

-- Placeholder rates (INACTIVE until reviewed by admin)
insert into fare_rules (model_id, trip_type, per_km, min_km_per_day, min_km_one_way, driver_allowance_per_day, night_allowance, extra_km_rate, extra_hour_rate, tax_percent, is_active)
select m.id, t.tt::trip_type,
  case when m.is_luxury then 30 + m.seats * 0.5 else 20 + m.seats * 0.5 end,
  250, 300, 400, 300,
  case when m.is_luxury then 30 + m.seats * 0.5 else 20 + m.seats * 0.5 end,
  250, 5, false
from vehicle_models m cross join (values ('round_trip'), ('one_way')) as t(tt);

insert into local_packages (model_id, label, hours, km, price, extra_km_rate, extra_hour_rate, tax_percent, is_active, sort_order)
select m.id, p.label, p.hours, p.km, round((p.base + m.seats * p.mult) / 100) * 100, 25 + m.seats * 0.5, 250, 5, false, p.ord
from vehicle_models m cross join (values ('4 hrs / 40 km', 4, 40, 2400, 60, 1), ('8 hrs / 80 km', 8, 80, 3800, 90, 2), ('12 hrs / 120 km', 12, 120, 5200, 120, 3)) as p(label, hours, km, base, mult, ord);

insert into airports (code, name, terminals) values
('BLR', 'Kempegowda International Airport, Bengaluru', array['Terminal 1', 'Terminal 2']);

insert into airport_fares (model_id, airport_id, direction, price, included_km, extra_km_rate, tax_percent, is_active)
select m.id, a.id, d.dir::airport_direction, round((3000 + m.seats * 100) / 100) * 100, 50, 25 + m.seats * 0.5, 5, false
from vehicle_models m cross join airports a cross join (values ('pickup'), ('drop')) as d(dir);

insert into route_fares (model_id, origin, destination, destination_aliases, distance_km, duration_text, distance_verified, one_way_fare, permit_charge, tax_percent, is_active)
select m.id, 'Bangalore', r.dest, r.aliases, r.km, r.dur, false, null, r.permit, 5, false
from vehicle_models m cross join (values
  ('Mysore', array['mysuru'], 145, '3–4 hrs', 0),
  ('Coorg', array['madikeri', 'kodagu'], 265, '5–6 hrs', 0),
  ('Ooty', array['udhagamandalam'], 270, '6–7 hrs', 1500),
  ('Chennai', array['madras'], 345, '6–7 hrs', 1500)
) as r(dest, aliases, km, dur, permit);

insert into permit_charges (state_name, keywords, amount, is_active) values
('Tamil Nadu', array['chennai','ooty','coimbatore','madurai','pondicherry','puducherry','kodaikanal','vellore','salem','hosur'], 1500, false),
('Kerala', array['kochi','cochin','munnar','wayanad','alleppey','kozhikode','calicut','thrissur'], 1500, false),
('Andhra Pradesh', array['tirupati','tirumala','chittoor','anantapur','puttaparthi'], 1500, false),
('Goa', array['goa','panaji','madgaon'], 2000, false);

insert into services (slug, title, description, image_url, link_href, is_published, sort_order) values
('weddings-family-events', 'Weddings & Family Events', 'Coordinated group transport for guests, family and the baraat.', '/images/svc-weddings.svg', '/services/wedding-tempo-traveller-bangalore', true, 1),
('corporate-transportation', 'Corporate Transportation', 'Employee shuttles, offsites and client visits with dependable drivers and clean vehicles.', '/images/svc-corporate.svg', '/services/corporate-tempo-traveller-bangalore', true, 2),
('outstation-trips', 'Outstation Trips', 'Round trips and one-way drops from Bangalore to destinations across South India.', '/images/svc-outstation.svg', '/services/outstation-tempo-traveller-from-bangalore', true, 3),
('weekend-getaways', 'Weekend Getaways', 'Coorg, Chikmagalur, Ooty and more. Relax while we handle the road.', '/images/svc-weekend.svg', '/services/weekend-trips-from-bangalore', true, 4),
('airport-local', 'Airport Transfers & Local Sightseeing', 'Kempegowda Airport pickups and drops, plus hourly local packages around Bangalore.', '/images/svc-airport.svg', '/services/airport-transfer-local-sightseeing-bangalore', true, 5);

insert into homepage_sections (key, is_enabled, sort_order, heading, subheading, cta_label, cta_href, max_items, config) values
('hero', true, 1, 'Tempo Traveller & Urbania Rental in Bangalore', 'Book comfortable group travel for outstation trips, weddings, airport transfers and local sightseeing.', null, null, 1, '{}'),
('services', true, 2, 'What you can book with us', 'Open a service to see its vehicles, fares and FAQs.', null, null, 5, '{}'),
('fleet', true, 3, 'Explore Our Fleet & Tariff', 'Transparent per-km rates and local packages, set by our team.', 'View full fleet', '/fleet', 6, '{"categories": ["tempo-traveller", "urbania"]}'),
('why_us', true, 4, 'Why choose TTBooking.in', null, null, null, 4, '{"items": [
  {"title": "Transparent pricing", "body": "Every fare is calculated from our published tariff, and you see inclusions and exclusions before you submit."},
  {"title": "No advance payment to request", "body": "Submit a booking request for free. Our team confirms availability before anything is final."},
  {"title": "Well-kept vehicles", "body": "Tempo Travellers and Urbanias are cleaned and checked before every trip."},
  {"title": "Local Bangalore team", "body": "Talk to people who know the routes, the traffic and the destinations."}
]}'),
('testimonials', true, 5, 'What our travellers say', null, null, null, 8, '{}'),
('google_reviews', false, 6, 'Read our reviews on Google', null, 'See reviews', null, 1, '{}'),
('partners', false, 7, 'Trusted by teams across Bangalore', null, null, null, 12, '{}'),
('faqs', true, 8, 'Frequently asked questions', null, null, null, 8, '{}'),
('seo_directory', true, 9, 'Popular routes & services', null, null, null, 8, '{"types": ["route", "vehicle_category", "vehicle", "location", "service"]}'),
('newsletter', false, 10, 'Get travel ideas & seasonal offers', 'One email a month at most. Unsubscribe anytime.', null, null, 1, '{}'),
('contact_cta', false, 11, 'Planning a group trip?', 'Tell us where you are going and we will suggest the right vehicle.', 'Start booking', '/book', 1, '{}');

insert into navigation_links (location, group_label, label, href, sort_order) values
('header', null, 'Home', '/', 1),
('header', null, 'Fleet', '/fleet', 2),
('header', null, 'Tempo Traveller', '/fleet/tempo-traveller', 3),
('header', null, 'Urbania', '/fleet/urbania', 4),
('header', null, 'Blog', '/blog', 5),
('header', null, 'Contact', '/contact', 6),
('footer', 'Company', 'About & Contact', '/contact', 1),
('footer', 'Company', 'Blog', '/blog', 2),
('footer', 'Fleet', 'Tempo Traveller', '/fleet/tempo-traveller', 1),
('footer', 'Fleet', 'Force Urbania', '/fleet/urbania', 2),
('footer_legal', null, 'Privacy Policy', '/privacy-policy', 1),
('footer_legal', null, 'Terms & Cancellation', '/terms', 2);

insert into faqs (question, answer, sort_order) values
('Do I need to pay online to book?', 'No. Submit a booking request without any payment. Our team reviews availability and confirms your booking by phone and email.', 1),
('Are toll and parking charges included?', 'Toll, parking and state entry permits are usually excluded unless the fare breakdown says otherwise. You can see exactly what is included before you submit.', 2),
('How is the outstation fare calculated?', 'Round trips are charged per kilometre with a minimum distance per day, plus a daily driver allowance. The full formula is shown in your fare breakdown.', 3),
('Can I change or cancel my booking?', 'Yes. Contact us with your booking reference. Cancellation terms are shown on the review page before you submit.', 4);

insert into pages (type, slug, title, h1, excerpt, intro, meta_title, meta_description, route_origin, route_destination, prefill_trip_type, category_id, status, sort_order)
select 'route', 'bangalore-to-mysore-tempo-traveller', 'Bangalore to Mysore Tempo Traveller', 'Bangalore to Mysore Tempo Traveller Rental',
  'Group trips from Bangalore to Mysore Palace, Chamundi Hills and Srirangapatna.',
  'Plan a comfortable group trip from Bangalore to Mysore. Review this draft and add verified route information, stops and pricing before publishing.',
  'Bangalore to Mysore Tempo Traveller | TTBooking.in', 'Hire a Tempo Traveller or Urbania from Bangalore to Mysore and see the full fare breakdown before you book.',
  'Bangalore', 'Mysore', 'round_trip', c.id, 'draft', 1
from vehicle_categories c where c.slug = 'tempo-traveller';

insert into pages (type, slug, title, h1, excerpt, body, meta_description, status, author_name, published_at)
values ('blog', 'planning-a-group-trip-from-bangalore', 'Planning a group trip from Bangalore', 'How to plan a smooth group trip from Bangalore',
 'A practical checklist for choosing the right vehicle, timing and route.',
 '<h2>Pick the right vehicle size</h2><p>Count passengers and luggage. A 12-seater suits families; 17–20 seaters suit larger groups with bags.</p><h2>Start early</h2><p>Leaving before 6 AM avoids most city traffic on outbound highways.</p><h2>Confirm inclusions</h2><p>Check whether tolls, parking and permits are included so there are no surprises.</p>',
 'Practical checklist for planning group travel from Bangalore, covering vehicle size, timing and costs.', 'draft', 'TTBooking.in', null);

-- Service landing pages: one SEO page per service (services.link_href points here; rendered by the CMS route).
-- Copy only states what the site itself offers (fleet, fare rules, booking policy). Prices come from the live tariff sections.
with pg as (
  insert into pages (type, slug, title, h1, excerpt, intro, body, meta_title, meta_description, prefill_trip_type, status, published_at, sort_order)
  values
  ('service', 'services/wedding-tempo-traveller-bangalore', 'Wedding & Family Event Transport', 'Wedding Tempo Traveller & Urbania Rental in Bangalore',
   'Tempo Travellers (12–26 seats) and Force Urbania vans (10–17 seats) with a driver for wedding guests, family and the baraat in Bangalore.',
   'Move guests between the venue, hotels, the airport and the station in air-conditioned Tempo Travellers and Force Urbania vans, each with a driver.',
   $t$<h2>Wedding guest transport in Bangalore</h2>
<p>A wedding usually means several groups on the move at once: family arriving at the airport or railway station, guests travelling between hotels and the venue, and the baraat on the day itself. Booking a Tempo Traveller or Force Urbania keeps each group together on one timetable instead of coordinating a string of cabs.</p>
<p>For functions within the city, book an hourly local package. For a destination wedding outside Bangalore, book an outstation round trip charged per kilometre. If you need more than one vehicle, mention the number of vehicles and their timings in your booking notes so our team can check availability for each.</p>
<h2>Popular uses</h2>
<ul><li>Guest pickups and drops at Kempegowda International Airport, railway stations and bus stands</li><li>Hotel-to-venue shuttles for the mehendi, sangeet, wedding and reception</li><li>Baraat and family transport on the wedding day</li><li>Destination weddings in Mysore, Coorg, Chikmagalur and other nearby towns</li></ul>
<h2>Choosing the right vehicle</h2>
<p>Force Urbania vans seat 10 to 17 and have a premium cabin with individual AC vents, a comfortable choice for close family and elderly guests. For larger groups, Tempo Travellers seat 12 to 26 and have pushback seats and room for luggage. You see the estimated fare with a full breakdown before you submit, and no payment is needed to send a request.</p>$t$,
   'Wedding Tempo Traveller Rental in Bangalore | TTBooking.in',
   'Book Tempo Travellers and Force Urbania vans for weddings, receptions and family functions in Bangalore. AC vehicles with a driver and clear fares.',
   'local', 'published', now(), 1),

  ('service', 'services/corporate-tempo-traveller-bangalore', 'Corporate Transportation', 'Corporate Tempo Traveller & Urbania Rental in Bangalore',
   'Tempo Travellers and Force Urbania vans with a driver for team outings, offsites, client visits and event shuttles in and around Bangalore.',
   'Move teams, visiting clients and event delegates together in one air-conditioned vehicle with a driver, and see the full fare before you book.',
   $t$<h2>Group travel for teams and business events</h2>
<p>Team outings, offsites at resorts outside the city, site visits and conference shuttles are easier when everyone travels in one vehicle instead of a fleet of cabs. Force Urbania vans offer a premium cabin with individual AC vents for executive groups and visiting clients, while Tempo Travellers carry larger teams with luggage.</p>
<h2>Typical corporate trips</h2>
<ul><li>Team outings and offsites to resorts around Bangalore</li><li>Client and delegation visits between offices, hotels and the airport</li><li>Conference and event shuttles across the city</li><li>Site visits and inter-city business travel</li></ul>
<h2>How booking works</h2>
<p>Enter the pickup point, destination and timings to see matching vehicles with an estimated fare and a line-by-line breakdown. Send the request without any payment; our team confirms availability by phone and email. For several vehicles or repeat trips, add the details to your booking notes or contact us directly.</p>$t$,
   'Corporate Tempo Traveller Rental in Bangalore | TTBooking.in',
   'Hire Tempo Travellers and Force Urbania vans in Bangalore for team outings, offsites, client visits and event shuttles. Driver included, clear fares.',
   'local', 'published', now(), 2),

  ('service', 'services/outstation-tempo-traveller-from-bangalore', 'Outstation Trips', 'Outstation Tempo Traveller from Bangalore',
   'Round trips and one-way drops from Bangalore in Tempo Travellers and Force Urbania vans, charged per kilometre with a clear fare breakdown.',
   'Travel from Bangalore to destinations across South India as one group, with a driver and a per-kilometre fare you can check before you book.',
   $t$<h2>Round trips and one-way drops from Bangalore</h2>
<p>Book a round trip when you want the vehicle and driver with you for the whole journey, or a one-way drop when you only need to reach your destination. Both are available in air-conditioned Tempo Travellers (12–26 seats) and Force Urbania vans (10–17 seats).</p>
<h2>How outstation fares are calculated</h2>
<p>Outstation trips are charged per kilometre. Round trips are billed on the higher of the total distance or a minimum distance per day multiplied by the number of days. A daily driver allowance applies, and tolls, parking and state permits are usually extra. Every line appears in your fare breakdown before you submit a request.</p>
<h2>Destinations from Bangalore</h2>
<p>Common group destinations from Bangalore include Mysore, Coorg, Chikmagalur, Ooty, Wayanad, Tirupati and Pondicherry. Enter any destination in the booking form to see vehicles and an estimated fare for your route.</p>$t$,
   'Outstation Tempo Traveller from Bangalore | TTBooking.in',
   'Hire a Tempo Traveller or Force Urbania from Bangalore for round trips and one-way drops across South India. Per-km fares with a full breakdown.',
   'round_trip', 'published', now(), 3),

  ('service', 'services/weekend-trips-from-bangalore', 'Weekend Getaways', 'Weekend Trips from Bangalore by Tempo Traveller',
   'Group weekend getaways from Bangalore to Coorg, Chikmagalur, Ooty, Mysore and Wayanad in a Tempo Traveller or Force Urbania with a driver.',
   'Take the whole group out of the city for the weekend in one air-conditioned vehicle, and let the driver handle the road.',
   $t$<h2>Weekend getaways for friends, families and teams</h2>
<p>A two- or three-day trip works best when the whole group travels together. Choose a Force Urbania for a smaller group or a Tempo Traveller for larger groups with weekend bags, and leave the driving to the driver.</p>
<h2>Popular weekend destinations from Bangalore</h2>
<ul><li><strong>Coorg (Kodagu)</strong>: Coffee estates, Abbey Falls and Dubare</li><li><strong>Chikmagalur</strong>: Mullayanagiri, Baba Budangiri and coffee country</li><li><strong>Ooty and Coonoor</strong>: The Nilgiris, tea gardens and the toy train</li><li><strong>Mysore</strong>: Mysore Palace, Chamundi Hills and Srirangapatna</li><li><strong>Wayanad</strong>: Edakkal Caves and Banasura Sagar</li></ul>
<h2>Know the fare before you go</h2>
<p>Weekend trips are booked as outstation round trips, charged per kilometre with a minimum distance per day and a daily driver allowance. Enter your destination and dates to see the estimated total with a full breakdown, then send a request with no payment needed.</p>$t$,
   'Weekend Trip Tempo Traveller from Bangalore | TTBooking.in',
   'Plan a group weekend trip from Bangalore to Coorg, Chikmagalur, Ooty or Mysore in a Tempo Traveller or Force Urbania with a driver. Per-km fares.',
   'round_trip', 'published', now(), 4),

  ('service', 'services/airport-transfer-local-sightseeing-bangalore', 'Airport Transfers & Local Sightseeing', 'Airport Transfers & Local Sightseeing in Bangalore',
   'Kempegowda International Airport pickups and drops plus hourly local sightseeing packages around Bangalore in Tempo Travellers and Force Urbania vans.',
   'Get your group to or from Kempegowda International Airport together, or keep a vehicle and driver for a day of sightseeing around Bangalore.',
   $t$<h2>Kempegowda Airport pickups and drops</h2>
<p>If you are travelling as a group or with plenty of luggage, book a Tempo Traveller or Force Urbania for pickups and drops at Kempegowda International Airport (BLR). Choose your terminal and set the pickup time around your flight when booking.</p>
<h2>Hourly local packages for sightseeing</h2>
<p>For a day out in the city, a local package keeps the vehicle and driver with you for a fixed number of hours and kilometres, such as 4 hrs / 40 km, 8 hrs / 80 km or 12 hrs / 120 km depending on the vehicle. Extra hours and kilometres are charged at the rates shown in your fare breakdown.</p>
<h2>Places to visit in and around Bangalore</h2>
<ul><li>Lalbagh Botanical Garden and Cubbon Park</li><li>Bangalore Palace and Vidhana Soudha</li><li>ISKCON Temple and the Bull Temple in Basavanagudi</li><li>Nandi Hills at sunrise</li><li>Bannerghatta National Park and Wonderla</li></ul>$t$,
   'Bangalore Airport Tempo Traveller & Local Hire | TTBooking.in',
   'Tempo Traveller and Force Urbania for Kempegowda Airport pickups and drops plus hourly local sightseeing packages in Bangalore. Driver included.',
   'airport', 'published', now(), 5)
  returning id, slug
), sec as (
  insert into page_sections (page_id, kind, heading, data, sort_order)
  select pg.id, v.kind, v.heading, v.data::jsonb, v.ord
  from pg join (values
    ('services/wedding-tempo-traveller-bangalore', 'vehicle_cards', 'Vehicles for weddings and family events', '{}', 2),
    ('services/wedding-tempo-traveller-bangalore', 'pricing_table', 'Wedding transport tariff', '{}', 3),
    ('services/wedding-tempo-traveller-bangalore', 'cta', null, $j${"title": "Planning a wedding in Bangalore?", "body": "Enter the dates, pickup points and timings to see matching vehicles and fares.", "href": "/book?trip=local", "label": "Check vehicles & fares"}$j$, 4),

    ('services/corporate-tempo-traveller-bangalore', 'vehicle_cards', 'Vehicles for corporate travel', '{}', 2),
    ('services/corporate-tempo-traveller-bangalore', 'pricing_table', 'Corporate travel tariff', '{}', 3),
    ('services/corporate-tempo-traveller-bangalore', 'cta', null, $j${"title": "Planning a team trip?", "body": "Enter your pickup point, timings and group size to see vehicles and fares.", "href": "/book?trip=local", "label": "See vehicles & fares"}$j$, 4),

    ('services/outstation-tempo-traveller-from-bangalore', 'vehicle_cards', 'Vehicles for outstation trips', '{}', 2),
    ('services/outstation-tempo-traveller-from-bangalore', 'pricing_table', 'Outstation tariff from Bangalore', '{}', 3),
    ('services/outstation-tempo-traveller-from-bangalore', 'cta', null, $j${"title": "Where are you headed?", "body": "Enter your destination and travel dates to see vehicles and an estimated fare.", "href": "/book?trip=round_trip", "label": "Get an outstation fare"}$j$, 4),

    ('services/weekend-trips-from-bangalore', 'vehicle_cards', 'Vehicles for weekend getaways', '{}', 2),
    ('services/weekend-trips-from-bangalore', 'pricing_table', 'Weekend trip tariff', '{}', 3),
    ('services/weekend-trips-from-bangalore', 'cta', null, $j${"title": "Planning a weekend away?", "body": "Enter your destination and travel dates to see vehicles and fares.", "href": "/book?trip=round_trip", "label": "Plan my weekend trip"}$j$, 4),

    ('services/airport-transfer-local-sightseeing-bangalore', 'vehicle_cards', 'Vehicles for airport transfers and sightseeing', '{}', 2),
    ('services/airport-transfer-local-sightseeing-bangalore', 'pricing_table', 'Airport and local package tariff', '{}', 3),
    ('services/airport-transfer-local-sightseeing-bangalore', 'cta', null, $j${"title": "Need an airport pickup or drop?", "body": "Choose your terminal and pickup time to see vehicles and fares.", "href": "/book?trip=airport", "label": "Book an airport transfer"}$j$, 4)
  ) as v(slug, kind, heading, data, ord) on v.slug = pg.slug
  returning 1
)
insert into faqs (page_id, question, answer, sort_order)
select pg.id, v.q, v.a, v.ord
from pg join (values
  ('services/wedding-tempo-traveller-bangalore', 'Can we book more than one vehicle for a wedding?', 'Yes. Send a request for the vehicle you need and mention the total number of vehicles and their timings in the notes. Our team checks availability for each vehicle and confirms by phone and email.', 1),
  ('services/wedding-tempo-traveller-bangalore', 'Should we book a local package or an outstation trip?', 'For functions within Bangalore, a local package such as 4 hrs / 40 km or 8 hrs / 80 km usually works best. For a wedding in another town, book an outstation round trip, charged per kilometre with a minimum distance per day and a daily driver allowance.', 2),
  ('services/wedding-tempo-traveller-bangalore', 'How early should we book wedding transport?', 'You can book up to a year ahead and as late as 3 hours before pickup. For wedding dates and holidays we recommend booking 1–2 weeks in advance so the right vehicles can be held.', 3),
  ('services/wedding-tempo-traveller-bangalore', 'What is not included in the fare?', 'Fuel and the driver are included. Toll charges, parking fees and state permits are usually extra, and every inclusion and exclusion is listed in your fare breakdown before you submit.', 4),
  ('services/wedding-tempo-traveller-bangalore', 'What if our plans change?', $t$Cancellation is free up to 48 hours before pickup. Cancellations within 48 hours may attract a charge of up to one day's minimum fare. Final terms are confirmed with your booking.$t$, 5),

  ('services/corporate-tempo-traveller-bangalore', 'Can we keep a vehicle for a full day of meetings?', 'Yes. Choose a local package such as 8 hrs / 80 km or 12 hrs / 120 km, depending on the vehicle, and the vehicle and driver stay with your group. Extra hours and kilometres are charged at the rates in your fare breakdown.', 1),
  ('services/corporate-tempo-traveller-bangalore', 'Which vehicle suits executives or visiting clients?', 'Force Urbania vans have a premium cabin with individual AC vents and wide windows, and seat 10 to 17. For larger teams, Tempo Travellers seat 12 to 26.', 2),
  ('services/corporate-tempo-traveller-bangalore', 'Do you provide transport for offsites outside Bangalore?', 'Yes. Book an outstation round trip or one-way drop. Outstation trips are charged per kilometre with a minimum distance per day plus a daily driver allowance, all shown in your fare breakdown.', 3),
  ('services/corporate-tempo-traveller-bangalore', 'How far ahead should we book?', 'At least 3 hours before pickup. For events, offsites and peak dates, we recommend booking 1–2 weeks ahead.', 4),
  ('services/corporate-tempo-traveller-bangalore', 'Do we need to pay online to book?', 'No. Send a booking request without any payment. Our team reviews availability and confirms by phone and email.', 5),

  ('services/outstation-tempo-traveller-from-bangalore', 'What is the difference between a round trip and a one-way drop?', 'On a round trip the vehicle and driver stay with you and bring you back to Bangalore. A one-way drop takes you to your destination only. Your fare breakdown shows exactly how each is calculated.', 1),
  ('services/outstation-tempo-traveller-from-bangalore', 'Is there a minimum distance per day?', 'Yes, for most vehicles. Round trips are billed on the higher of the total distance or the daily minimum multiplied by the number of days. The minimum for each vehicle is listed in the tariff.', 2),
  ('services/outstation-tempo-traveller-from-bangalore', 'Is the driver allowance included?', 'A driver allowance is charged per day on outstation trips and shown as a separate line in your fare breakdown. A night allowance may also apply to some trips.', 3),
  ('services/outstation-tempo-traveller-from-bangalore', 'Are tolls, parking and state permits included?', 'They are usually extra unless your fare breakdown says otherwise. You can see every inclusion and exclusion before you submit.', 4),
  ('services/outstation-tempo-traveller-from-bangalore', 'How long can an outstation trip be?', 'You can book trips of up to 30 days, up to a year in advance.', 5),

  ('services/weekend-trips-from-bangalore', 'How are weekend trips charged?', 'They are charged like outstation round trips. You pay per kilometre on the higher of the total distance or the daily minimum, plus a daily driver allowance. Tolls, parking and permits are usually extra.', 1),
  ('services/weekend-trips-from-bangalore', 'Which vehicle suits a group of 12?', 'A 12 or 13 seater Tempo Traveller or a 13 seater Force Urbania fits a group of 12. If you are carrying a lot of luggage, consider the next size up.', 2),
  ('services/weekend-trips-from-bangalore', 'Can we add stops on the way?', 'Yes. Mention planned stops in the notes when booking. Extra kilometres beyond your plan are charged at the rate shown in your fare breakdown.', 3),
  ('services/weekend-trips-from-bangalore', 'How early should we book for a long weekend?', 'Book at least 3 hours before pickup. For long weekends and holidays we recommend booking 1–2 weeks ahead.', 4),

  ('services/airport-transfer-local-sightseeing-bangalore', 'How do I book an airport pickup or drop?', 'Choose Airport in the booking form, select whether it is a pickup or a drop, pick your terminal and enter the date and time. Our team confirms the booking by phone and email.', 1),
  ('services/airport-transfer-local-sightseeing-bangalore', 'How do local sightseeing packages work?', 'A local package includes a fixed number of hours and kilometres, such as 4 hrs / 40 km or 8 hrs / 80 km. If you go beyond it, extra hours and kilometres are charged at the per-hour and per-km rates shown in your fare breakdown.', 2),
  ('services/airport-transfer-local-sightseeing-bangalore', 'Which vehicle is best for an airport transfer with luggage?', 'For larger groups or heavy luggage, choose a Tempo Traveller (12–26 seats). For a smaller group that wants a premium cabin, a Force Urbania (10–17 seats) works well.', 3),
  ('services/airport-transfer-local-sightseeing-bangalore', 'Are tolls and parking included?', 'Tolls and parking are usually extra unless your fare breakdown says otherwise. Fuel and the driver are included.', 4)
) as v(slug, q, a, ord) on v.slug = pg.slug;

-- Sample blog posts: one per format (route guide, explainer, checklist, comparison, listicle, how-to).
-- Each post is a single HTML body (headings, lists, a table, images and Book buttons), edited in Admin → Blog posts.
insert into pages (type, slug, title, h1, excerpt, intro, body, hero_image_url, meta_title, meta_description, prefill_trip_type, author_name, tags, featured, sort_order, status, published_at)
values
('blog', 'bangalore-to-coorg-by-tempo-traveller', 'Bangalore to Coorg by Tempo Traveller: route, stops and tips', 'Bangalore to Coorg by Tempo Traveller: route, stops and tips',
 'Plan a group trip from Bangalore to Coorg: the route via Mysore, stops at Srirangapatna and Kushalnagar, sights near Madikeri and how fares work.',
 null,
 $t$<p>Coorg (Kodagu) sits in the Western Ghats, about five to six hours from Bangalore by road. This guide covers the route to Madikeri, places to stop on the way, what to see once you arrive and how the fare is worked out.</p>
<h2>Route and distance</h2>
<p>Madikeri, the main town in Coorg, is roughly 250 to 270 km from central Bangalore. Most groups take the Bangalore–Mysore Expressway to Mysore, then continue through Hunsur and Periyapatna to Kushalnagar and Madikeri. With one meal break, the drive usually takes 5 to 6 hours.</p>
<p>The expressway is a toll road. Tolls are not part of the fare, so they show up as an extra in your fare breakdown.</p>
<h2>When to go</h2>
<p>October to March has the most comfortable weather for sightseeing. The monsoon, from June to September, fills the waterfalls but brings heavy rain and slower roads, so allow extra time.</p>
<h2>Choosing a vehicle</h2>
<p>For 10 to 17 people, a <a href="/fleet/urbania">Force Urbania</a> has a premium cabin with individual AC vents. For larger groups or more luggage, pick a 17, 20 or 26 seater <a href="/fleet/tempo-traveller">Tempo Traveller</a>.</p>
<h2>How the fare works</h2>
<p>Coorg trips are booked as outstation round trips. You pay per kilometre for the distance both ways, plus a driver allowance for each day and a night allowance for each night away. Some vehicles also have a minimum distance per day, listed in the tariff below. Read <a href="/blog/how-tempo-traveller-fares-work">how Tempo Traveller fares work</a> for a worked example.</p>
<h2>Stops on the way</h2>
<ol><li><strong>Bangalore to Mysore:</strong> Take the Bangalore–Mysore Expressway. Leaving before 6 AM avoids most of the city traffic.</li><li><strong>Srirangapatna:</strong> Tipu Sultan&#39;s summer palace and the Ranganathaswamy Temple are just off the highway before Mysore.</li><li><strong>Mysore:</strong> A good place for breakfast or lunch before the road turns west towards Hunsur.</li><li><strong>Bylakuppe and Kushalnagar:</strong> The Namdroling Monastery, known as the Golden Temple, and the Dubare elephant camp are close to Kushalnagar.</li><li><strong>Madikeri:</strong> The main town of Coorg, with Raja&#39;s Seat and Abbey Falls a short drive away.</li></ol>
<h2>What to see in Coorg</h2>
<h3>Abbey Falls</h3>
<p>A waterfall between coffee estates, a short drive from Madikeri. It is at its fullest after the monsoon.</p>
<h3>Raja&#39;s Seat</h3>
<p>A garden viewpoint in Madikeri facing the hills, busiest at sunset.</p>
<h3>Dubare Elephant Camp</h3>
<p>A forest camp on the Kaveri near Kushalnagar where elephants are bathed in the morning.</p>
<h3>Namdroling Monastery</h3>
<p>The large Tibetan monastery at Bylakuppe, known as the Golden Temple.</p>
<h3>Talacauvery</h3>
<p>The source of the Kaveri river, high in the Brahmagiri hills.</p>
<h3>Mandalpatti</h3>
<p>A hilltop viewpoint reached by jeep from the end of the road.</p>
<p><strong>Planning a Coorg trip?</strong> Enter your dates to see vehicles and an estimated fare for Madikeri.</p>
<p><a class="cta-button" href="/book?trip=round_trip&amp;to=Madikeri">Get a Coorg fare</a></p>$t$,
 '/images/hero/tempo/tempo.webp', 'Bangalore to Coorg by Tempo Traveller | TTBooking.in',
 'Plan a group trip from Bangalore to Coorg: the route via Mysore, stops at Srirangapatna and Kushalnagar, sights near Madikeri and how fares work.',
 'round_trip', 'TTBooking.in', array['Routes', 'Coorg', 'Weekend trips'], true, 1, 'published', now()),

('blog', 'how-tempo-traveller-fares-work', 'How Tempo Traveller fares work in Bangalore', 'How Tempo Traveller fares work in Bangalore',
 'How outstation, local and airport fares are calculated for Tempo Travellers and Urbanias in Bangalore, with a worked example and what is usually extra.',
 null,
 $t$<p>Every fare on TTBooking.in is built from the same few parts. Once you know them, you can check any fare breakdown line by line.</p>
<h2>Outstation trips are charged per kilometre</h2>
<p>For round trips and one-way drops outside the city, the main charge is the distance multiplied by the vehicle's per-km rate. On a round trip the distance is counted both ways.</p>
<h2>Some vehicles have a daily minimum</h2>
<p>A vehicle can have a minimum distance per day. On a round trip you are charged for the higher of the actual distance or the minimum multiplied by the number of days. One-way drops can have a minimum distance too. Each vehicle's minimum is listed in the tariff.</p>
<h2>Driver allowance and night allowance</h2>
<p>The driver allowance is charged for each calendar day of the trip. When a trip runs overnight, a night allowance is added for each night. Both appear as separate lines in your fare breakdown.</p>
<h2>A worked example</h2>
<p>At the time of writing, the 13 seater Tempo Traveller costs ₹26 per km, with a ₹500 daily driver allowance, a ₹500 night allowance and no daily minimum. A two-day round trip to a town 200 km away works out like this:</p>
<ul><li>Distance: 200 km × 2 ways = 400 km × ₹26 = ₹10,400</li><li>Driver allowance: ₹500 × 2 days = ₹1,000</li><li>Night allowance: ₹500 × 1 night = ₹500</li><li>Total before extras: ₹11,900</li></ul>
<p>If the same trip used a vehicle with a 250 km daily minimum, the distance charge would be on 500 km (2 days × 250 km), because that is more than the 400 km driven.</p>
<h2>Local packages</h2>
<p>Within Bangalore, local packages bundle a fixed number of hours and kilometres, such as 4 hrs / 40 km, 8 hrs / 80 km or 12 hrs / 120 km, depending on the vehicle. Time or distance beyond the package is charged at the extra-hour and extra-km rates in the tariff.</p>
<h2>Airport transfers</h2>
<p>Pickups and drops at Kempegowda International Airport have a fixed price for each direction that includes a set distance. Extra kilometres are charged at the vehicle's extra-km rate.</p>
<h2>What is usually extra</h2>
<p>Fuel and the driver are included. Toll charges, parking fees and state permits are usually extra, and taxes are added where they apply. Your fare breakdown lists every inclusion and exclusion before you send a request.</p>
<p><strong>Want an exact fare?</strong> Enter your route and dates to see the full breakdown for each vehicle.</p>
<p><a class="cta-button" href="/book">Check fares</a></p>$t$,
 '/images/hero/Urbania Minibus Fleet Showroom.png', 'How Tempo Traveller Fares Work in Bangalore | TTBooking.in',
 'How outstation, local and airport fares are calculated for Tempo Travellers and Urbanias in Bangalore, with a worked example and what is usually extra.',
 null, 'TTBooking.in', array['Fares', 'Pricing'], false, 2, 'published', now()),

('blog', 'wedding-transport-checklist-bangalore', 'Wedding transport checklist for Bangalore', 'Wedding transport checklist for Bangalore',
 'Plan wedding guest transport in Bangalore: count guests per function, list pickup points, set timings and choose Tempo Traveller or Urbania sizes.',
 null,
 $t$<p>Guest transport is easy to leave until the last week. This checklist covers what to decide early and what to share when you book, so guests reach each function on time.</p>
<h2>Count guests for each function</h2>
<p>Guest numbers change between the mehendi, sangeet, wedding and reception. Count how many people need transport for each one, not only the total guest list.</p>
<h2>List every pickup point</h2>
<p>Write down each hotel, home and station with a landmark and a contact number. Pickups spread across the city take longer, so group guests by area where you can.</p>
<h2>Set timings with a buffer</h2>
<p>Plan the first pickup well before each function starts and agree return times for late events. Time beyond a local package is charged at the extra-hour rate, so a realistic schedule keeps the fare predictable.</p>
<h2>Choose vehicle sizes</h2>
<p>Force Urbania vans seat 10 to 17 and suit close family and elderly guests. Tempo Travellers seat 12 to 26 and suit larger groups with luggage. A mix of sizes often fits a guest list better than several vehicles of one size.</p>
<h2>Name one coordinator</h2>
<p>Give the transport team one family contact who knows the guest list and timings, and add their number to the booking notes.</p>
<h2>Checklist before you book</h2>
<ul><li><strong>Guest count per function:</strong> How many people travel to each event.</li><li><strong>Pickup addresses:</strong> Hotels, homes and stations, with landmarks.</li><li><strong>Timings:</strong> First pickup, function start and return time for each day.</li><li><strong>Vehicle sizes:</strong> Urbania for 10 to 17 guests, Tempo Traveller for 12 to 26.</li><li><strong>Luggage:</strong> Out-of-town guests arriving with bags.</li><li><strong>One coordinator:</strong> A family contact for the driver and our team.</li></ul>
<h2>Related pages</h2>
<ul><li><a href="/services/wedding-tempo-traveller-bangalore">Wedding transport in Bangalore</a></li><li><a href="/services/airport-transfer-local-sightseeing-bangalore">Airport transfers</a></li><li><a href="/fleet/tempo-traveller">Tempo Traveller fleet</a></li><li><a href="/fleet/urbania">Force Urbania fleet</a></li></ul>
<h2>Check vehicles and fares for your wedding</h2>
<p><a class="cta-button" href="/book">Check fares</a></p>$t$,
 '/images/hero/tempo/tempo.webp', 'Wedding Transport Checklist for Bangalore | TTBooking.in',
 'Plan wedding guest transport in Bangalore: count guests per function, list pickup points, set timings and choose Tempo Traveller or Urbania sizes.',
 'local', 'TTBooking.in', array['Weddings', 'Checklist'], false, 3, 'published', now()),

('blog', 'tempo-traveller-vs-urbania', 'Tempo Traveller vs Force Urbania: which should you book?', 'Tempo Traveller vs Force Urbania: which should you book?',
 'Compare Tempo Traveller and Force Urbania for group trips from Bangalore: seats, cabin, luggage and which trips each van suits best.',
 null,
 $t$<p>Both vans carry groups with a driver, and both are air-conditioned. The differences are in seats, cabin and the trips they suit best.</p>
<h2>Group size</h2>
<p>Tempo Travellers come in 12, 13, 17, 20 and 26 seat versions. Force Urbania vans come in 10, 13 and 17 seats. Pick the smallest vehicle that fits everyone and their luggage.</p>
<h2>Cabin and comfort</h2>
<p>The Urbania is built on a monocoque body, which gives it a car-like ride, and it has individual AC vents, large windows and reclining or captain seats. Tempo Travellers have pushback seats, a music system and a luggage carrier on most models, and the 20 seater and 12 seater luxury add an LED TV.</p>
<h2>Which one to book</h2>
<p>Choose a Tempo Traveller for large groups, weddings, pilgrimages and long outstation trips with plenty of luggage. Choose an Urbania for executive groups, airport transfers and weekend getaways where a smaller group wants a premium cabin.</p>
<p>Fares depend on the vehicle and the trip. Compare both in the booking results, where every fare shows its full breakdown before you submit.</p>
<h2>Side by side</h2>
<table><tbody><tr><th>Feature</th><th>Tempo Traveller</th><th>Force Urbania</th></tr><tr><td>Seats</td><td>12 to 26</td><td>10 to 17</td></tr><tr><td>Seating</td><td>Pushback seats; captain seats in the 12 seater luxury</td><td>Reclining or captain seats</td></tr><tr><td>Air conditioning</td><td>AC in every model</td><td>Individual AC vents</td></tr><tr><td>Extras</td><td>Music system, luggage carrier, LED TV on some models</td><td>USB charging, reading lights</td></tr><tr><td>Suits</td><td>Large groups, weddings, pilgrimages, outstation trips</td><td>Executive groups, airport transfers, weekend getaways</td></tr></tbody></table>
<h2>Photos</h2>
<img src="/images/hero/tempo/tempo.webp" alt="Force Tempo Traveller exterior">
<img src="/images/hero/Urbania Minibus Fleet Showroom.png" alt="Force Urbania vans parked in a row">$t$,
 '/images/hero/Urbania Minibus Fleet Showroom.png', 'Tempo Traveller vs Urbania: Which to Book? | TTBooking.in',
 'Compare Tempo Traveller and Force Urbania for group trips from Bangalore: seats, cabin, luggage and which trips each van suits best.',
 null, 'TTBooking.in', array['Fleet', 'Comparison'], false, 4, 'published', now()),

('blog', 'weekend-trips-from-bangalore-by-road', 'Weekend trips from Bangalore by road', 'Weekend trips from Bangalore by road',
 'Six weekend road trips from Bangalore for groups: Mysore, Coorg, Chikmagalur, Kabini, Ooty and Wayanad, with sights and planning tips.',
 null,
 $t$<p>Each of these places works as a two- or three-day group trip from Bangalore by Tempo Traveller or Urbania.</p>
<h2>How to pick a destination</h2>
<p>Match the drive to the time you have. Mysore suits a day trip or one night away. Coorg, Chikmagalur and Kabini need two days to enjoy without rushing. Ooty and Wayanad are longer drives, so plan two to three days.</p>
<h2>Interstate permits</h2>
<p>Ooty is in Tamil Nadu and Wayanad is in Kerala, so these trips need an interstate permit for the vehicle. Permits are usually extra, and your fare breakdown shows whether one is included.</p>
<h2>Plan the drive</h2>
<p>Leave early, add your stops to the booking notes and check the fare breakdown for tolls and permits. For a detailed route, read the <a href="/blog/bangalore-to-coorg-by-tempo-traveller">Bangalore to Coorg guide</a>.</p>
<h2>Six weekend destinations</h2>
<h3>Mysore</h3>
<p>Mysore Palace, Chamundi Hills and Brindavan Gardens, with Srirangapatna on the way.</p>
<h3>Coorg (Kodagu)</h3>
<p>Coffee estates, Abbey Falls, Raja&#39;s Seat and the Dubare elephant camp.</p>
<h3>Chikmagalur</h3>
<p>Mullayanagiri, Baba Budangiri and Hebbe Falls among the coffee estates.</p>
<h3>Kabini</h3>
<p>Riverside stays and safaris in Nagarhole National Park.</p>
<h3>Ooty and Coonoor</h3>
<p>Tea gardens, the Government Botanical Garden and the Nilgiri Mountain Railway.</p>
<h3>Wayanad</h3>
<p>Edakkal Caves, Banasura Sagar Dam and the trek to Chembra Peak.</p>
<h2>Plan your trip</h2>
<ul><li><a href="/services/weekend-trips-from-bangalore">Weekend getaways</a></li><li><a href="/services/outstation-tempo-traveller-from-bangalore">Outstation trips</a></li><li><a href="/blog/bangalore-to-coorg-by-tempo-traveller">Bangalore to Coorg guide</a></li><li><a href="/blog/how-tempo-traveller-fares-work">How fares work</a></li></ul>$t$,
 '/images/hero/tempo/tempo.webp', 'Weekend Trips from Bangalore by Road | TTBooking.in',
 'Six weekend road trips from Bangalore for groups: Mysore, Coorg, Chikmagalur, Kabini, Ooty and Wayanad, with sights and planning tips.',
 null, 'TTBooking.in', array['Destinations', 'Weekend trips'], false, 5, 'published', now()),

('blog', 'planning-a-group-trip-from-bangalore', 'How to plan a smooth group trip from Bangalore', 'How to plan a smooth group trip from Bangalore',
 'Plan a group trip from Bangalore in five steps: choose the vehicle size and trip type, fix your timing, check what the fare includes and add stops.',
 null,
 $t$<p>Most group trips come down to five decisions. Make them in this order and booking takes a few minutes.</p>
<h2>1. Count people and luggage</h2>
<p>Count everyone travelling and how many bags they will bring. A 12 seater suits a family group, 17 to 20 seaters suit larger groups with bags, and the 26 seater is available on enquiry for the biggest groups.</p>
<h2>2. Choose the trip type</h2>
<ul><li><strong>Outstation round trip:</strong> The vehicle stays with you and brings you back.</li><li><strong>One-way drop:</strong> You are dropped at your destination.</li><li><strong>Local package:</strong> A set number of hours and kilometres within Bangalore.</li><li><strong>Airport transfer:</strong> A pickup or drop at Kempegowda International Airport.</li></ul>
<h2>3. Fix dates and a start time</h2>
<p>Book at least 3 hours before pickup, and 1 to 2 weeks ahead for weekends, weddings and holidays. Leaving before 6 AM avoids most city traffic on the highways out of Bangalore.</p>
<h2>4. Check what the fare includes</h2>
<p>Fuel and the driver are included. Tolls, parking and state permits are usually extra, and outstation trips add a daily driver allowance. The fare breakdown shows every line before you submit. <a href="/blog/how-tempo-traveller-fares-work">See how fares are calculated</a>.</p>
<h2>5. Share stops and pickup points</h2>
<p>Add planned stops, extra pickup points and anything the driver should know to the booking notes. Our team confirms your booking by phone and email.</p>
<h2>Pre-trip checklist</h2>
<ul><li><strong>Passenger and luggage count:</strong> Everyone travelling, plus bags.</li><li><strong>Trip type:</strong> Round trip, one way, local package or airport transfer.</li><li><strong>Dates and pickup time:</strong> At least 3 hours ahead, and 1 to 2 weeks for busy dates.</li><li><strong>Pickup address:</strong> With a landmark and a contact number.</li><li><strong>Stops on the way:</strong> Listed in the booking notes.</li><li><strong>Fare breakdown checked:</strong> Inclusions, exclusions and driver allowance.</li></ul>
<h2>Plan by trip type</h2>
<ul><li><a href="/services/wedding-tempo-traveller-bangalore">Weddings and family events</a></li><li><a href="/services/corporate-tempo-traveller-bangalore">Corporate travel</a></li><li><a href="/services/outstation-tempo-traveller-from-bangalore">Outstation trips</a></li><li><a href="/services/weekend-trips-from-bangalore">Weekend getaways</a></li><li><a href="/services/airport-transfer-local-sightseeing-bangalore">Airport and local trips</a></li></ul>
<p><strong>Ready to plan your trip?</strong> Enter your route and dates to see vehicles and fares.</p>
<p><a class="cta-button" href="/book">Plan your trip</a></p>$t$,
 '/images/hero/Urbania Minibus Fleet Showroom.png', 'How to Plan a Group Trip from Bangalore | TTBooking.in',
 'Plan a group trip from Bangalore in five steps: choose the vehicle size and trip type, fix your timing, check what the fare includes and add stops.',
 null, 'TTBooking.in', array['Planning', 'Group travel'], false, 6, 'published', now())
on conflict (slug) do update set
  title = excluded.title, h1 = excluded.h1, excerpt = excluded.excerpt, intro = excluded.intro, body = excluded.body,
  hero_image_url = excluded.hero_image_url, meta_title = excluded.meta_title, meta_description = excluded.meta_description,
  prefill_trip_type = excluded.prefill_trip_type, author_name = excluded.author_name, tags = excluded.tags,
  featured = excluded.featured, sort_order = excluded.sort_order, status = excluded.status,
  published_at = coalesce(pages.published_at, excluded.published_at);

delete from page_sections where page_id in (select id from pages where type = 'blog' and slug in ('bangalore-to-coorg-by-tempo-traveller', 'how-tempo-traveller-fares-work', 'wedding-transport-checklist-bangalore', 'tempo-traveller-vs-urbania', 'weekend-trips-from-bangalore-by-road', 'planning-a-group-trip-from-bangalore'));
delete from faqs where page_id in (select id from pages where type = 'blog' and slug in ('bangalore-to-coorg-by-tempo-traveller', 'how-tempo-traveller-fares-work', 'wedding-transport-checklist-bangalore', 'tempo-traveller-vs-urbania', 'weekend-trips-from-bangalore-by-road', 'planning-a-group-trip-from-bangalore'));

-- Posts keep their content in the body. The only blocks left show live data: vehicle cards and the fare table.
insert into page_sections (page_id, kind, heading, data, sort_order)
select p.id, v.kind, v.heading, v.data::jsonb, v.ord
from pages p join (values
  ('bangalore-to-coorg-by-tempo-traveller', 'pricing_table', 'Outstation tariff', '{}', 1),
  ('how-tempo-traveller-fares-work', 'pricing_table', 'Current tariff', '{}', 1),
  ('tempo-traveller-vs-urbania', 'vehicle_cards', 'Every vehicle in the fleet', '{}', 1),
  ('tempo-traveller-vs-urbania', 'pricing_table', 'Current tariff', '{}', 2)
) as v(slug, kind, heading, data, ord) on v.slug = p.slug
where p.type = 'blog';

insert into faqs (page_id, question, answer, sort_order)
select p.id, v.q, v.a, v.ord
from pages p join (values
  ('bangalore-to-coorg-by-tempo-traveller', 'How far is Coorg from Bangalore?', 'Madikeri is roughly 250 to 270 km from central Bangalore, usually 5 to 6 hours by road with a short break.', 1),
  ('bangalore-to-coorg-by-tempo-traveller', 'Do we need an interstate permit for Coorg?', 'No. Coorg is in Karnataka, so a trip from Bangalore stays within the state.', 2),
  ('bangalore-to-coorg-by-tempo-traveller', 'How many days should we plan?', $t$Two days covers Madikeri, Abbey Falls, Raja's Seat and Dubare. Add a third day for Talacauvery or south Coorg.$t$, 3),
  ('bangalore-to-coorg-by-tempo-traveller', 'Which vehicle suits a group of 15?', 'A 17 seater Tempo Traveller or a 17 seater Force Urbania fits 15 people with some room for luggage.', 4),

  ('how-tempo-traveller-fares-work', 'Why does my fare show more kilometres than I will drive?', 'The vehicle has a minimum distance per day. On a round trip you pay for the higher of the actual distance or the daily minimum multiplied by the number of days.', 1),
  ('how-tempo-traveller-fares-work', 'Is fuel included?', 'Yes. Fuel and the driver are included in every fare.', 2),
  ('how-tempo-traveller-fares-work', 'Are tolls and parking included?', 'Usually not. Tolls, parking and state permits are listed as extras in your fare breakdown unless it says they are included.', 3),
  ('how-tempo-traveller-fares-work', 'Do I pay anything to send a booking request?', 'No. Requests are free. Our team checks availability and confirms by phone and email.', 4),

  ('wedding-transport-checklist-bangalore', 'Can we book vehicles for several days of functions?', 'Yes. Book each day as a local package, or as an outstation round trip if the wedding is outside Bangalore. Mention the full schedule in your booking notes.', 1),
  ('wedding-transport-checklist-bangalore', 'What if a function runs late?', 'Extra hours and kilometres beyond your package are charged at the rates shown in your fare breakdown.', 2),
  ('wedding-transport-checklist-bangalore', 'How early should we book?', 'You can book up to a year ahead. For wedding dates we recommend booking at least 1–2 weeks before, so the right vehicles can be held.', 3),

  ('tempo-traveller-vs-urbania', 'Which is better for a family of 12?', 'Both fit. A 12 seater Tempo Traveller has a luggage carrier, while a 13 seater Force Urbania has a premium cabin with individual AC vents.', 1),
  ('tempo-traveller-vs-urbania', 'Are both vans air-conditioned?', 'Yes. Every Tempo Traveller and Urbania in the fleet has AC, and the Urbania also has individual AC vents.', 2),
  ('tempo-traveller-vs-urbania', 'Can I see the fare for both before booking?', 'Yes. Enter your trip in the booking form to see each vehicle''s estimate, or a custom quote where a rate is not published yet.', 3),

  ('weekend-trips-from-bangalore-by-road', 'Which of these trips is closest to Bangalore?', 'Mysore. With the Bangalore–Mysore Expressway it works as a day trip or a one-night stay.', 1),
  ('weekend-trips-from-bangalore-by-road', 'Do trips to Ooty and Wayanad need a permit?', 'Yes. Ooty is in Tamil Nadu and Wayanad is in Kerala, so the vehicle needs an interstate permit. It is usually extra and listed in your fare breakdown.', 2),
  ('weekend-trips-from-bangalore-by-road', 'Can we visit two places on one trip?', 'Yes. Add both stops to your booking notes. Extra kilometres are charged at the rate in your fare breakdown.', 3),

  ('planning-a-group-trip-from-bangalore', 'How early should I book a Tempo Traveller?', 'At least 3 hours before pickup. For weekends, weddings and holidays, book 1–2 weeks ahead.', 1),
  ('planning-a-group-trip-from-bangalore', 'Do I need to pay to book?', 'No. Booking requests are free, and our team confirms availability by phone and email.', 2),
  ('planning-a-group-trip-from-bangalore', 'Can I change my booking after sending a request?', 'Yes. Contact us with your booking reference. Cancellation is free up to 48 hours before pickup.', 3)
) as v(slug, q, a, ord) on v.slug = p.slug
where p.type = 'blog';
