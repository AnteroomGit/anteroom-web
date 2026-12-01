-- Stops a signed-in account from vouching for itself.
--
-- The problem: anyone with an account could use the site's public database
-- connection to do either of these:
--   1. switch their own practitioner row to verified = true, or
--   2. add a practitioner row for themselves that is already verified, which
--      would list them to every director as a verified practitioner.
-- The older line "revoke update (verified) ..." did not close this. Supabase
-- gives logged-in users a table-wide update right, and taking away one column
-- does nothing while that table-wide right exists.
--
-- This fix works on the values themselves, so it also covers any column added
-- later. Requests made from a browser (the roles "authenticated" and "anon")
-- can no longer change verified, registration_number or practitioner_type, and
-- a practitioner row they add starts hidden with no registration number.
-- Everything else keeps working exactly as before, including a practitioner
-- editing their own profile.
--
-- Not affected, because they do not run as those two roles: the sign-up
-- trigger, the admin pages (service role), the verify-registration route, and
-- the Supabase dashboard.
--
-- Safe to run twice. To undo it, run 2026-12-02_protect_verified_rollback.sql.

create or replace function public.protect_practitioner_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.verified := false;
      new.registration_number := null;
    else
      new.verified := old.verified;
      new.registration_number := old.registration_number;
      new.practitioner_type := old.practitioner_type;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_practitioner_fields on public.practitioners;
create trigger protect_practitioner_fields
  before insert or update on public.practitioners
  for each row execute function public.protect_practitioner_fields();
