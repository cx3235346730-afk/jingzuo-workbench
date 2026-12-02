create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  product_name text not null,
  platform text not null default 'Mercado Libre',
  site_id text not null default 'MLM',
  target_market text not null default '墨西哥',
  output_language text not null default 'ES-MX',
  status text not null default 'draft' check (status in ('draft', 'analyzing', 'completed', 'failed', 'cancelled')),
  current_step text,
  progress integer not null default 0 check (progress between 0 and 100),
  input_data jsonb not null default '{}'::jsonb,
  result_data jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('white', 'front', 'back', 'side', 'detail', 'package', 'dimensions', 'scene')),
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.workflow_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  started_at timestamptz,
  completed_at timestamptz,
  total_steps integer not null default 13,
  completed_steps integer not null default 0,
  model text not null,
  error_message text,
  created_at timestamptz not null default now()
);

create table if not exists public.workflow_steps (
  id uuid primary key default gen_random_uuid(),
  workflow_run_id uuid not null references public.workflow_runs(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  step_id text not null,
  step_name text not null,
  status text not null default 'pending' check (status in ('pending', 'running', 'completed', 'failed', 'skipped', 'cancelled')),
  input_summary jsonb not null default '{}'::jsonb,
  output_data jsonb not null default '{}'::jsonb,
  error_message text,
  retry_count integer not null default 0,
  started_at timestamptz,
  completed_at timestamptz,
  duration_ms integer,
  created_at timestamptz not null default now(),
  unique (workflow_run_id, step_id)
);

create table if not exists public.tool_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workflow_run_id uuid not null references public.workflow_runs(id) on delete cascade,
  workflow_step_id uuid not null references public.workflow_steps(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  tool_name text not null,
  input_summary jsonb not null default '{}'::jsonb,
  output_summary jsonb not null default '{}'::jsonb,
  status text not null,
  duration_ms integer not null default 0,
  error_message text,
  created_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  default_site_id text not null default 'MLM',
  default_language text not null default 'ES-MX',
  default_image_ratio text not null default '1:1',
  default_image_count integer not null default 10,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists projects_user_updated_idx on public.projects(user_id, updated_at desc);
create index if not exists project_files_project_idx on public.project_files(project_id, sort_order);
create index if not exists workflow_runs_project_created_idx on public.workflow_runs(project_id, created_at desc);
create index if not exists workflow_steps_run_idx on public.workflow_steps(workflow_run_id, step_id);
create index if not exists tool_calls_run_idx on public.tool_calls(workflow_run_id, created_at);

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at before update on public.projects for each row execute function public.set_updated_at();
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
drop trigger if exists settings_set_updated_at on public.user_settings;
create trigger settings_set_updated_at before update on public.user_settings for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_files enable row level security;
alter table public.workflow_runs enable row level security;
alter table public.workflow_steps enable row level security;
alter table public.tool_calls enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "profiles own row" on public.profiles;
create policy "profiles own row" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "projects own rows" on public.projects;
create policy "projects own rows" on public.projects for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "project files own rows" on public.project_files;
create policy "project files own rows" on public.project_files for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "workflow runs own rows" on public.workflow_runs;
create policy "workflow runs own rows" on public.workflow_runs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "workflow steps through project" on public.workflow_steps;
create policy "workflow steps through project" on public.workflow_steps for all
using (exists (select 1 from public.projects p where p.id = workflow_steps.project_id and p.user_id = auth.uid()))
with check (exists (select 1 from public.projects p where p.id = workflow_steps.project_id and p.user_id = auth.uid()));
drop policy if exists "tool calls own rows" on public.tool_calls;
create policy "tool calls own rows" on public.tool_calls for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "settings own row" on public.user_settings;
create policy "settings own row" on public.user_settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visualflow-projects', 'visualflow-projects', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "visualflow files read" on storage.objects;
create policy "visualflow files read" on storage.objects for select to authenticated
using (bucket_id = 'visualflow-projects' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "visualflow files insert" on storage.objects;
create policy "visualflow files insert" on storage.objects for insert to authenticated
with check (bucket_id = 'visualflow-projects' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "visualflow files update" on storage.objects;
create policy "visualflow files update" on storage.objects for update to authenticated
using (bucket_id = 'visualflow-projects' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'visualflow-projects' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "visualflow files delete" on storage.objects;
create policy "visualflow files delete" on storage.objects for delete to authenticated
using (bucket_id = 'visualflow-projects' and (storage.foldername(name))[1] = auth.uid()::text);
