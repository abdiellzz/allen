insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('allen-account-databases', 'allen-account-databases', false, 50000000, array['application/vnd.sqlite3', 'application/octet-stream'])
on conflict (id) do nothing;

create policy "Account can read only its database file"
  on storage.objects for select to authenticated
  using (bucket_id = 'allen-account-databases' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Account can create only its database file"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'allen-account-databases' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Account can update only its database file"
  on storage.objects for update to authenticated
  using (bucket_id = 'allen-account-databases' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'allen-account-databases' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Account can delete only its database file"
  on storage.objects for delete to authenticated
  using (bucket_id = 'allen-account-databases' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table public.account_database_locks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  lock_token uuid not null,
  locked_until timestamptz not null
);
alter table public.account_database_locks enable row level security;
grant select, insert, update on public.account_database_locks to authenticated;
create policy "Account can read its database lock" on public.account_database_locks for select to authenticated using ((select auth.uid()) = user_id);
create policy "Account can acquire its database lock" on public.account_database_locks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Account can renew its database lock" on public.account_database_locks for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.claim_account_database_lock(p_token uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare claimed boolean;
begin
  insert into public.account_database_locks(user_id, lock_token, locked_until)
  values ((select auth.uid()), p_token, now() + interval '2 minutes')
  on conflict (user_id) do update
    set lock_token = excluded.lock_token, locked_until = excluded.locked_until
    where public.account_database_locks.locked_until < now()
  returning true into claimed;
  return coalesce(claimed, false);
end;
$$;
grant execute on function public.claim_account_database_lock(uuid) to authenticated;

create or replace function public.release_account_database_lock(p_token uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare affected integer;
begin
  update public.account_database_locks
    set locked_until = now() - interval '1 second'
    where user_id = (select auth.uid()) and lock_token = p_token;
  get diagnostics affected = row_count;
  return affected > 0;
end;
$$;
grant execute on function public.release_account_database_lock(uuid) to authenticated;
