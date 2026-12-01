-- Undoes 2026-12-02_availability.sql. This deletes every practitioner's saved
-- hours. The site still works afterwards: directors fall back to the default
-- hours until the column is added again.

alter table public.practitioners drop constraint if exists practitioners_availability_shape;
alter table public.practitioners drop column if exists availability;
