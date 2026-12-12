-- 0010: medicine-dose log, doctor appointments, nurse voice notes.
-- Safe to re-run (if not exists / drop policy if exists).

-- One row per patient per day per time of day (morning / afternoon / night):
-- the reminder we sent, and the family's "Taken" / "Not taken" button tap.
-- The unique key stops a retried job from sending the same reminder twice.
create table if not exists public.dose_reminders (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  dose_date date not null,
  slot text not null check (slot in ('morning', 'afternoon', 'night')),
  medicines jsonb not null default '[]'::jsonb,
  wa_message_id text,
  sent_at timestamptz not null default now(),
  response text check (response in ('taken', 'missed')),
  responded_at timestamptz,
  unique (patient_id, dose_date, slot)
);
create index if not exists dose_reminders_patient on public.dose_reminders (patient_id, dose_date desc);
alter table public.dose_reminders enable row level security;
drop policy if exists dose_reminders_read on public.dose_reminders;
create policy dose_reminders_read on public.dose_reminders for select to authenticated
  using (hospital_id = public.current_hospital_id());
grant select, insert, update, delete on public.dose_reminders to service_role;
grant select on public.dose_reminders to authenticated;

-- Doctor appointments: booked by the family on WhatsApp (voice or text) or by
-- staff. 'requested' until staff confirm; WhatsApp bookings pick a free slot.
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  starts_at timestamptz not null,
  doctor text check (char_length(doctor) <= 120),
  reason text check (char_length(reason) <= 300),
  status text not null default 'booked' check (status in ('booked', 'confirmed', 'cancelled', 'done', 'no_show')),
  source text not null default 'whatsapp' check (source in ('whatsapp', 'staff')),
  phone_e164 text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One active booking per hospital OPD slot (a slot can't be given twice).
-- Matches how slots are offered: the hospital OPD is one queue, and the
-- doctor name is free text from the plan, so it can't be part of the key.
drop index if exists public.appointments_slot_taken;
create unique index if not exists appointments_slot_taken
  on public.appointments (hospital_id, starts_at)
  where status in ('booked', 'confirmed');
create index if not exists appointments_day on public.appointments (hospital_id, starts_at);
alter table public.appointments enable row level security;
drop policy if exists appointments_rw on public.appointments;
create policy appointments_rw on public.appointments for all to authenticated
  using (hospital_id = public.current_hospital_id())
  with check (hospital_id = public.current_hospital_id());
grant select, insert, update, delete on public.appointments to service_role;
grant select, insert, update on public.appointments to authenticated;

-- Nurse notes dictated by voice: the words as spoken, and the report the AI
-- drafted from them, which the nurse edits and saves. The AI only formats.
create table if not exists public.nurse_notes (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  author uuid references auth.users (id) on delete set null,
  author_name text check (char_length(author_name) <= 120),
  raw_text text not null check (char_length(raw_text) <= 20000),
  report jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists nurse_notes_patient on public.nurse_notes (patient_id, created_at desc);
alter table public.nurse_notes enable row level security;
drop policy if exists nurse_notes_read on public.nurse_notes;
create policy nurse_notes_read on public.nurse_notes for select to authenticated
  using (hospital_id = public.current_hospital_id());
drop policy if exists nurse_notes_insert on public.nurse_notes;
create policy nurse_notes_insert on public.nurse_notes for insert to authenticated
  with check (hospital_id = public.current_hospital_id() and author = auth.uid());
grant select, insert, update, delete on public.nurse_notes to service_role;
grant select, insert on public.nurse_notes to authenticated;
