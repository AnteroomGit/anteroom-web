-- Lets a practitioner choose when directors can ask to speak with them.
--
-- One new column on the practitioner's own row, so the rules that already
-- decide who can read and edit a practitioner apply to it as they are:
--   * anyone can read it for a verified practitioner (directors need it to see
--     open times), and
--   * a practitioner can edit their own.
-- Nothing is stored about requests already made. These are times a director
-- can ask for, not a diary.
--
-- The shape is described at the top of lib/availability.js. A practitioner
-- can write anything they like into their own row, so the database only keeps
-- it small and the right kind of value, and the site checks the rest when it
-- reads it.
--
-- Safe to run twice. To undo it, run 2026-12-02_availability_rollback.sql.

alter table public.practitioners add column if not exists availability jsonb;

alter table public.practitioners drop constraint if exists practitioners_availability_shape;
alter table public.practitioners add constraint practitioners_availability_shape
  check (
    availability is null
    or (jsonb_typeof(availability) = 'object' and length(availability::text) <= 4000)
  );

-- Normally these are already covered by the table-wide rights Supabase gives
-- new tables, and do nothing. They are here so the new column still works if
-- a project has ever narrowed those rights to a list of columns.
grant select (availability) on public.practitioners to anon, authenticated;
grant update (availability) on public.practitioners to authenticated;
