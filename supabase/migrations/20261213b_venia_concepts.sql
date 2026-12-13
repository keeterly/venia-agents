-- Build 907: Concepts. The story a brand is telling right now (a collection,
-- a campaign, an event, a one-off idea), kept in Brand and, from later builds,
-- linked to the work that tells it.
--
-- Additive only: one new table, nothing existing changes. Run once, at merge.
--
-- Who sees what:
--   - a Draft only the person who made it;
--   - an Active or Archived concept everyone with access to the workspace.
-- Who changes what: anyone who can edit Brand (the same test as the Brand
-- row, venia_module_data_brand_edit, plus founders). A Draft only its maker.
-- There is no delete: Discard marks a draft 'discarded' and hides it, so a
-- tap never loses a concept for good.
create table if not exists public.venia_concepts (
  id            text primary key,
  workspace_id  text not null default 'main',
  name          text not null default 'Untitled concept',
  line          text not null default '',
  story         text not null default '',
  kind          text not null default 'other' check (kind in ('collection','campaign','event','other')),
  status        text not null default 'draft' check (status in ('draft','active','archived','discarded')),
  palette       jsonb not null default '[]'::jsonb,   -- ["#1a1a1a", ...]
  images        jsonb not null default '[]'::jsonb,   -- [{path, from}] in the venia-brand bucket (Build 908)
  answers       jsonb not null default '{}'::jsonb,   -- the three questions, as answered
  board_id      text,                                 -- the board it was made from (Build 908)
  board_title   text,
  board_seen_at timestamptz,
  sources       jsonb not null default '{}'::jsonb,   -- which board items each line came from (Build 908)
  uses          jsonb not null default '[]'::jsonb,   -- [{mod, id, t, lead}] what it is linked to (Build 909)
  created_by    text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  created_at    timestamptz not null default now(),
  updated_by    text,
  updated_at    timestamptz not null default now(),
  kept_at       timestamptz,
  archived_at   timestamptz,
  rev           bigint not null default 0
);
create index if not exists venia_concepts_ws_idx on public.venia_concepts (workspace_id, status, updated_at desc);

alter table public.venia_concepts enable row level security;

create or replace function public.venia_concepts_writer() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(venia_is_founder(), false)
      or venia_module_role('growth')  = any (array['owner','editor'])
      or venia_module_role('product') = any (array['owner','editor'])
      or venia_module_role('money')   = any (array['owner','editor']);
$$;

drop policy if exists venia_concepts_read on public.venia_concepts;
create policy venia_concepts_read on public.venia_concepts for select to authenticated
  using (workspace_id = 'main' and (select venia_has_access())
         and (status in ('active','archived') or created_by = lower(coalesce(auth.jwt() ->> 'email', ''))));

drop policy if exists venia_concepts_insert on public.venia_concepts;
create policy venia_concepts_insert on public.venia_concepts for insert to authenticated
  with check (workspace_id = 'main' and (select venia_concepts_writer())
              and created_by = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists venia_concepts_update on public.venia_concepts;
create policy venia_concepts_update on public.venia_concepts for update to authenticated
  using (workspace_id = 'main' and (select venia_concepts_writer())
         and (status in ('active','archived') or created_by = lower(coalesce(auth.jwt() ->> 'email', ''))))
  with check (workspace_id = 'main' and (select venia_concepts_writer()));
