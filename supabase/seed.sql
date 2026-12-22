-- Starter data. Replace the locations with real, well-known places on campus.
insert into public.categories (name, slug, is_sensitive, sort_order) values
  ('Phone', 'phone', false, 1),
  ('Laptop or tablet', 'laptop', false, 2),
  ('ID card', 'id-card', true, 3),
  ('ATM or bank card', 'bank-card', true, 4),
  ('Wallet or purse', 'wallet', false, 5),
  ('Bag', 'bag', false, 6),
  ('Keys', 'keys', false, 7),
  ('Books and notes', 'books', false, 8),
  ('Calculator', 'calculator', false, 9),
  ('Earphones or charger', 'accessories', false, 10),
  ('Clothing', 'clothing', false, 11),
  ('Jewellery or watch', 'jewellery', false, 12),
  ('Other', 'other', false, 99)
on conflict do nothing;

insert into public.locations (name, zone, sort_order) values
  ('Library', 'Academic', 1),
  ('Lecture theatres', 'Academic', 2),
  ('Faculty of Engineering', 'Academic', 3),
  ('Faculty of Science', 'Academic', 4),
  ('Laboratories and workshops', 'Academic', 5),
  ('Male hostels', 'Hostels', 6),
  ('Female hostels', 'Hostels', 7),
  ('Cafeteria', 'Services', 8),
  ('Mosque', 'Worship', 9),
  ('Chapel', 'Worship', 10),
  ('Sports complex', 'Sports', 11),
  ('Admin block', 'Services', 12),
  ('Car park', 'Services', 13),
  ('Shuttle or bus', 'Transport', 14),
  ('Other place on campus', 'Other', 99)
on conflict do nothing;

insert into public.site_settings (key, value, is_public, description) values
  ('site_name', '"AFIT Lost & Found Hub"', true, 'Name shown across the site'),
  ('expiry_days', '60', true, 'Days before a post expires unless renewed'),
  ('retention_days', '180', false, 'Days after a post ends before personal details are removed'),
  ('flag_threshold', '3', false, 'Reports from different devices before a post is hidden'),
  ('max_reports_per_day', '3', false, 'Posts allowed per device and network each day'),
  ('max_claims_per_day', '5', false, 'Claims allowed per device and network each day'),
  ('require_found_photo', 'false', true, 'Require at least one photo for found items'),
  ('contact_email', '"hello@example.com"', true, 'Public contact email'),
  ('contact_whatsapp', '""', true, 'Public WhatsApp number for the team, optional'),
  ('announcement', '""', true, 'Short notice shown at the top of every page, optional'),
  ('handover_places', '["In front of the library", "Cafeteria entrance", "Main gate security post"]', true, 'Suggested safe places for handovers')
on conflict (key) do nothing;
