-- Exousia & Co. AI Office: approved social-post queue.
-- Run this in Supabase SQL Editor before using the Social Studio queue.

create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  task text not null,
  caption text not null,
  platforms text[] not null default '{}',
  product_name text,
  media_url text,
  tiktok_privacy text,
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'publishing', 'published', 'partial', 'failed', 'cancelled')),
  scheduled_at timestamptz,
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  approved_at timestamptz,
  published_at timestamptz,
  platform_results jsonb not null default '{}'::jsonb,
  last_error text,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint social_posts_platforms_check check (
    platforms <@ array['facebook', 'instagram', 'tiktok']::text[] and cardinality(platforms) > 0
  )
);

create index if not exists social_posts_due_idx
  on public.social_posts (scheduled_at)
  where status = 'scheduled';

create index if not exists social_posts_recent_idx
  on public.social_posts (created_at desc);

alter table public.social_posts enable row level security;

drop policy if exists "Exousia admins manage social posts" on public.social_posts;
create policy "Exousia admins manage social posts"
  on public.social_posts
  for all
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) in ('admin@exousiaandco.com', 'exousiaandco@gmail.com', 'admin@exousia.com'))
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) in ('admin@exousiaandco.com', 'exousiaandco@gmail.com', 'admin@exousia.com'));

create or replace function public.claim_due_social_posts()
returns setof public.social_posts
language sql
security definer
set search_path = public
as $$
  update public.social_posts as posts
  set status = 'publishing',
      attempts = posts.attempts + 1,
      updated_at = now()
  where posts.id in (
    select id
    from public.social_posts
    where status = 'scheduled'
      and scheduled_at <= now()
    order by scheduled_at asc
    limit 3
    for update skip locked
  )
  returning posts.*;
$$;

revoke all on function public.claim_due_social_posts() from public, anon, authenticated;
grant execute on function public.claim_due_social_posts() to service_role;

grant select, insert, update, delete on public.social_posts to authenticated;

create table if not exists public.ai_agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null check (agent_id in ('scent', 'events', 'orders')),
  task text not null,
  output text not null,
  source_summary jsonb not null default '{}'::jsonb,
  created_by text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at timestamptz not null default now()
);

create index if not exists ai_agent_runs_recent_idx on public.ai_agent_runs (created_at desc);
alter table public.ai_agent_runs enable row level security;

drop policy if exists "Exousia admins manage AI agent runs" on public.ai_agent_runs;
create policy "Exousia admins manage AI agent runs"
  on public.ai_agent_runs
  for all
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) in ('admin@exousiaandco.com', 'exousiaandco@gmail.com', 'admin@exousia.com'))
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) in ('admin@exousiaandco.com', 'exousiaandco@gmail.com', 'admin@exousia.com'));

grant select, insert on public.ai_agent_runs to authenticated;

-- OAuth tokens are encrypted by the application and accessed only with the service role.
create table if not exists public.social_platform_connections (
  platform text primary key check (platform in ('tiktok')),
  encrypted_access_token text not null,
  encrypted_refresh_token text not null,
  access_expires_at timestamptz not null,
  refresh_expires_at timestamptz not null,
  open_id text not null,
  scopes text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.social_platform_connections enable row level security;
revoke all on public.social_platform_connections from public, anon, authenticated;
grant all on public.social_platform_connections to service_role;
