create table public.reservation_email_blocks (
  establishment_id uuid not null references public.establishments(id),
  email text not null check (email <> '' and email = lower(btrim(email))),
  created_at timestamptz not null default now(),
  primary key (establishment_id,email)
);
alter table public.reservation_email_blocks enable row level security;
revoke all on public.reservation_email_blocks from public, anon, authenticated;
grant select,insert,delete on public.reservation_email_blocks to authenticated;
grant select on public.reservation_email_blocks to service_role;
create policy team_read_blocks on public.reservation_email_blocks for select to authenticated
 using (public.can_manage_reservations(establishment_id));
create policy team_remove_blocks on public.reservation_email_blocks for delete to authenticated
 using (public.can_manage_reservations(establishment_id));
create policy team_block_no_show on public.reservation_email_blocks for insert to authenticated
 with check (public.can_manage_reservations(establishment_id) and exists (
 select 1 from public.reservations r where r.establishment_id = reservation_email_blocks.establishment_id
 and lower(btrim(r.email)) = reservation_email_blocks.email and r.status='no_show'
 and r.reservation_type='standard' and r.reservation_date <= (now() at time zone 'Europe/Paris')::date));
create function public.check_online_booking_email() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists (select 1 from public.reservation_email_blocks b where b.establishment_id=new.establishment_id and b.email=lower(btrim(new.email))) then
   raise exception 'ONLINE_BOOKING_UNAVAILABLE';
 end if;
 return new;
end;
$$;
revoke execute on function public.check_online_booking_email() from public,anon,authenticated;
create trigger check_online_booking_email before insert on public.reservations for each row when (new.source='online') execute function public.check_online_booking_email();
