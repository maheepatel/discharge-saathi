-- 0011: nurse reports (dictated, template-based, approved by the nurse) and
-- hospital settings editable by the hospital's own admin. Safe to re-run.

create table if not exists public.nurse_reports (
  id uuid primary key default gen_random_uuid(),
  hospital_id uuid not null references public.hospitals (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  template_id text not null check (char_length(template_id) <= 40),
  patient_type text check (char_length(patient_type) <= 40),
  author uuid references auth.users (id) on delete set null,
  author_name text check (char_length(author_name) <= 120),
  raw_text text not null check (char_length(raw_text) <= 20000),
  fields jsonb not null,
  scores jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists nurse_reports_patient on public.nurse_reports (patient_id, created_at desc);
create index if not exists nurse_reports_hospital on public.nurse_reports (hospital_id, created_at desc);
alter table public.nurse_reports enable row level security;
drop policy if exists nurse_reports_read on public.nurse_reports;
create policy nurse_reports_read on public.nurse_reports for select to authenticated
  using (hospital_id = public.current_hospital_id());
drop policy if exists nurse_reports_insert on public.nurse_reports;
create policy nurse_reports_insert on public.nurse_reports for insert to authenticated
  with check (hospital_id = public.current_hospital_id() and author = auth.uid());
grant select, insert, update, delete on public.nurse_reports to service_role;
grant select, insert on public.nurse_reports to authenticated;

-- Hospital settings: name, city, address and public numbers. Only an admin of
-- that hospital may change its own row; ids never change.
alter table public.hospitals add column if not exists address text check (address is null or char_length(address) <= 300);
alter table public.hospitals add column if not exists city text;
drop policy if exists hospitals_admin_update on public.hospitals;
create policy hospitals_admin_update on public.hospitals for update to authenticated
  using (id = public.current_hospital_id() and exists (select 1 from public.staff s where s.user_id = auth.uid() and s.role = 'admin'))
  with check (id = public.current_hospital_id());
revoke update on public.hospitals from authenticated;
grant update (name, city, address, ward_phone_e164, whatsapp_display_e164) on public.hospitals to authenticated;
