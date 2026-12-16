-- Build 1039: CLO's product library works for the whole 24 hours a computer
-- is connected (Build 1018), not only the first 30 minutes after its code.
-- Keeter, Dec 16: "what happened to my library in clo / i used to be able to
-- pull up coreOS library in CLO".
--
-- The clo-connect edge function (service role, the only caller) asks this
-- function for a connected computer's product list, a version's file path to
-- sign for download, or a product's inline photo. It reads only the workspace
-- that computer is connected to, and only while venia_clo_session_ok says the
-- connection still stands. Additive only: one new function.

begin;

create or replace function public.venia_clo_computer_library(device text, action text,
                                                             revision text default null, style text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.venia_clo_sessions%rowtype; ok text; r record; photo text;
begin
  if device is null or device !~ '^[a-f0-9]{64}$' then raise exception 'Bad device'; end if;
  select * into s from public.venia_clo_sessions where device_hash = device;
  if not found then return jsonb_build_object('state', 'waiting'); end if;
  ok := public.venia_clo_session_ok(s);
  if ok <> 'approved' then return jsonb_build_object('state', ok); end if;
  update public.venia_clo_sessions set last_used_at = now() where id = s.id;
  if action = 'catalog' then
    return jsonb_build_object('state', 'approved',
      'workspace', (select name from public.venia_tenants where id = s.workspace_id),
      'expires', floor(extract(epoch from s.expires_at) * 1000),
      'styles', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', st->>'id', 'name', coalesce(nullif(st->>'name', ''), st->>'id'),
          'code', coalesce(nullif(st->>'styleId', ''), st->>'code', ''),
          'season', coalesce(st->>'season', ''), 'category', coalesce(st->>'category', ''),
          'colors', coalesce(st->>'colors', ''), 'fabric', coalesce(st->>'fabric', ''),
          'photoUrl', left(coalesce(st->>'photoUrl', ''), 240000),
          'revisions', coalesce((
            select jsonb_agg(jsonb_build_object('id', v.id, 'created_at', v.created_at, 'bytes', v.bytes)
                             order by v.created_at desc, v.id desc)
            from (select x.id, x.created_at, x.bytes from public.venia_clo_revisions x
                  where x.workspace_id = s.workspace_id and x.style_id = st->>'id'
                  order by x.created_at desc, x.id desc limit 100) v), '[]'::jsonb)))
        from public.venia_module_data d
        cross join lateral jsonb_array_elements(
          case when jsonb_typeof(d.data->'styles') = 'array' then d.data->'styles' else '[]'::jsonb end) st
        where d.workspace_id = s.workspace_id and d.module = 'product' and st->>'id' is not null), '[]'::jsonb));
  end if;
  if action = 'download' then
    if revision is null or revision !~ '^[a-f0-9-]{36}$' then raise exception 'Bad version'; end if;
    select x.object_path, x.bytes into r from public.venia_clo_revisions x
      where x.workspace_id = s.workspace_id and x.id::text = revision and x.style_id is not null;
    if not found then return jsonb_build_object('state', 'missing'); end if;
    return jsonb_build_object('state', 'approved', 'path', r.object_path, 'bytes', r.bytes);
  end if;
  if action = 'inline-photo' then
    select st->>'photoUrl' into photo
      from public.venia_module_data d
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(d.data->'styles') = 'array' then d.data->'styles' else '[]'::jsonb end) st
      where d.workspace_id = s.workspace_id and d.module = 'product' and st->>'id' = style limit 1;
    return jsonb_build_object('state', 'approved', 'photoUrl', coalesce(photo, ''));
  end if;
  raise exception 'Unknown action';
end
$$;
revoke all on function public.venia_clo_computer_library(text, text, text, text) from public, anon, authenticated;
grant execute on function public.venia_clo_computer_library(text, text, text, text) to service_role;

commit;
