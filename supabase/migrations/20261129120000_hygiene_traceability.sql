create table public.hygiene_traceability (
  id uuid primary key,
  created_at timestamptz not null default now(),
  created_by uuid not null default auth.uid(),
  restaurant text not null check (restaurant in ('villa', 'parc')),
  product text not null check (char_length(btrim(product)) between 1 and 150),
  lot text not null check (char_length(btrim(lot)) between 1 and 100),
  expiry date,
  supplier_reference text not null default '' check (char_length(supplier_reference) <= 150),
  photo text check (octet_length(photo) <= 1000000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')
);

create index hygiene_traceability_restaurant_date_idx
  on public.hygiene_traceability (restaurant, created_at desc, id desc);

alter table public.hygiene_traceability enable row level security;
revoke all on public.hygiene_traceability from public, anon, authenticated;
grant select on public.hygiene_traceability to authenticated;
grant insert (id, restaurant, product, lot, expiry, supplier_reference, photo)
  on public.hygiene_traceability to authenticated;

create policy "Management can read traceability"
  on public.hygiene_traceability for select to authenticated
  using (exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role in ('direction', 'administratif')
  ));

create policy "Management can record traceability"
  on public.hygiene_traceability for insert to authenticated
  with check (created_by = (select auth.uid()) and exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.role in ('direction', 'administratif')
  ));
