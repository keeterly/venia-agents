-- Explicit browser approval and private, immutable CLO revisions.
begin;

create table public.venia_clo_pairings (
  device_hash text primary key check (device_hash ~ '^[a-f0-9]{64}$'),
  id uuid not null unique default gen_random_uuid(),
  workspace_id text not null references public.venia_tenants(id),
  style_id text not null,
  style_name text not null,
  actor_id uuid not null,
  actor_email text not null,
  expires_at timestamptz not null default now() + interval '30 minutes',
  upload_bytes bigint check (upload_bytes between 1 and 262144000)
);

create table public.venia_clo_revisions (
  id uuid primary key,
  workspace_id text not null references public.venia_tenants(id),
  style_id text not null,
  style_name text not null,
  actor_id uuid not null,
  object_path text not null unique,
  bytes bigint not null check (bytes between 1 and 262144000),
  created_at timestamptz not null default now()
);
create index venia_clo_revisions_workspace_created on public.venia_clo_revisions(workspace_id, created_at desc);
alter table public.venia_clo_pairings enable row level security;
alter table public.venia_clo_revisions enable row level security;
revoke all on public.venia_clo_pairings, public.venia_clo_revisions from public, anon, authenticated;
grant select on public.venia_clo_revisions to authenticated;

-- Scope the legacy Product grants to their recorded tenant. Connect is opt-in
-- even in workspaces where modules otherwise default to enabled.
create function public.venia_clo_allowed(t text, email_address text, writing boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(email_address, '') <> ''
    and exists (select 1 from public.venia_tenants w where w.id = t and w.status = 'active')
    and exists (select 1 from public.venia_entitlements e
                where e.tenant_id = t and e.module = 'clo-connect'
                  and e.status in ('on', 'trial') and (e.until is null or e.until >= current_date))
    and public.venia_entitled(t, 'product')
    and not exists (select 1 from public.venia_member_profiles p
                    where p.email = lower(email_address) and p.paused)
    and (
      exists (select 1 from public.venia_tenant_members m
              where m.tenant_id = t and lower(m.email) = lower(email_address) and m.role in ('owner', 'admin'))
      or exists (select 1 from public.venia_members m
                 where m.tenant_id = t and lower(m.email) = lower(email_address) and m.module = 'product'
                   and (not writing or m.role in ('owner', 'editor')))
    )
$$;

-- Bind this helper to the caller for policies and authenticated RPCs.
create function public.venia_clo_access(t text, writing boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and public.venia_clo_allowed(t, auth.jwt() ->> 'email', writing)
$$;
revoke all on function public.venia_clo_allowed(text,text,boolean) from public, anon, authenticated;
revoke all on function public.venia_clo_access(text,boolean) from public, anon, authenticated;
grant execute on function public.venia_clo_access(text,boolean) to authenticated;

create policy venia_clo_revisions_read on public.venia_clo_revisions for select to authenticated
using (public.venia_clo_access(workspace_id, false));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('venia-clo-connect', 'venia-clo-connect', false, 262144000, array['application/zip']);

create policy venia_clo_archive_read on storage.objects for select to authenticated
using (bucket_id = 'venia-clo-connect' and exists (
  select 1 from public.venia_clo_revisions r where r.object_path = objects.name
));

create function public.venia_clo_workspaces()
returns table(id text, name text, can_publish boolean) language sql stable security definer set search_path = '' as $$
  select w.id, w.name, public.venia_clo_access(w.id, true)
  from public.venia_tenants w
  where public.venia_clo_access(w.id, false) order by w.name, w.id
$$;

-- Only return the Product identifiers and labels needed for the destination picker.
create function public.venia_clo_styles(t text)
returns table(id text, name text, code text) language sql stable security definer set search_path = '' as $$
  select s->>'id', coalesce(nullif(s->>'name',''),s->>'id'), coalesce(nullif(s->>'styleId',''),s->>'code')
  from public.venia_module_data d
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(d.data->'styles') = 'array' then d.data->'styles' else '[]'::jsonb end
  ) s
  where d.workspace_id = t and d.module = 'product' and s->>'id' is not null
    and public.venia_clo_access(t, true)
  order by lower(s->>'name'), s->>'id'
$$;

create function public.venia_clo_approve(device text, workspace text, style text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare destination text; approved uuid;
begin
  if not public.venia_clo_access(workspace, true) then
    raise exception 'CLO Connect publishing is unavailable in this workspace' using errcode = '42501';
  end if;
  select s.name into destination from public.venia_clo_styles(workspace) s where s.id = style limit 1;
  if destination is null then raise exception 'Choose an existing Product style'; end if;
  insert into public.venia_clo_pairings(device_hash,workspace_id,style_id,style_name,actor_id,actor_email)
    values (device,workspace,style,destination,auth.uid(),lower(auth.jwt() ->> 'email'))
    on conflict (device_hash) do nothing returning id into approved;
  if approved is null then raise exception 'This CLO code has already been approved. Start a new connection in CLO.'; end if;
  return approved;
end
$$;

-- The Supabase Edge Function derives device from a high-entropy bearer and is the sole caller.
-- The rows bind the bearer to one user, workspace, product and archive.
create function public.venia_clo_device(device text, action text, archive_bytes bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  pairing public.venia_clo_pairings%rowtype;
  staged text;
  published text;
  existing bigint;
begin
  select * into pairing from public.venia_clo_pairings p where p.device_hash = device for update;
  if not found then return jsonb_build_object('state','waiting'); end if;
  if pairing.expires_at <= now() then return jsonb_build_object('state','expired'); end if;
  if not public.venia_clo_allowed(pairing.workspace_id, pairing.actor_email, true)
     or not exists (select 1 from auth.users u where u.id = pairing.actor_id
                    and lower(u.email) = pairing.actor_email
                    and (u.banned_until is null or u.banned_until <= now())) then
    return jsonb_build_object('state','revoked');
  end if;
  if exists (select 1 from public.venia_clo_revisions r where r.id = pairing.id) then
    return jsonb_build_object('state','published','id',pairing.id);
  end if;
  if action = 'prepare' then
    if archive_bytes is null or archive_bytes < 1 or archive_bytes > 262144000 then
      raise exception 'Archive exceeds the 250 MiB pilot limit';
    end if;
    if pairing.upload_bytes is not null and pairing.upload_bytes <> archive_bytes then
      raise exception 'This connection is already bound to a different archive. Connect again.';
    end if;
    update public.venia_clo_pairings set upload_bytes = archive_bytes where device_hash = device;
    pairing.upload_bytes := archive_bytes;
  end if;
  staged := 'staging/' || pairing.workspace_id || '/' || pairing.id || '/garment.zip';
  published := 'revisions/' || pairing.workspace_id || '/' || pairing.id || '/garment.zip';
  if action = 'commit' then
    select (o.metadata->>'size')::bigint into existing from storage.objects o
      where o.bucket_id = 'venia-clo-connect' and o.name = published;
    if pairing.upload_bytes is null or existing is distinct from pairing.upload_bytes then
      return jsonb_build_object('state','incomplete');
    end if;
    if not exists (
      select 1 from public.venia_module_data d
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(d.data->'styles') = 'array' then d.data->'styles' else '[]'::jsonb end
      ) s where d.workspace_id = pairing.workspace_id and d.module = 'product' and s->>'id' = pairing.style_id
    ) then return jsonb_build_object('state','missing_style'); end if;
    insert into public.venia_clo_revisions(id,workspace_id,style_id,style_name,actor_id,object_path,bytes)
      values (pairing.id,pairing.workspace_id,pairing.style_id,pairing.style_name,pairing.actor_id,published,existing);
    return jsonb_build_object('state','published','id',pairing.id);
  end if;
  return jsonb_build_object('state','approved','id',pairing.id,'workspace',pairing.workspace_id,
                           'workspaceName',(select name from public.venia_tenants where id = pairing.workspace_id),
                           'style',pairing.style_name,'staged',staged,'published',published,
                           'archiveBytes',pairing.upload_bytes,
                           'stagedReady', exists (
                             select 1 from storage.objects o where o.bucket_id = 'venia-clo-connect'
                               and o.name = staged and (o.metadata->>'size')::bigint = pairing.upload_bytes
                           ));
end
$$;

revoke all on function public.venia_clo_workspaces(), public.venia_clo_styles(text),
  public.venia_clo_approve(text,text,text), public.venia_clo_device(text,text,bigint) from public, anon, authenticated;
grant execute on function public.venia_clo_workspaces(), public.venia_clo_styles(text),
  public.venia_clo_approve(text,text,text) to authenticated;
grant execute on function public.venia_clo_device(text,text,bigint) to service_role;
commit;
