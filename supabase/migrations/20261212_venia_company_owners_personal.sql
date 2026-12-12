-- Personal and shared space, build 1 of 4: foundations. No data changes.
--
-- 1. "Founder" stops being two email addresses written into the database. It
--    now means an owner or admin of VENIA (tenant 'main') in
--    venia_tenant_members, where Keeter and Christine are already owners. Same
--    two people, same access today; a licensed company's owner works the same
--    way through their own tenant row.
-- 2. Every policy and function that named the two addresses now asks
--    venia_is_founder() instead. Same people, same access.
-- 3. VENIA can never be left without an owner: removing or demoting the last
--    owner of a company is refused.
-- 4. venia_in_tenant(t): is the signed-in person part of this company (and not
--    paused)? New checks name the company with it.
-- 5. venia_members gets a tenant_id column ('main' for every row today).
-- 6. venia_personal: one private record per person, per company, per module.
--    Only that person can read or write their own rows; owners included, there
--    is no way round it. No delete policy. Brainstorm moves its personal part
--    here in build 2.
--
-- Revert: /mnt/project-files/venia-os-backups/2026-12-12-before-foundations.sql

-- 1 ─────────────────────────────────────────────────────────────────────────
create or replace function public.venia_is_founder()
  returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'email', '') <> '' and exists (
    select 1 from public.venia_tenant_members m
     where m.tenant_id = 'main'
       and m.role in ('owner', 'admin')
       and lower(m.email) = lower(auth.jwt() ->> 'email')
  )
$$;

-- 2 ─────────────────────────────────────────────────────────────────────────
alter policy venia_authed on public.venia_styles
  using ((select public.venia_is_founder())) with check ((select public.venia_is_founder()));
alter policy venia_authed on public.venia_materials
  using ((select public.venia_is_founder())) with check ((select public.venia_is_founder()));
alter policy venia_authed on public.venia_vendors
  using ((select public.venia_is_founder())) with check ((select public.venia_is_founder()));
alter policy venia_authed on public.venia_bom
  using ((select public.venia_is_founder())) with check ((select public.venia_is_founder()));
alter policy venia_authed on public.venia_pom
  using ((select public.venia_is_founder())) with check ((select public.venia_is_founder()));
alter policy venia_authed on public.venia_workspace
  using ((select public.venia_is_founder())) with check ((select public.venia_is_founder()));
alter policy venia_authed on public.venia_shares
  using ((select public.venia_is_founder())) with check ((select public.venia_is_founder()));
alter policy venia_daily_digest_founders on public.venia_daily_digest
  using ((select public.venia_is_founder())) with check ((select public.venia_is_founder()));
alter policy venia_agent_jobs_auth on public.venia_agent_jobs
  using ((select public.venia_is_founder())) with check ((select public.venia_is_founder()));
alter policy venia_push_subs_auth on public.venia_push_subs
  using ((select public.venia_is_founder())) with check ((select public.venia_is_founder()));

alter policy venia_photos_insert on storage.objects
  with check (bucket_id = 'venia-photos' and (select public.venia_is_founder()));
alter policy venia_photos_update on storage.objects
  using (bucket_id = 'venia-photos' and (select public.venia_is_founder()))
  with check (bucket_id = 'venia-photos' and (select public.venia_is_founder()));
alter policy venia_photos_delete on storage.objects
  using (bucket_id = 'venia-photos' and (select public.venia_is_founder()));
alter policy venia_receipts_insert on storage.objects
  with check (bucket_id = 'venia-receipts' and (select public.venia_is_founder()));
alter policy venia_receipts_read on storage.objects
  using (bucket_id = 'venia-receipts' and (select public.venia_is_founder()));
alter policy venia_receipts_delete on storage.objects
  using (bucket_id = 'venia-receipts' and (select public.venia_is_founder()));

create or replace function public.venia_boards_people()
  returns table(email text) language sql stable security definer set search_path = '' as $$
  select distinct lower(e) from (
    select m.email as e from public.venia_members m where m.module = 'brainstorm'
    union all
    select t.email from public.venia_tenant_members t where t.tenant_id = 'main'
  ) s
  where public.venia_boards_can('read')
$$;

create or replace function public.venia_signup_guard()
  returns trigger language plpgsql security definer set search_path = 'public' as $$
begin
  if not exists (
       select 1 from public.venia_tenant_members t where lower(t.email) = lower(new.email)
     )
     and not exists (
       select 1 from public.venia_members m where lower(m.email) = lower(new.email)
     )
  then
    raise exception 'Signups are restricted to VENIA team members — grant the module first in Settings → Team & Access';
  end if;
  if new.email_confirmed_at is null then
    new.email_confirmed_at := now();
  end if;
  return new;
end;
$$;

create or replace function public.venia_reset_founder_password(target_email text, new_password text)
  returns text language plpgsql security definer set search_path = '' as $$
declare
  caller text := lower(coalesce(auth.jwt() ->> 'email', ''));
  target text := lower(btrim(coalesce(target_email, '')));
  uid uuid;
begin
  if caller = '' or not public.venia_is_founder() then
    raise exception 'Only a signed-in VENIA founder can reset a password';
  end if;
  if not exists (
       select 1 from public.venia_tenant_members m
        where m.tenant_id = 'main' and m.role in ('owner', 'admin') and lower(m.email) = target
     ) then
    raise exception 'That is not a VENIA account';
  end if;
  -- Deliberately stricter than the sign-in screen's 6: this one is typed by
  -- someone else and travels by voice or message before it is used.
  if new_password is null or length(new_password) < 8 then
    raise exception 'Password must be at least 8 characters';
  end if;

  select u.id into uid
    from auth.users u
   where lower(u.email) = target and u.deleted_at is null;
  if uid is null then
    raise exception 'No such VENIA account';
  end if;

  -- bcrypt at cost 10 — the format GoTrue already stores ($2a$10$, 60 chars).
  update auth.users
     set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 10)),
         updated_at = now()
   where id = uid;

  -- A password change must end the sessions that were opened with the old one,
  -- or a device that still holds a refresh token keeps the access it just lost.
  update auth.refresh_tokens
     set revoked = true
   where user_id = uid::text and revoked = false;

  return target;
end;
$$;

-- 3 ─────────────────────────────────────────────────────────────────────────
create or replace function public.venia_keep_an_owner()
  returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role is distinct from 'owner' or new.tenant_id is distinct from old.tenant_id)
     and not exists (
       select 1 from public.venia_tenant_members m
        where m.tenant_id = old.tenant_id and m.role = 'owner'
          and lower(m.email) <> lower(old.email)
     )
  then
    raise exception 'A company needs at least one owner. Make someone else an owner first.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists venia_keep_an_owner on public.venia_tenant_members;
create trigger venia_keep_an_owner
  before update or delete on public.venia_tenant_members
  for each row execute function public.venia_keep_an_owner();

-- 4 ─────────────────────────────────────────────────────────────────────────
create or replace function public.venia_in_tenant(t text)
  returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'email', '') <> ''
     and not public.venia_is_paused()
     and (
       exists (select 1 from public.venia_tenant_members m
                where m.tenant_id = t and lower(m.email) = lower(auth.jwt() ->> 'email'))
       or (t = 'main' and exists (select 1 from public.venia_members r
                                   where lower(r.email) = lower(auth.jwt() ->> 'email')))
     )
$$;
revoke all on function public.venia_in_tenant(text) from public, anon;
grant execute on function public.venia_in_tenant(text) to authenticated;

-- 5 ─────────────────────────────────────────────────────────────────────────
alter table public.venia_members add column if not exists tenant_id text not null default 'main';
create index if not exists venia_members_tenant_idx on public.venia_members (tenant_id, email);

-- 6 ─────────────────────────────────────────────────────────────────────────
create table if not exists public.venia_personal (
  workspace_id  text not null default 'main',
  email         text not null check (email = lower(email) and email <> ''),
  module        text not null,
  data          jsonb not null default '{}'::jsonb,
  rev           bigint not null default 0,
  updated_at    timestamptz not null default now(),
  primary key (workspace_id, email, module)
);

alter table public.venia_personal enable row level security;

drop policy if exists venia_personal_read on public.venia_personal;
create policy venia_personal_read on public.venia_personal for select to authenticated
  using (email = lower(coalesce(auth.jwt() ->> 'email', '')) and public.venia_in_tenant(workspace_id));

drop policy if exists venia_personal_add on public.venia_personal;
create policy venia_personal_add on public.venia_personal for insert to authenticated
  with check (email = lower(coalesce(auth.jwt() ->> 'email', '')) and public.venia_in_tenant(workspace_id));

drop policy if exists venia_personal_set on public.venia_personal;
create policy venia_personal_set on public.venia_personal for update to authenticated
  using (email = lower(coalesce(auth.jwt() ->> 'email', '')) and public.venia_in_tenant(workspace_id))
  with check (email = lower(coalesce(auth.jwt() ->> 'email', '')) and public.venia_in_tenant(workspace_id));
