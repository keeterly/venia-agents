-- Builds 968-969: coreOS keys. ADDITIVE ONLY: two new tables and six new
-- functions. No existing table, policy or function changes.
--
-- A platform key (the Gemini key for Boards' Render) is typed once by the
-- platform owner into a secure field in Settings > Connections > coreOS keys.
-- It goes straight into Supabase Vault (encrypted at rest). After that only
-- its last four characters, who set it and when, and the last test result can
-- be read; the key itself can be read back only by the server (service role),
-- never by a browser, a member or the platform owner.
--
-- Two public settings (the Google Cloud OAuth client ID and the Picker key)
-- are kept here as plain values, because they are public by design: the
-- browser needs them to start Google sign-in. Every member can read them, so
-- a new brand never pastes them.
--
-- venia_platform_admins   who may set coreOS keys. With no rows, the
--                         workspace's owners and admins may (venia_is_founder).
-- venia_platform_keys     one row per key: where it is, last four, set by/at,
--                         last test. No secret is ever stored in this table.

create table if not exists public.venia_platform_admins (
  email     text primary key,
  added_by  text,
  added_at  timestamptz not null default now()
);
alter table public.venia_platform_admins enable row level security;
revoke all on public.venia_platform_admins from public, anon, authenticated;

create table if not exists public.venia_platform_keys (
  name         text primary key,
  secret_id    uuid,
  public_value text,
  last4        text,
  set_by       text,
  set_at       timestamptz,
  tested_at    timestamptz,
  test_ok      boolean,
  test_note    text
);
alter table public.venia_platform_keys enable row level security;
revoke all on public.venia_platform_keys from public, anon, authenticated;

-- May the caller set coreOS keys?
create or replace function public.venia_is_platform_admin()
  returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'email', '') <> '' and (
    exists (select 1 from public.venia_platform_admins a where a.email = lower(auth.jwt() ->> 'email'))
    or (not exists (select 1 from public.venia_platform_admins) and public.venia_is_founder())
  )
$$;
revoke all on function public.venia_is_platform_admin() from public, anon;
grant execute on function public.venia_is_platform_admin() to authenticated;

-- What is set. Members see which keys are set and the public values; the
-- platform owner also sees last four, who and when, and the last test.
create or replace function public.venia_platform_key_status()
  returns json language sql stable security definer set search_path = '' as $$
  with me as (select public.venia_is_platform_admin() as admin)
  select case when not public.venia_has_access() then null else json_build_object(
    'admin', (select admin from me),
    'keys', coalesce((select json_object_agg(k.name, case when (select admin from me) then json_build_object(
              'set', k.secret_id is not null or k.public_value is not null,
              'last4', k.last4, 'set_by', k.set_by, 'set_at', k.set_at,
              'tested_at', k.tested_at, 'test_ok', k.test_ok, 'test_note', k.test_note)
            else json_build_object('set', k.secret_id is not null or k.public_value is not null) end)
            from public.venia_platform_keys k), '{}'::json),
    'public', coalesce((select json_object_agg(k.name, k.public_value) from public.venia_platform_keys k
            where k.public_value is not null), '{}'::json)
  ) end
$$;
revoke all on function public.venia_platform_key_status() from public, anon;
grant execute on function public.venia_platform_key_status() to authenticated;

-- Set (or replace) one key. Platform owner only. Private keys go to Vault.
create or replace function public.venia_platform_key_set(n text, v text)
  returns json language plpgsql security definer set search_path = '' as $$
declare
  priv constant text[] := array['gemini'];
  pub  constant text[] := array['google_client_id', 'google_picker_key'];
  sid uuid;
  who text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if not public.venia_is_platform_admin() then raise exception 'Only the coreOS owner can set this key'; end if;
  n := lower(btrim(coalesce(n, '')));
  v := btrim(coalesce(v, ''));
  if not (n = any(priv) or n = any(pub)) then raise exception 'Unknown key'; end if;
  if length(v) < 8 or length(v) > 400 or v ~ '\s' then raise exception 'That doesn''t look like a key. Check it and try again.'; end if;
  if n = 'gemini' and v !~ '^[A-Za-z0-9_-]+$' then raise exception 'That doesn''t look like a Gemini key. Check it and try again.'; end if;
  if n = 'google_client_id' and v !~ '\.apps\.googleusercontent\.com$' then raise exception 'A Client ID ends in .apps.googleusercontent.com'; end if;
  if n = 'google_picker_key' and v !~ '^AIza[A-Za-z0-9_-]+$' then raise exception 'A Picker key starts with AIza'; end if;

  if n = any(priv) then
    select s.id into sid from vault.secrets s where s.name = 'coreos_' || n;
    if sid is null then
      sid := vault.create_secret(v, 'coreos_' || n, 'coreOS key: ' || n);
    else
      perform vault.update_secret(sid, v);
    end if;
    insert into public.venia_platform_keys (name, secret_id, public_value, last4, set_by, set_at, tested_at, test_ok, test_note)
    values (n, sid, null, right(v, 4), who, now(), null, null, null)
    on conflict (name) do update set secret_id = excluded.secret_id, last4 = excluded.last4, set_by = excluded.set_by,
      set_at = now(), tested_at = null, test_ok = null, test_note = null;
  else
    insert into public.venia_platform_keys (name, secret_id, public_value, last4, set_by, set_at)
    values (n, null, v, right(v, 4), who, now())
    on conflict (name) do update set public_value = excluded.public_value, last4 = excluded.last4,
      set_by = excluded.set_by, set_at = now();
  end if;
  return public.venia_platform_key_status();
end $$;
revoke all on function public.venia_platform_key_set(text, text) from public, anon;
grant execute on function public.venia_platform_key_set(text, text) to authenticated;

-- The key itself, for the server only (edge functions with the service role).
create or replace function public.venia_platform_key_get(n text)
  returns text language sql stable security definer set search_path = '' as $$
  select d.decrypted_secret from vault.decrypted_secrets d where d.name = 'coreos_' || lower(btrim(coalesce(n, ''))) limit 1
$$;
revoke all on function public.venia_platform_key_get(text) from public, anon, authenticated;
grant execute on function public.venia_platform_key_get(text) to service_role;

-- The last test of a key, written by the platform-keys edge function.
create or replace function public.venia_platform_key_tested(n text, ok boolean, note text)
  returns void language sql security definer set search_path = '' as $$
  update public.venia_platform_keys set tested_at = now(), test_ok = ok, test_note = left(coalesce(note, ''), 200)
   where name = lower(btrim(coalesce(n, '')))
$$;
revoke all on function public.venia_platform_key_tested(text, boolean, text) from public, anon, authenticated;
grant execute on function public.venia_platform_key_tested(text, boolean, text) to service_role;
