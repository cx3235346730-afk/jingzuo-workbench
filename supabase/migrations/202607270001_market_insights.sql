create table if not exists public.market_queries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  query_type text not null,
  site_id text not null,
  subject text not null default '',
  tools text[] not null default '{}',
  call_count integer not null default 0,
  status text not null check (status in ('completed', 'failed')),
  started_at timestamptz not null,
  completed_at timestamptz not null,
  request_ids text[] not null default '{}',
  cache_hits integer not null default 0,
  query_data jsonb not null default '{}'::jsonb,
  result_summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists market_queries_user_created_idx
  on public.market_queries(user_id, created_at desc);

alter table public.market_queries enable row level security;

drop policy if exists "market queries own rows" on public.market_queries;
create policy "market queries own rows" on public.market_queries for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
