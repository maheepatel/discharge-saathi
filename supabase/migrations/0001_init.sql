-- Discharge-Saathi initial schema.
-- Rules:
--   * RLS on every table. Staff see only rows of their own hospital.
--   * Family-facing code runs on the server with the secret key; families never
--     get database access.
--   * No Aadhaar numbers anywhere. Phone numbers only in patients.phone_e164.

create extension if not exists pgcrypto;

-- Hospitals and staff ---------------------------------------------------------

create table if not exists public.hospitals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  ward_phone_e164 text,
  created_at timestamptz not null default now()
);

create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  role text not null check (role in ('doctor', 'nurse', 'admin')),
  display_name text not null,
  created_at timestamptz not null default now()
);

-- The signed-in staff member's hospital. SECURITY DEFINER so RLS policies can
-- call it without recursion; search_path pinned to avoid hijacking.
create or replace function public.current_hospital_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select hospital_id from public.staff where user_id = auth.uid()
$$;

revoke all on function public.current_hospital_id() from public;
grant execute on function public.current_hospital_id() to authenticated;

-- Patients and plans ----------------------------------------------------------

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete restrict,
  display_name text not null,
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  language text not null check (language in ('hi-IN', 'ta-IN')),
  procedure text not null,
  discharge_date date not null,
  status text not null default 'draft'
    check (status in ('draft', 'approved', 'onboarded', 'needs_explaining', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists patients_hospital_idx on public.patients (hospital_id, discharge_date desc);

create table if not exists public.consents (
  patient_id uuid primary key references public.patients (id) on delete cascade,
  method text not null check (method in ('verbal_at_discharge', 'written', 'whatsapp_optin')),
  recorded_by uuid not null references public.staff (user_id),
  given_at timestamptz not null default now()
);

create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  source text not null check (source in ('upload', 'excel', 'dictation')),
  raw_text text,
  fields jsonb not null,
  home_plan text,
  rulebook_version text not null,
  approved_by uuid references public.staff (user_id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  -- An approval must name who approved.
  constraint plans_approval_complete check ((approved_at is null) = (approved_by is null))
);
create index if not exists plans_patient_idx on public.plans (patient_id, created_at desc);

-- Conversation ----------------------------------------------------------------

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  direction text not null check (direction in ('in', 'out')),
  channel text not null check (channel in ('whatsapp', 'web')),
  -- Provider message id (WhatsApp wamid). Unique so webhook retries are ignored.
  external_id text unique,
  text text,
  transcript text,
  audio_path text,
  photo_path text,
  stt_confidence real check (stt_confidence between 0 and 1),
  created_at timestamptz not null default now()
);
create index if not exists messages_patient_idx on public.messages (patient_id, created_at);

create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  day int not null check (day in (1, 3, 7, 14)),
  answers jsonb not null default '{}'::jsonb,
  attempts int not null default 0 check (attempts between 0 and 5),
  level text check (level in ('green', 'amber', 'red')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (patient_id, day)
);

create table if not exists public.flags (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  checkin_id uuid references public.checkins (id) on delete set null,
  level text not null check (level in ('amber', 'red')),
  rule_ids text[] not null,
  evidence jsonb not null default '{}'::jsonb,
  called_at timestamptz,
  called_by uuid references public.staff (user_id),
  escalated_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists flags_open_idx on public.flags (level, created_at) where called_at is null;

-- Audit trail: who did what, never what the patient said.
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  hospital_id uuid not null references public.hospitals (id),
  actor uuid references auth.users (id),
  action text not null,
  entity text not null,
  entity_id uuid,
  at timestamptz not null default now()
);

-- Row level security ----------------------------------------------------------

alter table public.hospitals enable row level security;
alter table public.staff     enable row level security;
alter table public.patients  enable row level security;
alter table public.consents  enable row level security;
alter table public.plans     enable row level security;
alter table public.messages  enable row level security;
alter table public.checkins  enable row level security;
alter table public.flags     enable row level security;
alter table public.audit_log enable row level security;

drop policy if exists hospitals_read on public.hospitals;
create policy hospitals_read on public.hospitals
  for select to authenticated using (id = public.current_hospital_id());

drop policy if exists staff_read_same_hospital on public.staff;
create policy staff_read_same_hospital on public.staff
  for select to authenticated using (hospital_id = public.current_hospital_id());

drop policy if exists patients_rw on public.patients;
create policy patients_rw on public.patients
  for all to authenticated
  using (hospital_id = public.current_hospital_id())
  with check (hospital_id = public.current_hospital_id());

-- Child tables follow their patient's hospital.
drop policy if exists consents_rw on public.consents;
create policy consents_rw on public.consents for all to authenticated
  using (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()))
  with check (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()));

drop policy if exists plans_rw on public.plans;
create policy plans_rw on public.plans for all to authenticated
  using (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()))
  with check (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()));

drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select to authenticated
  using (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()));

drop policy if exists checkins_read on public.checkins;
create policy checkins_read on public.checkins for select to authenticated
  using (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()));

drop policy if exists flags_read on public.flags;
create policy flags_read on public.flags for select to authenticated
  using (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()));

-- Nurses may only mark a flag as called; everything else is server-side.
drop policy if exists flags_mark_called on public.flags;
create policy flags_mark_called on public.flags for update to authenticated
  using (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()))
  with check (called_by = auth.uid());

drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select to authenticated
  using (hospital_id = public.current_hospital_id());

-- Storage: one private bucket, no public URLs. Server code signs short-lived URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'patient-media', 'patient-media', false, 10485760,
  array['audio/ogg', 'audio/wav', 'audio/mpeg', 'image/jpeg', 'image/png', 'image/webp', 'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
on conflict (id) do nothing;
