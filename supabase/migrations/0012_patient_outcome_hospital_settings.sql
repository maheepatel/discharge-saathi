-- 0012: how a patient's follow-up ended, and per-hospital settings (OPD hours).
-- Safe to re-run.

-- Outcome when the nurse or doctor closes follow-up. Status stays 'closed'
-- (no more messages); the outcome says why. Medical wording:
--   recovered        = recovered, fit; discharged from follow-up
--   referred         = referred to another hospital or specialist
--   readmitted       = admitted again
--   lost_to_follow_up= family stopped responding
--   lama             = left / stopped care against medical advice
--   died             = deceased
alter table public.patients add column if not exists outcome text
  check (outcome is null or outcome in ('recovered', 'referred', 'readmitted', 'lost_to_follow_up', 'lama', 'died'));
alter table public.patients add column if not exists outcome_note text check (outcome_note is null or char_length(outcome_note) <= 500);
alter table public.patients add column if not exists closed_at timestamptz;
alter table public.patients add column if not exists closed_by uuid references auth.users (id) on delete set null;

-- Hospital settings the admin edits on /settings (OPD days, sessions, slot length).
alter table public.hospitals add column if not exists settings jsonb not null default '{}'::jsonb;
grant update (name, city, address, ward_phone_e164, whatsapp_display_e164, settings) on public.hospitals to authenticated;
