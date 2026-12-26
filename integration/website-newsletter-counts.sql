create table public.website_newsletter_counts (
 site text primary key check (site in ('villa','parc')),
 submission_count integer not null check (submission_count >= 0),
 synced_at timestamptz not null default now()
);
alter table public.website_newsletter_counts enable row level security;
revoke all on public.website_newsletter_counts from anon, authenticated;
grant select on public.website_newsletter_counts to service_role;
