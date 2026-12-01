-- Undoes 2026-12-02_protect_verified.sql. After this, a signed-in account can
-- change its own verified flag again, so only use it if the fix is blocking
-- something real.

drop trigger if exists protect_practitioner_fields on public.practitioners;
drop function if exists public.protect_practitioner_fields();
