-- AnteRoom v74: profile photos and firm logos you upload, not link to.
--
-- WHY
-- The profile page used to ask for a link to a picture. Most links people
-- copy are not a direct image file, or the site hosting them stops other
-- sites from showing it, so the picture quietly failed and the card showed
-- nothing. v74 lets a practitioner (or you, on the admin page) upload the
-- file itself. This creates the place those files are kept.
--
-- WHAT THIS DOES
--   * Creates a public storage bucket called "avatars". Anyone can view a
--     picture by its link, which directors need.
--   * Only a signed-in practitioner can add, replace or remove files, and
--     only inside a folder named after their own account id. They cannot
--     touch anyone else's. (The admin page writes through the server, which
--     is not held to these rules.)
--   * Limits each file to 512 KB and to JPEG, PNG or WebP. The site shrinks
--     every picture to a 320 pixel square before it is uploaded, so real
--     files are about 20 to 60 KB.
--
-- DEPLOY ORDER
-- Run this once in the Supabase SQL editor. It is safe to run again. The
-- upload button only works once it has been run. To undo it, run
-- 2026-12-01_avatars_storage_rollback.sql.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Reading is open. An upload also needs this to pass, because the storage
-- service reads the new row back when it saves it.
drop policy if exists "AnteRoom avatars: anyone can view" on storage.objects;
create policy "AnteRoom avatars: anyone can view"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "AnteRoom avatars: add to your own folder" on storage.objects;
create policy "AnteRoom avatars: add to your own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "AnteRoom avatars: replace in your own folder" on storage.objects;
create policy "AnteRoom avatars: replace in your own folder"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "AnteRoom avatars: remove from your own folder" on storage.objects;
create policy "AnteRoom avatars: remove from your own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
