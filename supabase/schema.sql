-- .BROWSER Zero-Knowledge Cross-Device Cloud Sync Schema (Supabase Postgres)
-- Run this in Supabase Dashboard -> SQL Editor

create table if not exists public.browser_sync_vault (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_payload jsonb not null,
  updated_at timestamptz not null default timezone('utc', now())
);

-- Enable strict Row-Level Security
alter table public.browser_sync_vault enable row level security;

-- Policy: Users can read ONLY their own encrypted vault row (matched by immutable auth.uid())
drop policy if exists "Users can read own sync vault" on public.browser_sync_vault;
create policy "Users can read own sync vault"
  on public.browser_sync_vault
  for select
  using (auth.uid() = user_id);

-- Policy: Users can insert ONLY their own encrypted vault row
drop policy if exists "Users can insert own sync vault" on public.browser_sync_vault;
create policy "Users can insert own sync vault"
  on public.browser_sync_vault
  for insert
  with check (auth.uid() = user_id);

-- Policy: Users can update ONLY their own encrypted vault row
drop policy if exists "Users can update own sync vault" on public.browser_sync_vault;
create policy "Users can update own sync vault"
  on public.browser_sync_vault
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Policy: Users can delete ONLY their own encrypted vault row
drop policy if exists "Users can delete own sync vault" on public.browser_sync_vault;
create policy "Users can delete own sync vault"
  on public.browser_sync_vault
  for delete
  using (auth.uid() = user_id);
