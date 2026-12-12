-- Build 849: Boards is its own module (Keeter, Dec 12: "Boards is its own
-- module. Brainstorm is its own module"). Run at merge.
--
-- ADDITIVE ONLY. Nobody's access changes on the day:
--   1. Everyone who holds Brainstorm today gets the same level on Boards
--      (copied rows; the Brainstorm rows stay).
--   2. VENIA gets a 'boards' brand switch, on, like Brainstorm's.
--   3. Boards' access check reads the 'boards' grant instead of Brainstorm's.
-- Backup first: venia_members__backup_20261212_before_849.

create table if not exists public.venia_members__backup_20261212_before_849 as
  select * from public.venia_members;
alter table public.venia_members__backup_20261212_before_849 enable row level security;

insert into public.venia_members (email, module, role, created_by, tenant_id)
select m.email, 'boards', m.role, 'build-849-copy-of-brainstorm', m.tenant_id
  from public.venia_members m
 where m.module = 'brainstorm'
on conflict (email, module) do nothing;

insert into public.venia_entitlements (tenant_id, module, status, plan, source, updated_by)
select e.tenant_id, 'boards', e.status, e.plan, e.source, 'build-849'
  from public.venia_entitlements e
 where e.module = 'brainstorm'
on conflict (tenant_id, module) do nothing;

create or replace function public.venia_boards_can(mode text)
 returns boolean language sql stable security definer set search_path to '' as $function$
  select public.venia_is_founder()
      or case mode
           when 'read'  then public.venia_module_role('boards') is not null
           when 'write' then public.venia_module_role('boards') in ('owner','editor')
           when 'purge' then public.venia_module_role('boards') = 'owner'
           else false
         end
$function$;

create or replace function public.venia_boards_people()
 returns table(email text) language sql stable security definer set search_path to '' as $function$
  select distinct lower(e) from (
    select m.email as e from public.venia_members m where m.module = 'boards'
    union all
    select t.email from public.venia_tenant_members t where t.tenant_id = 'main'
  ) s
  where public.venia_boards_can('read')
$function$;

-- Brainstorm's own list of people to share a goal with or assign a step to
-- (it borrowed Boards' list until now).
create or replace function public.venia_brainstorm_people()
 returns table(email text) language sql stable security definer set search_path to '' as $function$
  select distinct lower(e) from (
    select m.email as e from public.venia_members m where m.module = 'brainstorm'
    union all
    select t.email from public.venia_tenant_members t where t.tenant_id = 'main'
  ) s
  where public.venia_is_founder() or public.venia_module_role('brainstorm') is not null
$function$;
revoke all on function public.venia_brainstorm_people() from public, anon;
grant execute on function public.venia_brainstorm_people() to authenticated;
