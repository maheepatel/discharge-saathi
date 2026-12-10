-- 0007: a durable queue for incoming WhatsApp messages.
-- The webhook saves each message here first (message id is the key, so Meta's
-- retries and a second server never handle it twice), then works through the
-- queue. If OpenAI, Sarvam or the database is down, the message stays pending
-- and is retried with backoff instead of being lost. Repeated "Hi" or the same
-- START code within 10 minutes is answered once (dedupe_key).
-- The message text is kept only until the message is handled, then cleared;
-- handled rows are deleted after 7 days. Server-only (service_role).

create table if not exists public.inbound_messages (
  wa_message_id text primary key,
  phone_e164 text not null,
  text_body text,
  audio_id text,
  dedupe_key text,
  status text not null default 'pending' check (status in ('pending', 'processing', 'done', 'skipped', 'failed')),
  attempts int not null default 0 check (attempts between 0 and 20),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists inbound_messages_due_idx on public.inbound_messages (status, next_attempt_at);
create index if not exists inbound_messages_phone_key_idx on public.inbound_messages (phone_e164, dedupe_key, processed_at desc);

alter table public.inbound_messages enable row level security;

grant select, insert, update, delete on public.inbound_messages to service_role;
revoke all on public.inbound_messages from anon, authenticated;
