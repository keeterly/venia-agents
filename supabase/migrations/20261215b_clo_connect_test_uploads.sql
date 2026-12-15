-- Give the publishing pilot a destination independent of the Product catalogue.
begin;

alter table public.venia_clo_pairings alter column style_id drop not null;
alter table public.venia_clo_revisions alter column style_id drop not null;

create or replace function public.venia_clo_live_enabled(t text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.venia_entitlements e
    where e.tenant_id = t and e.module = 'clo-connect-live'
      and e.status in ('on', 'trial') and (e.until is null or e.until >= current_date)
  )
$$;
revoke all on function public.venia_clo_live_enabled(text) from public, anon, authenticated;

create or replace function public.venia_clo_approve_test(device text, workspace text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare approved uuid;
begin
  if not public.venia_clo_access(workspace, true) then
    raise exception 'CLO Connect publishing is unavailable in this workspace' using errcode = '42501';
  end if;
  insert into public.venia_clo_pairings(device_hash,workspace_id,style_id,style_name,actor_id,actor_email)
    values (device,workspace,null,'Test upload',auth.uid(),lower(auth.jwt() ->> 'email'))
    on conflict (device_hash) do nothing returning id into approved;
  if approved is null then raise exception 'This CLO code has already been approved. Start a new connection in CLO.'; end if;
  return approved;
end
$$;
revoke all on function public.venia_clo_approve_test(text,text) from public, anon, authenticated;
grant execute on function public.venia_clo_approve_test(text,text) to authenticated;

create or replace function public.venia_clo_approve(device text, workspace text, style text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare destination text; approved uuid;
begin
  if not public.venia_clo_access(workspace, true) then
    raise exception 'CLO Connect publishing is unavailable in this workspace' using errcode = '42501';
  end if;
  if not public.venia_clo_live_enabled(workspace) then
    raise exception 'Live style publishing is disabled for this workspace. Use Test upload.' using errcode = '42501';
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

create or replace function public.venia_clo_device(device text, action text, archive_bytes bigint default null)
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
  if pairing.style_id is not null and not public.venia_clo_live_enabled(pairing.workspace_id) then
    return jsonb_build_object('state','revoked');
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
  published := case when pairing.style_id is null then 'test-revisions/' else 'revisions/' end
    || pairing.workspace_id || '/' || pairing.id || '/garment.zip';
  if action = 'commit' then
    select (o.metadata->>'size')::bigint into existing from storage.objects o
      where o.bucket_id = 'venia-clo-connect' and o.name = published;
    if pairing.upload_bytes is null or existing is distinct from pairing.upload_bytes then
      return jsonb_build_object('state','incomplete');
    end if;
    if pairing.style_id is not null and not exists (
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

commit;
