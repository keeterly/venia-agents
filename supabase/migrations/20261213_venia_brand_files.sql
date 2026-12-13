-- Build 888: Brand's logo and font files.
-- A private bucket, read by anyone with access to the workspace, added to by
-- anyone who can edit Brand (the same test as venia_module_data_brand_edit).
-- No update or delete policy: removing a file in Brand only hides it in
-- brPrefs.files, so a stored copy is never lost by a tap.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('venia-brand', 'venia-brand', false, 26214400,
        array['image/png','image/jpeg','image/svg+xml','image/webp','image/gif','application/pdf',
              'application/postscript','font/woff','font/woff2','font/ttf','font/otf','application/zip'])
on conflict (id) do nothing;

create policy venia_brand_files_read on storage.objects for select to authenticated
  using (bucket_id = 'venia-brand' and (select venia_has_access()));

create policy venia_brand_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'venia-brand' and (
    (select venia_is_founder())
    or venia_module_role('growth') = any (array['owner','editor'])
    or venia_module_role('product') = any (array['owner','editor'])
    or venia_module_role('money') = any (array['owner','editor'])));
