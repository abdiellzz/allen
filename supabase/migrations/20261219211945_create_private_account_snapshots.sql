-- One private cloud snapshot per authenticated ALLEN account.
-- Each row can contain that account's student profiles and learning progress.
create table public.account_snapshots (
  user_id uuid primary key references auth.users (id) on delete cascade,
  snapshot jsonb not null default '{"schema_version":1,"profiles":[]}'::jsonb
    check (jsonb_typeof(snapshot) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.account_snapshots enable row level security;
revoke all on public.account_snapshots from anon, authenticated;
grant select, insert, update, delete on public.account_snapshots to authenticated;

create policy "Users can read their own snapshot"
  on public.account_snapshots for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own snapshot"
  on public.account_snapshots for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own snapshot"
  on public.account_snapshots for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own snapshot"
  on public.account_snapshots for delete to authenticated
  using ((select auth.uid()) = user_id);
