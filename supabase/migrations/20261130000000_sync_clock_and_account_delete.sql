-- 1) Per-row server timestamps for sync.
--    now() is fixed for a whole transaction, so a batch upsert gave every row the
--    same server_updated_at; a paged pull ("> last seen") could then skip rows.
--    clock_timestamp() advances per row.
create or replace function public.sync_stamp()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    -- An older offline edit arrived after a newer one: keep the newer row.
    return old;
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

-- 2) Let a signed-in user delete their own account (cascades to all their data,
--    their caregiver links and invites).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign in first';
  end if;
  delete from auth.users where id = me;
end;
$$;

revoke execute on function public.delete_my_account() from anon, public;
grant execute on function public.delete_my_account() to authenticated;
