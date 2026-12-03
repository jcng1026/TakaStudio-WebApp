-- Local and CI seed data, loaded by `supabase db reset` / `supabase start`. Never put real customer data here.
-- Photos for these themes are uploaded separately by `npm run db:seed-media` (local only; needs design/assets).

-- ---------------------------------------------------------------- local test accounts (local stack only)
-- Owner: owner@takastudio.test / local-owner-password   Admin: admin@takastudio.test / local-admin-password
-- owner2@ / admin2@ / owner3@ / admin3@ (same passwords) exist so parallel end-to-end tests never share an account.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'owner@takastudio.test', extensions.crypt('local-owner-password', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'admin@takastudio.test', extensions.crypt('local-admin-password', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
   'owner2@takastudio.test', extensions.crypt('local-owner-password', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated',
   'admin2@takastudio.test', extensions.crypt('local-admin-password', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated',
   'owner3@takastudio.test', extensions.crypt('local-owner-password', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated',
   'admin3@takastudio.test', extensions.crypt('local-admin-password', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), u.id, u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now(), now()
from auth.users u
where u.email like '%@takastudio.test';

insert into public.admins (user_id, role, display_name) values
  ('10000000-0000-4000-8000-000000000001', 'owner', 'Owner'),
  ('10000000-0000-4000-8000-000000000002', 'admin', 'Helper'),
  ('10000000-0000-4000-8000-000000000003', 'owner', 'Owner two'),
  ('10000000-0000-4000-8000-000000000004', 'admin', 'Helper two'),
  ('10000000-0000-4000-8000-000000000005', 'owner', 'Owner three'),
  ('10000000-0000-4000-8000-000000000006', 'admin', 'Helper three');

-- ---------------------------------------------------------------- sample themes (from the approved mock)
insert into public.themes (id, slug, set_no, title, description, props, tags, available_from, available_to) values
  ('20000000-0000-4000-8000-000000000001', 'cyberpunk', 1, 'Cyberpunk',
   'A reactor room with neon rings, steel grating and hanging cables. Built for sci-fi, mecha and dystopia cosplay.',
   array['Reactor ring lights', 'Steel barrels', 'Chains and cables', 'Pipe railing', 'Smoke machine'],
   array['Sci-fi', 'Neon', 'Industrial'], null, null),
  ('20000000-0000-4000-8000-000000000002', 'fantasy-christmas', 2, 'Fantasy Christmas',
   'A cosy living room for the holidays: fireplace, a giant teddy bear, a golden star tree and a crystal decanter corner.',
   array['Fireplace', 'Giant teddy bear', 'Christmas tree', 'Gift boxes', 'Crystal decanter'],
   array['Seasonal', 'Cosy', 'Warm light'], public.studio_today() - 30, public.studio_today() + 28),
  ('20000000-0000-4000-8000-000000000003', 'retro-bar', 3, 'Retro Bar',
   'A hidden bar for grown-ups: a wall of bottles, a leather armchair, a fireplace and warm lamplight.',
   array['Bar counter', 'Bottle wall', 'Leather armchair', 'Vintage lamp', 'Fireplace'],
   array['Vintage', 'Moody', 'Warm light'], null, null),
  ('20000000-0000-4000-8000-000000000004', 'japanese-classroom', 4, 'Japanese Classroom',
   'A daylight school classroom with wooden desks, a chalkboard and steel lockers.',
   array['Wooden desks', 'Chalkboard', 'Lockers', 'Teacher''s desk'],
   array['Daylight', 'School', 'Slice of life'], null, null),
  ('20000000-0000-4000-8000-000000000005', 'halloween-temple', 5, 'Halloween Temple',
   'A dark temple of candles, stained glass and pumpkins.',
   array['Stained glass arch', 'Candles', 'Skulls', 'Pumpkins', 'Red drapes'],
   array['Seasonal', 'Gothic', 'Candlelight'], public.studio_today() - 60, public.studio_today() - 2),
  ('20000000-0000-4000-8000-000000000006', 'gothic-chapel', 6, 'Gothic Chapel',
   'Candles, stone arches and a long aisle. A limited run.',
   array['Stone arches', 'Candles', 'Long aisle'],
   array['Gothic', 'Candlelight'], public.studio_today() + 43, public.studio_today() + 87);

-- Limited-time sets have their own prices.
insert into public.theme_price_overrides (theme_id, package_id, adult_price, student_price, adult_extra_hour, student_extra_hour) values
  ('20000000-0000-4000-8000-000000000002', 'basic', 190, 135, 130, 80),
  ('20000000-0000-4000-8000-000000000002', 'small', 348, 228, null, null);

-- Photo rows; the files are uploaded by `npm run db:seed-media` under the same paths.
insert into public.theme_photos (theme_id, storage_path, position, focal_point, alt) values
  ('20000000-0000-4000-8000-000000000001', 'themes/20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000101.webp', 0, '50% 40%', 'Cyberpunk reactor room'),
  ('20000000-0000-4000-8000-000000000001', 'themes/20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000102.webp', 1, '50% 50%', 'Cyberpunk set'),
  ('20000000-0000-4000-8000-000000000001', 'themes/20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000103.webp', 2, '50% 50%', 'Cyberpunk set'),
  ('20000000-0000-4000-8000-000000000002', 'themes/20000000-0000-4000-8000-000000000002/30000000-0000-4000-8000-000000000201.webp', 0, '50% 62%', 'Fantasy Christmas living room'),
  ('20000000-0000-4000-8000-000000000002', 'themes/20000000-0000-4000-8000-000000000002/30000000-0000-4000-8000-000000000202.webp', 1, '50% 50%', 'Fantasy Christmas set'),
  ('20000000-0000-4000-8000-000000000003', 'themes/20000000-0000-4000-8000-000000000003/30000000-0000-4000-8000-000000000301.webp', 0, '50% 50%', 'Retro Bar'),
  ('20000000-0000-4000-8000-000000000003', 'themes/20000000-0000-4000-8000-000000000003/30000000-0000-4000-8000-000000000302.webp', 1, '50% 40%', 'Retro Bar set'),
  ('20000000-0000-4000-8000-000000000004', 'themes/20000000-0000-4000-8000-000000000004/30000000-0000-4000-8000-000000000401.webp', 0, '50% 88%', 'Japanese Classroom'),
  ('20000000-0000-4000-8000-000000000005', 'themes/20000000-0000-4000-8000-000000000005/30000000-0000-4000-8000-000000000501.webp', 0, '50% 50%', 'Halloween Temple'),
  ('20000000-0000-4000-8000-000000000005', 'themes/20000000-0000-4000-8000-000000000005/30000000-0000-4000-8000-000000000502.webp', 1, '50% 50%', 'Halloween Temple set');

-- ---------------------------------------------------------------- sample promotions
insert into public.promotions (id, title, body, fine_print, when_label, poster_path, button_label, button_link, sort_order) values
  ('40000000-0000-4000-8000-000000000001', 'Christmas set offer: 20% off',
   'Our thank-you for a year of shoots. 20% off bookings on the Fantasy Christmas set this month.',
   'The discount is applied when we approve your enquiry.', '1–31 Dec',
   'promotions/40000000-0000-4000-8000-000000000001.webp', 'Book the Christmas set', '/themes/fantasy-christmas', 1),
  ('40000000-0000-4000-8000-000000000002', 'Take over the whole studio',
   'Full Studio gives a crew of 12 every set for 7 hours, fitting room included. Extra people are RM50 each.',
   'RM712 adult, RM432 student; mixed groups pay one blended price.', 'Any day',
   null, 'See packages', '/#packages', 2);
