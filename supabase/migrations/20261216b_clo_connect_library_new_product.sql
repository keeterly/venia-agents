-- Builds 1041-1043: one coreOS library in CLO.
-- Keeter, Dec 16: "this list is massive with no way to organize / also i
-- should be able to create a new style from CLO as well / we should probably
-- build a central library view for connecting to coreOS to push and pull info".
--
-- 1041/1043: the library a connected CLO computer reads (Build 1039) also says
--   which products are archived and their sizes, and can return one product's
--   details and measurement chart to read in CLO.
-- 1042: CLO can ask for a new product. The ask waits in coreOS's CLO page,
--   where someone who can edit Product taps Create product; coreOS makes that
--   one product the usual way and marks the ask done, and CLO then sends the
--   garment to it. Nothing here writes product data.
-- Additive: one new table, three new functions; venia_clo_computer_library is
-- replaced with the same arguments and answers plus the new fields.
begin;

create table public.venia_clo_product_asks (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null,
  session_id uuid not null,
  name text not null check (length(name) between 1 and 60),
  season text not null default '' check (length(season) <= 12),
  category text not null default '' check (length(category) <= 40),
  computer text not null default '' check (length(computer) <= 60),
  asked_by text not null default '',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 day',
  done_at timestamptz,
  style_id text check (style_id is null or style_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  done_by text
);
create index venia_clo_product_asks_open on public.venia_clo_product_asks (workspace_id, created_at desc) where done_at is null;
alter table public.venia_clo_product_asks enable row level security;
revoke all on public.venia_clo_product_asks from public, anon, authenticated;
grant select on public.venia_clo_product_asks to authenticated;
create policy venia_clo_product_asks_read on public.venia_clo_product_asks for select to authenticated
  using (public.venia_clo_access(workspace_id, false));

create or replace function public.venia_clo_computer_library(device text, action text,
                                                             revision text default null, style text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.venia_clo_sessions%rowtype; ok text; r record; photo text; one jsonb;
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
      'live', public.venia_clo_live_enabled(s.workspace_id),
      'styles', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', st->>'id', 'name', coalesce(nullif(st->>'name', ''), st->>'id'),
          'code', coalesce(nullif(st->>'styleId', ''), st->>'code', ''),
          'season', coalesce(st->>'season', ''), 'category', coalesce(st->>'category', ''),
          'colors', coalesce(st->>'colors', ''), 'fabric', coalesce(st->>'fabric', ''),
          'sizes', coalesce(st->>'sizes', ''),
          'archived', coalesce(st->>'status', '') = 'archived',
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
  if action = 'details' then
    -- Build 1043: one product's details and measurement chart, to read in CLO.
    select x into one
      from public.venia_module_data d
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(d.data->'styles') = 'array' then d.data->'styles' else '[]'::jsonb end) x
      where d.workspace_id = s.workspace_id and d.module = 'product' and x->>'id' = style limit 1;
    if one is null then return jsonb_build_object('state', 'missing'); end if;
    return jsonb_build_object('state', 'approved',
      'style', jsonb_build_object('id', one->>'id', 'name', coalesce(nullif(one->>'name', ''), one->>'id'),
        'code', coalesce(nullif(one->>'styleId', ''), one->>'code', ''), 'season', coalesce(one->>'season', ''),
        'category', coalesce(one->>'category', ''), 'colors', coalesce(one->>'colors', ''),
        'fabric', coalesce(one->>'fabric', ''), 'sizes', coalesce(one->>'sizes', ''),
        'stage', coalesce(one->>'status', '')),
      'pom', coalesce((
        select jsonb_agg(p) from (
          select p from public.venia_module_data d
          cross join lateral jsonb_array_elements(
            case when jsonb_typeof(d.data->'pom'->style) = 'array' then d.data->'pom'->style else '[]'::jsonb end) p
          where d.workspace_id = s.workspace_id and d.module = 'product' limit 80) z), '[]'::jsonb));
  end if;
  raise exception 'Unknown action';
end
$$;
revoke all on function public.venia_clo_computer_library(text, text, text, text) from public, anon, authenticated;
grant execute on function public.venia_clo_computer_library(text, text, text, text) to service_role;

-- Build 1042: CLO asks for a new product, then checks whether coreOS made it.
create or replace function public.venia_clo_computer_new_product(device text, action text, name text default null,
                                                                 season text default null, category text default null,
                                                                 ask text default null, computer text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.venia_clo_sessions%rowtype; ok text; a public.venia_clo_product_asks%rowtype; clean text; open_count int;
begin
  if device is null or device !~ '^[a-f0-9]{64}$' then raise exception 'Bad device'; end if;
  select * into s from public.venia_clo_sessions where device_hash = device;
  if not found then return jsonb_build_object('state', 'waiting'); end if;
  ok := public.venia_clo_session_ok(s);
  if ok <> 'approved' then return jsonb_build_object('state', ok); end if;
  if not public.venia_clo_live_enabled(s.workspace_id) then
    raise exception 'Linking to products is off here. Send it as Not linked yet.';
  end if;
  update public.venia_clo_sessions set last_used_at = now() where id = s.id;
  if action = 'ask' then
    clean := btrim(regexp_replace(coalesce(name, ''), '[[:cntrl:]<>]', '', 'g'));
    if length(clean) < 1 or length(clean) > 60 then raise exception 'Give the new product a name of up to 60 letters.'; end if;
    select count(*) into open_count from public.venia_clo_product_asks
      where workspace_id = s.workspace_id and done_at is null and expires_at > now();
    if open_count >= 20 then raise exception 'coreOS already has 20 new products from CLO waiting. Create or dismiss some first.'; end if;
    insert into public.venia_clo_product_asks(workspace_id, session_id, name, season, category, computer, asked_by)
      values (s.workspace_id, s.id, clean,
              left(btrim(regexp_replace(coalesce(season, ''), '[^A-Za-z0-9 ]', '', 'g')), 12),
              left(btrim(regexp_replace(coalesce(category, ''), '[[:cntrl:]<>]', '', 'g')), 40),
              left(regexp_replace(coalesce(computer, ''), '[^A-Za-z0-9 ._()-]', '', 'g'), 60), s.actor_email)
      returning * into a;
    return jsonb_build_object('state', 'approved', 'ask', a.id, 'name', a.name);
  end if;
  if action = 'check' then
    if ask is null or ask !~ '^[a-f0-9-]{36}$' then raise exception 'Bad ask'; end if;
    select * into a from public.venia_clo_product_asks where id::text = ask and workspace_id = s.workspace_id;
    if not found then return jsonb_build_object('state', 'missing'); end if;
    if a.done_at is not null and a.style_id is null then return jsonb_build_object('state', 'dismissed', 'name', a.name); end if;
    if a.done_at is null and a.expires_at <= now() then return jsonb_build_object('state', 'expired', 'name', a.name); end if;
    return jsonb_build_object('state', 'approved', 'name', a.name, 'done', a.style_id is not null, 'style', a.style_id);
  end if;
  raise exception 'Unknown action';
end
$$;
revoke all on function public.venia_clo_computer_new_product(text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.venia_clo_computer_new_product(text, text, text, text, text, text, text) to service_role;

-- Build 1042: coreOS marks an ask done once it has made the product, or
-- dismisses it (style null). Only someone who can publish CLO versions here.
create or replace function public.venia_clo_product_ask_done(ask uuid, style text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.venia_clo_product_asks%rowtype;
begin
  select * into a from public.venia_clo_product_asks where id = ask for update;
  if not found or not public.venia_clo_access(a.workspace_id, true) then raise exception 'This new product ask is no longer available.'; end if;
  if a.done_at is not null then raise exception 'This new product ask was already handled.'; end if;
  if style is not null and style !~ '^[A-Za-z0-9_-]{1,64}$' then raise exception 'Bad product'; end if;
  update public.venia_clo_product_asks set done_at = now(), style_id = style, done_by = auth.jwt() ->> 'email' where id = a.id;
  return jsonb_build_object('done', true, 'style', style);
end
$$;
revoke all on function public.venia_clo_product_ask_done(uuid, text) from public, anon, authenticated;
grant execute on function public.venia_clo_product_ask_done(uuid, text) to authenticated;

commit;
