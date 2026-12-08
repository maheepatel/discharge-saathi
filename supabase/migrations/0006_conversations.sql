-- 0006: where each family is in a WhatsApp check-in, so a redeploy never loses it.
-- One row per patient: answers so far, how many times we asked, whether it is
-- finished, and when the LANGUAGE menu was sent. No message text or voice.
-- Written only by server code with the secret key (service_role); staff never
-- read it directly, so RLS is on with no policies for signed-in users.

create table if not exists public.conversations (
  patient_id uuid primary key references public.patients (id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  asks int not null default 0 check (asks between 0 and 10),
  started_at timestamptz not null default now(),
  done boolean not null default false,
  lang_menu_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.conversations enable row level security;

grant select, insert, update, delete on public.conversations to service_role;
revoke all on public.conversations from anon, authenticated;
