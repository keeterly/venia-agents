-- Personal and shared space, build 4 of 4: Dr4ft. Run at merge.
--
-- New patterns go into the shared library, as today (Keeter's pick). A pattern
-- can be marked "Only me": private_to holds that person's email, and nobody
-- else can see or save it, the company owner included. "Add to library"
-- clears it. All 36 existing patterns stay shared (private_to stays empty).
-- ADDITIVE ONLY: one new column, one narrowing policy, one guard, one
-- hand-over function. The existing read/add/edit policies are unchanged.

-- Backup first.
create table if not exists public.venia_patterns__backup_20261212_before_845 as select * from public.venia_patterns;
alter table public.venia_patterns__backup_20261212_before_845 enable row level security;

alter table public.venia_patterns add column if not exists private_to text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'venia_patterns_private_to_lower') then
    alter table public.venia_patterns add constraint venia_patterns_private_to_lower
      check (private_to is null or private_to = lower(btrim(private_to)));
  end if;
end $$;

-- Narrowing (RESTRICTIVE) policy: it can only take access away. A pattern is
-- seen and saved only inside its own company, and an "Only me" pattern only
-- by its person.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'venia_patterns' and policyname = 'venia_patterns_only_me') then
    create policy venia_patterns_only_me on public.venia_patterns as restrictive for all to authenticated
      using (public.venia_in_tenant(workspace_id)
             and (private_to is null or private_to = lower(coalesce(auth.jwt() ->> 'email', ''))))
      with check (public.venia_in_tenant(workspace_id)
             and (private_to is null or private_to = lower(coalesce(auth.jwt() ->> 'email', ''))));
  end if;
end $$;

-- Only the person who made a pattern can make it theirs alone, and only they
-- can add it back to the library. The server and the hand-over below are not
-- held to this.
create or replace function public.venia_patterns_guard_private()
  returns trigger language plpgsql security invoker set search_path = '' as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    if new.private_to is not null and new.private_to <> me then
      raise exception 'A new pattern can only be private to the person making it';
    end if;
    return new;
  end if;
  if new.private_to is distinct from old.private_to then
    if old.private_to is null and not (new.private_to = me and lower(coalesce(old.created_by, '')) = me) then
      raise exception 'Only the person who made this pattern can make it theirs alone';
    end if;
    if old.private_to is not null and old.private_to <> me then
      raise exception 'Only its person can add this pattern to the library';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists venia_patterns_guard_private on public.venia_patterns;
create trigger venia_patterns_guard_private before insert or update on public.venia_patterns
  for each row execute function public.venia_patterns_guard_private();

-- When someone leaves the company, their "Only me" patterns pass to the owner
-- who asks, instead of being lost (Keeter's pick). Same rule as Brainstorm's
-- hand-over: they must have no access left, or be paused.
create or replace function public.venia_pattern_handover(p_email text)
  returns integer language plpgsql security definer set search_path = '' as $$
declare
  me text := lower(coalesce(auth.jwt() ->> 'email', ''));
  them text := lower(btrim(coalesce(p_email, '')));
  n integer;
begin
  if me = '' or not public.venia_is_founder() then
    raise exception 'Only an owner of the company can take over a person''s patterns';
  end if;
  if them = '' or them = me then raise exception 'Name someone else'; end if;
  if (exists (select 1 from public.venia_members r where lower(r.email) = them)
      or exists (select 1 from public.venia_tenant_members t where lower(t.email) = them))
     and not exists (select 1 from public.venia_member_profiles p where p.email = them and p.paused) then
    raise exception 'That person still has access. Remove or pause them first.';
  end if;
  update public.venia_patterns set private_to = me where private_to = them and workspace_id = 'main';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.venia_pattern_handover(text) from public, anon;
grant execute on function public.venia_pattern_handover(text) to authenticated;
