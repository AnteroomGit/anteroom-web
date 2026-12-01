-- AnteRoom v74 rollback: removes the upload rules for profile pictures.
--
-- This leaves the "avatars" bucket and any pictures already uploaded where
-- they are (Supabase does not allow a bucket to be deleted from SQL), but
-- makes the bucket private and removes the rules, so nobody can add or
-- replace pictures and the old links stop working until you run
-- 2026-12-01_avatars_storage.sql again.

drop policy if exists "AnteRoom avatars: anyone can view" on storage.objects;
drop policy if exists "AnteRoom avatars: add to your own folder" on storage.objects;
drop policy if exists "AnteRoom avatars: replace in your own folder" on storage.objects;
drop policy if exists "AnteRoom avatars: remove from your own folder" on storage.objects;

update storage.buckets set public = false where id = 'avatars';
