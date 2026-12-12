-- SMS backup for WhatsApp reminders. Each medicine or visit reminder sent on
-- WhatsApp is remembered here with a short SMS version. Meta's status webhook
-- marks it delivered; if it is still not delivered after 2 hours (phone off,
-- no data, WhatsApp not installed) the SMS goes out instead. Rows older than
-- 7 days are deleted by the sweep. Server-only (service_role), like 0007.

create table if not exists public.outbound_sms_backup (
  wa_message_id text primary key,
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  sms_text text not null check (char_length(sms_text) <= 480),
  sent_at timestamptz not null default now(),
  delivered_at timestamptz,
  sms_sent_at timestamptz
);

create index if not exists outbound_sms_backup_due
  on public.outbound_sms_backup (sent_at)
  where delivered_at is null and sms_sent_at is null;

alter table public.outbound_sms_backup enable row level security;
grant select, insert, update, delete on public.outbound_sms_backup to service_role;
revoke all on public.outbound_sms_backup from anon, authenticated;
