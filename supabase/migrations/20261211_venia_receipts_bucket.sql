-- Build 794: a private bucket for expense receipts (photos and PDFs).
-- Additive only: a new bucket and new policies; nothing existing changes.
-- Unlike venia-photos it is NOT public. The app reads files back through
-- short-lived signed links, and only the two founders can upload, read or
-- delete, matching the venia-photos write policy.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('venia-receipts', 'venia-receipts', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists venia_receipts_insert on storage.objects;
create policy venia_receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'venia-receipts'
    and (auth.jwt() ->> 'email') = any (array['keeter@veniacollection.com', 'christine@veniacollection.com']));

drop policy if exists venia_receipts_read on storage.objects;
create policy venia_receipts_read on storage.objects for select to authenticated
  using (bucket_id = 'venia-receipts'
    and (auth.jwt() ->> 'email') = any (array['keeter@veniacollection.com', 'christine@veniacollection.com']));

drop policy if exists venia_receipts_delete on storage.objects;
create policy venia_receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'venia-receipts'
    and (auth.jwt() ->> 'email') = any (array['keeter@veniacollection.com', 'christine@veniacollection.com']));
