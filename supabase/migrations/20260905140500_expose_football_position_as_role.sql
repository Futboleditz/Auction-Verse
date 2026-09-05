alter table public.football_players
add column if not exists role text generated always as (position) stored;

comment on column public.football_players.role is 'UI compatibility alias for football player position; generated from position.';
