-- Builds 965-966: AI render in Boards. ADDITIVE ONLY: two new tables and
-- three new functions. No existing table, policy or function changes.
--
-- venia_board_renders     one row per picture asked for: who, which board,
--                         which model, what it cost. Written only by the
--                         board-render edge function (service role); anyone
--                         who can read Boards can read it, for the monthly line.
-- venia_board_render_cap  the monthly spending limit per workspace (no row =
--                         $20). Changed only through venia_board_render_set_cap,
--                         by a founder or a Boards owner.

create table if not exists public.venia_board_renders (
  id           uuid primary key default gen_random_uuid(),
  workspace_id text not null default 'main',
  board_id     text not null,
  actor        text not null,
  model        text not null,
  size         text not null default '2K',
  images       int  not null default 0,
  cost_usd     numeric(8,4) not null default 0,
  ok           boolean not null default false,
  note         text,
  created_at   timestamptz not null default now()
);
create index if not exists venia_board_renders_ws_created on public.venia_board_renders(workspace_id, created_at desc);
alter table public.venia_board_renders enable row level security;
revoke all on public.venia_board_renders from public, anon, authenticated;
grant select on public.venia_board_renders to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'venia_board_renders' and policyname = 'venia_board_renders_read') then
    create policy venia_board_renders_read on public.venia_board_renders for select to authenticated using (public.venia_boards_can('read'));
  end if;
end $$;

create table if not exists public.venia_board_render_cap (
  workspace_id text primary key,
  cap_usd      numeric(8,2) not null check (cap_usd >= 0 and cap_usd <= 500),
  updated_by   text,
  updated_at   timestamptz not null default now()
);
alter table public.venia_board_render_cap enable row level security;
revoke all on public.venia_board_render_cap from public, anon, authenticated;
grant select on public.venia_board_render_cap to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'venia_board_render_cap' and policyname = 'venia_board_render_cap_read') then
    create policy venia_board_render_cap_read on public.venia_board_render_cap for select to authenticated using (public.venia_boards_can('read'));
  end if;
end $$;

-- This month (Los Angeles time): how many pictures, what they cost, the limit,
-- and whether the caller may change the limit.
create or replace function public.venia_board_render_month()
  returns json language sql stable security definer set search_path = '' as $$
  select case when not public.venia_boards_can('read') then null else json_build_object(
    'count', (select coalesce(sum(r.images), 0) from public.venia_board_renders r
               where r.workspace_id = 'main' and r.ok
                 and r.created_at >= (date_trunc('month', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles')),
    'spent', (select coalesce(sum(r.cost_usd), 0) from public.venia_board_renders r
               where r.workspace_id = 'main'
                 and r.created_at >= (date_trunc('month', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles')),
    'cap', coalesce((select c.cap_usd from public.venia_board_render_cap c where c.workspace_id = 'main'), 20),
    'can_change', public.venia_is_founder() or public.venia_module_role('boards') = 'owner'
  ) end
$$;
revoke all on function public.venia_board_render_month() from public, anon;
grant execute on function public.venia_board_render_month() to authenticated;

create or replace function public.venia_board_render_set_cap(n numeric)
  returns numeric language plpgsql security definer set search_path = '' as $$
begin
  if not (public.venia_is_founder() or public.venia_module_role('boards') = 'owner') then
    raise exception 'Only an owner can change the render limit';
  end if;
  if n is null or n < 0 or n > 500 then raise exception 'The limit must be between $0 and $500'; end if;
  insert into public.venia_board_render_cap (workspace_id, cap_usd, updated_by, updated_at)
  values ('main', round(n, 2), lower(coalesce(auth.jwt() ->> 'email', '')), now())
  on conflict (workspace_id) do update set cap_usd = excluded.cap_usd, updated_by = excluded.updated_by, updated_at = now();
  return round(n, 2);
end $$;
revoke all on function public.venia_board_render_set_cap(numeric) from public, anon;
grant execute on function public.venia_board_render_set_cap(numeric) to authenticated;
