-- Build 922: Social Insights.
-- Additive only: one new column, one new table. Nothing existing changes.
--
-- venia_instagram.scopes: what Instagram granted at the last connect, so the
-- daily keepalive takes an insights snapshot only for a connection that may
-- read statistics. Old rows read '' (basic only) until the next reconnect.
alter table public.venia_instagram add column if not exists scopes text not null default '';

-- One row a day of what the Insights page showed: reach, followers, when
-- followers are online, audience and each recent post's numbers. Instagram
-- keeps account statistics for 90 days; this keeps them for as long as the
-- workspace wants a trend line. Written and read only by the instagram edge
-- function (service role): RLS on and no policies, exactly like
-- venia_instagram, so no browser can read or write it directly.
create table if not exists public.venia_instagram_insights (
  day         date primary key,
  ig_user_id  text not null default '',
  fetched_at  timestamptz not null default now(),
  data        jsonb not null default '{}'::jsonb
);
alter table public.venia_instagram_insights enable row level security;
