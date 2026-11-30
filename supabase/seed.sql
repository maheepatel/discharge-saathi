-- Demo seed. Made-up hospital and patients only; no real person.
-- Phone numbers use the unreachable +91 90000 000xx block.
-- Keep in sync with lib/demo/fixtures.ts.
--
-- Staff accounts live in auth.users, which this file does not touch. To add one:
--   1. Supabase dashboard → Authentication → Users → Add user (email + password).
--   2. Run, with that user's id:
--        insert into public.staff (user_id, hospital_id, role, display_name)
--        values ('<auth user id>', '00000000-0000-4000-8000-000000000001', 'nurse', 'Sister Demo (Ward 4)');

insert into public.hospitals (id, name, ward_phone_e164) values
  ('00000000-0000-4000-8000-000000000001', 'Saathi Demo Women''s Hospital', '+919000000099')
on conflict (id) do nothing;

insert into public.patients (id, hospital_id, display_name, phone_e164, language, procedure, discharge_date, status) values
  ('00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000000001', 'Asha K. (demo)',   '+919000000001', 'hi-IN', 'c-section', '2026-11-29', 'onboarded'),
  ('00000000-0000-4000-8000-000000001002', '00000000-0000-4000-8000-000000000001', 'Meena R. (demo)',  '+919000000002', 'ta-IN', 'c-section', '2026-11-27', 'onboarded'),
  ('00000000-0000-4000-8000-000000001003', '00000000-0000-4000-8000-000000000001', 'Sunita P. (demo)', '+919000000003', 'hi-IN', 'c-section', '2026-11-30', 'approved'),
  ('00000000-0000-4000-8000-000000001004', '00000000-0000-4000-8000-000000000001', 'Kavya S. (demo)',  '+919000000004', 'ta-IN', 'c-section', '2026-11-23', 'onboarded')
on conflict (id) do nothing;
