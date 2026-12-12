-- Check-in days now follow the patient's plan (research E2b + owner request):
--  * wounds and pregnancy: post-discharge days 3, 6, 9, 12, 15 (97% of
--    simulated wound infections caught vs 82% for days 1, 3, 7, 14);
--  * short courses (viral fever, cold and cough...): the day after the
--    medicines end, and 3 days later.
-- So any day 1-30 is valid. Old rows on days 1, 7 and 14 stay valid.
-- Safe to run more than once.
alter table public.checkins drop constraint if exists checkins_day_check;
alter table public.checkins
  add constraint checkins_day_check check (day between 1 and 30);

-- Teach-back quiz progress after the QR is scanned (questions, which one is
-- next, which were wrong). No message text from the family is stored.
alter table public.conversations add column if not exists teach jsonb;
