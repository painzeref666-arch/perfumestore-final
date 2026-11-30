-- One-time setup for product Base64 image migration.
-- Bucket is public for storefront image display; writes are restricted to listed admin emails.
insert into storage.buckets (id, name, public)
values ('product-images-egress', 'product-images-egress', true)
on conflict (id) do update set public = true;

create policy "product images public read"
on storage.objects for select
using (bucket_id = 'product-images-egress');

create policy "product images admin insert"
on storage.objects for insert to authenticated
with check (bucket_id = 'product-images-egress' and lower(auth.jwt()->>'email') in ('admin@exousiaandco.com','exousiaandco@gmail.com','admin@exousia.com'));

create policy "product images admin update"
on storage.objects for update to authenticated
using (bucket_id = 'product-images-egress' and lower(auth.jwt()->>'email') in ('admin@exousiaandco.com','exousiaandco@gmail.com','admin@exousia.com'))
with check (bucket_id = 'product-images-egress' and lower(auth.jwt()->>'email') in ('admin@exousiaandco.com','exousiaandco@gmail.com','admin@exousia.com'));
