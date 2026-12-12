-- Personal and shared space, build 2 of 4: Brainstorm. Run once, at merge,
-- just before the app that reads it goes live.
--
-- Until now the company's brainstorm row held everything: Keeter's 34 goals
-- and tasks, his schedule, his plans. Keeter chose (Dec 12) that everything
-- starts as his, and that he shares with the team what Christine should see.
--
-- 1. A backup of the brainstorm row as it stood, kept in Keeter's own private
--    space (venia_personal, module 'brainstorm__backup_20261212_before_840'),
--    so only he can read it.
-- 2. Keeter's own row: every item (marked private) and his personal keys.
-- 3. The company's row keeps everything else (the old Board, for Boards) with
--    an empty team list; the workspace mirror is cleaned the same way.
-- 4. venia_personal_handover(email): when someone has left (no access left, or
--    paused), an owner can take over their private Brainstorm items. Nothing
--    else can open another person's private space.
--
-- Nothing is deleted from anywhere it cannot be put back from: the backup row
-- holds the whole row as it was.

do $$
declare
  k text[] := array['dumpPlan','dumpMap','dumpMasterPos','dumpMasterCollapsed','dumpMasterTitle',
                    'dumpSchedule','dumpWeek','schedPrefs','schedFixed','bsVenia'];
  owner_email text := 'keeter@veniacollection.com';
  row_data jsonb;
  row_rev bigint;
  stamp bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select data, rev into row_data, row_rev from public.venia_module_data
   where workspace_id = 'main' and module = 'brainstorm';
  if row_data is null then return; end if;

  -- Already split (this ran before): leave everything as it is.
  if exists (select 1 from public.venia_personal
              where workspace_id = 'main' and email = owner_email and module = 'brainstorm') then
    return;
  end if;

  insert into public.venia_personal (workspace_id, email, module, data, rev, updated_at)
  values ('main', owner_email, 'brainstorm__backup_20261212_before_840', row_data, coalesce(row_rev, 0), now())
  on conflict (workspace_id, email, module) do nothing;

  insert into public.venia_personal (workspace_id, email, module, data, rev, updated_at)
  values ('main', owner_email, 'brainstorm',
          coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(row_data) e where e.key = any(k)), '{}'::jsonb)
          || jsonb_build_object('dump', coalesce((select jsonb_agg(d - 'team' - 'by' - 'to')
                                                    from jsonb_array_elements(case when jsonb_typeof(row_data -> 'dump') = 'array'
                                                                                   then row_data -> 'dump' else '[]'::jsonb end) d), '[]'::jsonb)),
          stamp, now());

  update public.venia_module_data
     set data = (data - k) || jsonb_build_object('dump', '[]'::jsonb),
         rev = stamp, updated_at = now(), updated_by = 'build-840-personal-split'
   where workspace_id = 'main' and module = 'brainstorm';

  update public.venia_workspace
     set data = (data - k) || jsonb_build_object('dump', '[]'::jsonb),
         rev = stamp, updated_at = now(), updated_by = 'build-840-personal-split'
   where id = 'main';
end $$;

-- 4 ─────────────────────────────────────────────────────────────────────────
create or replace function public.venia_personal_handover(p_email text)
  returns integer language plpgsql security definer set search_path = '' as $$
declare
  me text := lower(coalesce(auth.jwt() ->> 'email', ''));
  them text := lower(btrim(coalesce(p_email, '')));
  items jsonb;
  n integer;
begin
  if me = '' or not public.venia_is_founder() then
    raise exception 'Only an owner of the company can take over a person''s items';
  end if;
  if them = '' or them = me then raise exception 'Name someone else'; end if;
  -- Only someone who has left: no access to any module and not part of the
  -- company, or paused.
  if (exists (select 1 from public.venia_members r where lower(r.email) = them)
      or exists (select 1 from public.venia_tenant_members t where lower(t.email) = them))
     and not exists (select 1 from public.venia_member_profiles p where p.email = them and p.paused) then
    raise exception 'That person still has access. Remove or pause them first.';
  end if;
  select coalesce(jsonb_agg(d || jsonb_build_object('from', them)), '[]'::jsonb) into items
    from public.venia_personal p, jsonb_array_elements(
           case when jsonb_typeof(p.data -> 'dump') = 'array' then p.data -> 'dump' else '[]'::jsonb end) d
   where p.workspace_id = 'main' and p.email = them and p.module = 'brainstorm';
  n := jsonb_array_length(items);
  if n = 0 then return 0; end if;
  insert into public.venia_personal (workspace_id, email, module, data, rev, updated_at)
  values ('main', me, 'brainstorm', jsonb_build_object('dump', items), (extract(epoch from now()) * 1000)::bigint, now())
  on conflict (workspace_id, email, module) do update
    set data = jsonb_set(public.venia_personal.data, '{dump}',
                 coalesce(public.venia_personal.data -> 'dump', '[]'::jsonb) || items),
        rev = excluded.rev, updated_at = now();
  -- Their row stays as it was: copied, never moved.
  return n;
end $$;
revoke all on function public.venia_personal_handover(text) from public, anon;
grant execute on function public.venia_personal_handover(text) to authenticated;
