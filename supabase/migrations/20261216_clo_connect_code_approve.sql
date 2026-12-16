-- Build 1018: approve a CLO computer once a day, inside coreOS.
-- Keeter, Dec 16: the approval page CLO opened landed in a browser that was
-- not signed in, so it only showed the install steps; then "Approve once per
-- day?" and "Build it with 24 hours".
--
-- How it works:
--  1. Connect in CLO makes a long random secret. The clo-connect edge function
--     (service role, the sole caller of the device functions) stores its hash
--     here as a waiting code for 10 minutes. The secret never leaves CLO.
--  2. Someone signed in to coreOS types that 8-character code in the CLO
--     module. Waiting codes are never listed, and tries are limited, so another
--     workspace can't approve someone else's computer by picking from a list.
--  3. The computer is then connected to that workspace for 24 hours, as that
--     person. Each send from CLO asks for its own one-garment pairing, through
--     the same venia_clo_pairings rows and publish path as before, landing as
--     Not linked yet or on a product chosen in CLO (only where linking to
--     products is switched on, as before).
--  4. The CLO module lists connected computers; Disconnect ends one at once.
--     A computer also stops as soon as the person who approved it loses
--     CLO publishing access.
-- Additive only: four new tables, six new functions. The browser approval
-- that older plug-ins use is unchanged.
begin;

create table public.venia_clo_requests (
  device_hash text primary key check (device_hash ~ '^[a-f0-9]{64}$'),
  code text not null check (code ~ '^[A-F0-9]{8}$'),
  computer text not null default '' check (length(computer) <= 60),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
create index venia_clo_requests_code on public.venia_clo_requests (code);

create table public.venia_clo_sessions (
  id uuid primary key default gen_random_uuid(),
  device_hash text not null unique check (device_hash ~ '^[a-f0-9]{64}$'),
  workspace_id text not null references public.venia_tenants(id),
  computer text not null default '' check (length(computer) <= 60),
  actor_id uuid not null,
  actor_email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  last_used_at timestamptz,
  ended_at timestamptz,
  ended_by text
);
create index venia_clo_sessions_workspace on public.venia_clo_sessions (workspace_id, expires_at desc);

create table public.venia_clo_code_tries (
  actor_id uuid not null,
  at timestamptz not null default now()
);
create index venia_clo_code_tries_actor on public.venia_clo_code_tries (actor_id, at);

alter table public.venia_clo_requests enable row level security;
alter table public.venia_clo_sessions enable row level security;
alter table public.venia_clo_code_tries enable row level security;
revoke all on public.venia_clo_requests, public.venia_clo_sessions, public.venia_clo_code_tries
  from public, anon, authenticated;

-- A session that still works: not ended, not expired, and its approver can
-- still publish CLO versions in that workspace and is not banned.
create or replace function public.venia_clo_session_ok(s public.venia_clo_sessions)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when s.ended_at is not null then 'ended'
    when s.expires_at <= now() then 'expired'
    when not public.venia_clo_allowed(s.workspace_id, s.actor_email, true)
      or not exists (select 1 from auth.users u where u.id = s.actor_id and lower(u.email) = s.actor_email
                     and (u.banned_until is null or u.banned_until <= now())) then 'revoked'
    else 'approved' end
$$;
revoke all on function public.venia_clo_session_ok(public.venia_clo_sessions) from public, anon, authenticated;

-- Edge function only: CLO announces its code, or asks whether it is connected,
-- for its product list, or for a one-garment pairing for its next send.
create or replace function public.venia_clo_computer(device text, action text, computer text default '',
                                                     send_device text default null, style text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.venia_clo_sessions%rowtype; ok text; waiting int; destination text; label text;
begin
  if device is null or device !~ '^[a-f0-9]{64}$' then raise exception 'Bad device'; end if;
  label := left(regexp_replace(coalesce(computer, ''), '[^A-Za-z0-9 ._()-]', '', 'g'), 60);
  delete from public.venia_clo_requests where expires_at <= now();
  select * into s from public.venia_clo_sessions where device_hash = device for update;
  if not found then
    if action <> 'hello' then
      return jsonb_build_object('state', 'waiting');
    end if;
    select count(*) into waiting from public.venia_clo_requests;
    if waiting >= 500 then raise exception 'Too many CLO computers are waiting. Try again in a few minutes.'; end if;
    insert into public.venia_clo_requests(device_hash, code, computer) values (device, upper(left(device, 8)), label)
      on conflict (device_hash) do update set expires_at = now() + interval '10 minutes', computer = excluded.computer;
    return jsonb_build_object('state', 'waiting', 'code', upper(left(device, 8)));
  end if;
  ok := public.venia_clo_session_ok(s);
  if ok <> 'approved' then return jsonb_build_object('state', ok); end if;
  update public.venia_clo_sessions set last_used_at = now() where id = s.id;
  if action in ('hello', 'status') then
    return jsonb_build_object('state', 'approved', 'workspace', s.workspace_id,
      'workspaceName', (select name from public.venia_tenants where id = s.workspace_id),
      'until', s.expires_at, 'live', public.venia_clo_live_enabled(s.workspace_id));
  end if;
  if action = 'products' then
    if not public.venia_clo_live_enabled(s.workspace_id) then
      return jsonb_build_object('state', 'approved', 'products', '[]'::jsonb);
    end if;
    return jsonb_build_object('state', 'approved', 'products', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'code', x.code) order by lower(x.name), x.id)
      from (
        select st->>'id' id, coalesce(nullif(st->>'name',''), st->>'id') name,
               coalesce(nullif(st->>'styleId',''), st->>'code') code
        from public.venia_module_data d
        cross join lateral jsonb_array_elements(
          case when jsonb_typeof(d.data->'styles') = 'array' then d.data->'styles' else '[]'::jsonb end) st
        where d.workspace_id = s.workspace_id and d.module = 'product' and st->>'id' is not null
          and coalesce(st->>'status', '') <> 'archived'
      ) x), '[]'::jsonb));
  end if;
  if action = 'send' then
    if send_device is null or send_device !~ '^[a-f0-9]{64}$' or send_device = device then
      raise exception 'Bad send';
    end if;
    if style is not null and style <> '' then
      if not public.venia_clo_live_enabled(s.workspace_id) then
        raise exception 'Linking to products is off here. Send it as Not linked yet.';
      end if;
      select coalesce(nullif(st->>'name',''), st->>'id') into destination
        from public.venia_module_data d
        cross join lateral jsonb_array_elements(
          case when jsonb_typeof(d.data->'styles') = 'array' then d.data->'styles' else '[]'::jsonb end) st
        where d.workspace_id = s.workspace_id and d.module = 'product' and st->>'id' = style limit 1;
      if destination is null then raise exception 'That product is no longer in coreOS.'; end if;
    end if;
    insert into public.venia_clo_pairings(device_hash, workspace_id, style_id, style_name, actor_id, actor_email)
      values (send_device, s.workspace_id, nullif(style, ''), coalesce(destination, 'Test upload'), s.actor_id, s.actor_email)
      on conflict (device_hash) do nothing;
    return jsonb_build_object('state', 'approved');
  end if;
  raise exception 'Unknown action';
end
$$;
revoke all on function public.venia_clo_computer(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.venia_clo_computer(text, text, text, text, text) to service_role;

-- Typed in coreOS's CLO module: connects the one computer waiting with this
-- code to the workspace for 24 hours, as the person approving.
create or replace function public.venia_clo_claim(code text, workspace text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c text := upper(regexp_replace(coalesce(code, ''), '[^A-Fa-f0-9]', '', 'g'));
        r public.venia_clo_requests%rowtype; matches int; made public.venia_clo_sessions%rowtype;
begin
  if auth.uid() is null or not public.venia_clo_access(workspace, true) then
    raise exception 'CLO Connect publishing is unavailable in this workspace' using errcode = '42501';
  end if;
  delete from public.venia_clo_code_tries where at < now() - interval '1 day';
  if (select count(*) from public.venia_clo_code_tries t
      where t.actor_id = auth.uid() and t.at > now() - interval '10 minutes') >= 10 then
    raise exception 'Too many tries. Wait 10 minutes, then choose Connect to coreOS in CLO again.' using errcode = '42501';
  end if;
  insert into public.venia_clo_code_tries(actor_id) values (auth.uid());
  if c !~ '^[A-F0-9]{8}$' then raise exception 'Type the 8 characters CLO shows.'; end if;
  select count(*) into matches from public.venia_clo_requests q where q.code = c and q.expires_at > now();
  if matches = 0 then raise exception 'No CLO is waiting with that code. Choose Connect to coreOS in CLO, then type the new code.'; end if;
  if matches > 1 then raise exception 'That code matches more than one CLO. Click Start over in CLO for a new code.'; end if;
  select * into r from public.venia_clo_requests q where q.code = c and q.expires_at > now() for update;
  insert into public.venia_clo_sessions(device_hash, workspace_id, computer, actor_id, actor_email)
    values (r.device_hash, workspace, r.computer, auth.uid(), lower(auth.jwt() ->> 'email'))
    on conflict (device_hash) do nothing returning * into made;
  delete from public.venia_clo_requests where device_hash = r.device_hash;
  if made.id is null then raise exception 'That computer is already connected.'; end if;
  -- A computer approved again replaces its earlier connection from this person.
  if made.computer <> '' then
    update public.venia_clo_sessions set ended_at = now(), ended_by = 'replaced'
      where workspace_id = workspace and computer = made.computer and actor_id = auth.uid()
        and id <> made.id and ended_at is null;
  end if;
  return jsonb_build_object('id', made.id, 'device', made.device_hash, 'computer', made.computer, 'until', made.expires_at);
end
$$;
revoke all on function public.venia_clo_claim(text, text) from public, anon, authenticated;
grant execute on function public.venia_clo_claim(text, text) to authenticated;

-- The CLO module's list of computers connected to a workspace right now.
create or replace function public.venia_clo_computers(workspace text)
returns table(id uuid, computer text, approved_by text, connected_at timestamptz, until timestamptz, last_used_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.computer, s.actor_email, s.created_at, s.expires_at, s.last_used_at
  from public.venia_clo_sessions s
  where s.workspace_id = workspace and s.ended_at is null and s.expires_at > now()
    and public.venia_clo_access(workspace, true)
  order by s.created_at desc
$$;
revoke all on function public.venia_clo_computers(text) from public, anon, authenticated;
grant execute on function public.venia_clo_computers(text) to authenticated;

-- Disconnect: ends a computer's 24 hours now.
create or replace function public.venia_clo_disconnect(session uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare w text;
begin
  select s.workspace_id into w from public.venia_clo_sessions s where s.id = session;
  if w is null or not public.venia_clo_access(w, true) then
    raise exception 'You can''t disconnect this computer.' using errcode = '42501';
  end if;
  update public.venia_clo_sessions set ended_at = now(), ended_by = lower(auth.jwt() ->> 'email')
    where id = session and ended_at is null;
  return true;
end
$$;
revoke all on function public.venia_clo_disconnect(uuid) from public, anon, authenticated;
grant execute on function public.venia_clo_disconnect(uuid) to authenticated;

commit;
