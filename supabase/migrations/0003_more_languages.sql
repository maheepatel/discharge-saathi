-- 0003: Kannada and English join Hindi and Tamil.
alter table public.patients drop constraint if exists patients_language_check;
alter table public.patients
  add constraint patients_language_check check (language in ('hi-IN', 'ta-IN', 'kn-IN', 'en-IN'));
