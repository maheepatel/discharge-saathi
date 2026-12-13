-- 0002: who is who on WhatsApp.
--
-- Staff and families are separated by surface and by table:
--   * Staff act only through the signed-in web app (auth.users + public.staff).
--     A staff phone number is stored only so the hospital can send *outbound*
--     alerts (escalations). Inbound WhatsApp from a staff number gets no access.
--   * Families never log in. A WhatsApp sender is matched to a patient only
--     through public.patient_contacts, which is created by a nurse or by a
--     one-time join code from the discharge card.
--   * Each hospital has its own WhatsApp Business number. The webhook's
--     metadata.phone_number_id picks the hospital.
--
-- Not yet applied to a live project. Run `supabase db reset` locally first.

-- Hospitals: their WhatsApp Business number -----------------------------------

alter table public.hospitals
  add column if not exists whatsapp_phone_number_id text unique;

-- Staff: phone for outbound alerts only -------------------------------------

alter table public.staff
  add column if not exists phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  add column if not exists receives_escalations boolean not null default false;

-- Family contacts: who may talk to the agent about which patient -------------
-- A patient can have several contacts (husband, mother-in-law). One phone can
-- belong to contacts of several patients (a relative with two discharges); the
-- agent then asks which patient the message is about.

create table if not exists public.patient_contacts (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  relation text not null check (relation in ('self', 'spouse', 'parent', 'in_law', 'sibling', 'other')),
  -- Meta requires opt-in before business-initiated messages.
  whatsapp_opt_in_at timestamptz,
  -- 'nurse' = added at discharge; 'join_code' = family sent the code from the card.
  verified_by text not null check (verified_by in ('nurse', 'join_code')),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  unique (patient_id, phone_e164)
);
create index if not exists patient_contacts_phone_idx on public.patient_contacts (phone_e164);
-- At most one primary contact per patient.
create unique index if not exists patient_contacts_one_primary on public.patient_contacts (patient_id) where is_primary;

-- One-time join codes printed on the discharge card / QR -----------------------
-- Only a hash of the code is stored. A code is single-use and expires.

create table if not exists public.join_codes (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by_phone_e164 text,
  attempts int not null default 0 check (attempts between 0 and 10),
  created_by uuid not null references public.staff (user_id),
  created_at timestamptz not null default now()
);
create index if not exists join_codes_patient_idx on public.join_codes (patient_id);

-- Every inbound sender we could not match, for the nurse to review (no content).
-- Strangers' numbers are personal data: lib/retention.ts deletes rows whose
-- last_seen_at is older than 30 days (TIMING.retentionDays).
create table if not exists public.unmatched_senders (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  phone_e164 text not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  message_count int not null default 1,
  unique (hospital_id, phone_e164)
);

-- Audit inserts by staff (approvals, calls), scoped to their hospital ---------

drop policy if exists audit_insert_own_hospital on public.audit_log;
create policy audit_insert_own_hospital on public.audit_log
  for insert to authenticated
  with check (hospital_id = public.current_hospital_id() and actor = auth.uid());

-- RLS ---------------------------------------------------------------------------

alter table public.patient_contacts  enable row level security;
alter table public.join_codes        enable row level security;
alter table public.unmatched_senders enable row level security;

drop policy if exists patient_contacts_rw on public.patient_contacts;
create policy patient_contacts_rw on public.patient_contacts for all to authenticated
  using (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()))
  with check (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()));

-- Staff may create codes for their own patients and see whether they were used.
-- Matching a code happens only in server code with the secret key.
drop policy if exists join_codes_read on public.join_codes;
create policy join_codes_read on public.join_codes for select to authenticated
  using (exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id()));
drop policy if exists join_codes_insert on public.join_codes;
create policy join_codes_insert on public.join_codes for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (select 1 from public.patients p where p.id = patient_id and p.hospital_id = public.current_hospital_id())
  );

drop policy if exists unmatched_senders_read on public.unmatched_senders;
create policy unmatched_senders_read on public.unmatched_senders for select to authenticated
  using (hospital_id = public.current_hospital_id());
