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
