alter table public.website_daily_page_counts
  drop constraint website_daily_page_counts_site_check,
  add constraint website_daily_page_counts_site_check
    check (site in ('villa', 'parc', 'maison'));

create or replace function public.record_website_page_count(p_site text)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  d date := (now() at time zone 'Europe/Paris')::date;
begin
  if p_site is null or p_site not in ('villa', 'parc', 'maison') then
    raise exception 'Invalid site';
  end if;
  insert into public.website_daily_page_counts(site, day, pageviews)
  values (p_site, d, 1)
  on conflict (site, day) do update
    set pageviews = public.website_daily_page_counts.pageviews + 1;
  delete from public.website_daily_page_counts where day < d - 400;
end;
$$;
