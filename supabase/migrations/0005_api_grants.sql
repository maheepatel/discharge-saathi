-- 0005: explicit table privileges for the Data API.
-- Newer Supabase projects don't grant API access to tables made in the SQL
-- editor ("permission denied for table ..."). We grant only what we use:
--   * service_role: server code with the secret key (admin script, family
--     endpoints after their own checks). Bypasses RLS by design.
--   * authenticated: signed-in staff. Row level security still limits every
--     row to the staff member's own hospital.
--   * anon: nothing. Families never touch the database directly.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

grant select, insert, update on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Tables created later get the same grants.
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
alter default privileges in schema public grant select, insert, update on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;

revoke all on all tables in schema public from anon;
