-- Personal and shared space, build 3 of 4: Boards. Run at merge.
--
-- 1. A board is only ever seen inside its own company: venia_board_role now
--    also asks venia_in_tenant(the board's workspace). Today every board is
--    VENIA's, so nobody's access changes.
-- 2. The 7 older boards made before sharing (3 live, 4 in Trash) had no owner
--    written down; the database already treated their maker (Keeter) as owner.
--    The owner is now written down. Who can see or edit them does not change.
-- Backup first: venia_boards__backup_20261212_before_844.

create table if not exists public.venia_boards__backup_20261212_before_844 as
  select * from public.venia_boards;
alter table public.venia_boards__backup_20261212_before_844 enable row level security;

create or replace function public.venia_board_role(bid text)
 returns text language plpgsql stable security definer set search_path to '' as $function$
declare
  me   text := lower(coalesce(auth.jwt() ->> 'email', ''));
  b    record;
  sr   text;
begin
  if not public.venia_boards_can('read') then return null; end if;
  select coalesce(nullif(x.owner, ''), lower(coalesce(x.created_by, ''))) as who, x.everyone, x.workspace_id
    into b from public.venia_boards x where x.id = bid;
  if not found then
    return case when public.venia_boards_can('write') then 'edit' else null end;
  end if;
  -- Build 844: a board belongs to one company and is never seen outside it.
  if not public.venia_in_tenant(b.workspace_id) then return null; end if;
  if me <> '' and b.who = me then return 'owner'; end if;
  if b.who = '' and public.venia_is_founder() then return 'owner'; end if;
  if b.everyone = 'edit' then
    return case when public.venia_boards_can('write') then 'edit' else 'view' end;
  end if;
  select s.role into sr from public.venia_board_shares s where s.board_id = bid and s.email = me;
  if sr = 'edit' then return case when public.venia_boards_can('write') then 'edit' else 'view' end; end if;
  if sr = 'view' or b.everyone = 'view' then return 'view'; end if;
  return null;
end $function$;

-- The sharing guard lets only a board's owner (or the server) change its
-- owner; this one-off write is the server's.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.venia_boards
   set owner = lower(created_by)
 where coalesce(owner, '') = '' and coalesce(created_by, '') <> '';
select set_config('request.jwt.claims', '', true);
