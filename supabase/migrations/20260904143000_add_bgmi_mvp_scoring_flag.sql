alter table public.bgmi_player_stats
  add column if not exists is_mvp boolean not null default false;

comment on column public.bgmi_player_stats.is_mvp is
  'True only when the player is verified as match/map MVP. Adds the Auction Verse BGMI MVP bonus.';
