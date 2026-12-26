-- Add perfume audience labels and homepage Best Seller selection.
-- Safe to run on an existing products table; existing rows keep a null audience.

alter table public.products
  add column if not exists audience text,
  add column if not exists best_seller boolean not null default false;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'products_audience_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_audience_check
      check (audience is null or audience in ('men', 'women', 'unisex'));
  end if;
end $$;

-- Preserve products already marked Best Seller in their promo/tag text.
update public.products
set best_seller = true
where lower(coalesce(tag, '')) like '%best seller%'
   or lower(coalesce(promo, '')) like '%best seller%';
