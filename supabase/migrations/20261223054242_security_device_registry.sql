create table public.security_device_registry (
  user_id uuid not null references auth.users(id) on delete cascade,
  browser_id uuid not null,
  label text not null check (char_length(btrim(label)) between 1 and 80),
  platform text not null check (char_length(platform) between 1 and 30),
  browser text not null check (char_length(browser) between 1 and 30),
  device_type text not null check (char_length(device_type) between 1 and 30),
  created_at timestamptz not null default now(),
  primary key(user_id,browser_id)
);
alter table public.security_device_registry enable row level security;
revoke all on table public.security_device_registry from public, anon, authenticated;
grant select, delete on table public.security_device_registry to authenticated;
grant insert (user_id,browser_id,label,platform,browser,device_type) on table public.security_device_registry to authenticated;
create policy device_registry_select on public.security_device_registry for select to authenticated
using (user_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.role='direction'));
create policy device_registry_insert on public.security_device_registry for insert to authenticated
with check (user_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.role='direction'));
create policy device_registry_delete on public.security_device_registry for delete to authenticated
using (user_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.role='direction'));
