-- Wall photos. Anyone can look, only the owner can add or remove.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('walls', 'walls', true, 10485760, array['image/jpeg']);

create policy "the owner adds wall photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'walls' and (select public.is_owner()));
create policy "the owner sees wall photos" on storage.objects for select to authenticated
  using (bucket_id = 'walls' and (select public.is_owner()));
create policy "the owner removes wall photos" on storage.objects for delete to authenticated
  using (bucket_id = 'walls' and (select public.is_owner()));
