-- 0004: the hospital's own public contact details, shown on cards and summaries.
alter table public.hospitals
  add column if not exists whatsapp_display_e164 text
    check (whatsapp_display_e164 is null or whatsapp_display_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  add column if not exists city text;
