-- TEST ONLY: minimal contracts for the pre-existing production schema.
-- Scoring/snapshot functions and the H2H migration are loaded verbatim by the
-- runner. No network connection, production credentials, or production writes.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
grant usage on schema auth to authenticated;
create schema cron;
-- PGlite cannot start pg_cron. Record the actual registration; tests invoke the
-- real worker themselves. This stub is confined to this disposable test DB.
create table cron.job (jobname text primary key, schedule text, command text);
create function cron.schedule(text, text, text) returns bigint language sql as $$
  insert into cron.job values ($1,$2,$3)
  on conflict (jobname) do update set schedule=$2,command=$3 returning 1::bigint;
$$;
create type public.football_scoring_ruleset as enum ('CLASSIC_FPL','AUCTIONROOM_CUSTOM');
create type public.squad_role as enum ('NONE','CAPTAIN','VICE_CAPTAIN');
create table public.profiles (id uuid primary key);
create table public.leagues (
  id uuid primary key default gen_random_uuid(), commissioner_id uuid,
  name text, invite_code text, sport text default 'FOOTBALL',
  status text default 'UPCOMING', football_competition_id uuid,
  scoring_start_at timestamptz, scoring_roster_type text default 'TOP_11',
  football_scoring_ruleset public.football_scoring_ruleset default 'CLASSIC_FPL',
  max_squad_size integer default 12, max_teams integer default 10
);
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  league_id uuid references public.leagues on delete cascade,
  manager_id uuid, team_name text, created_at timestamptz default now(),
  budget numeric, remaining_budget numeric, remaining_waiver_budget numeric
);
create table public.football_matches (
  id uuid primary key default gen_random_uuid(), competition_id uuid,
  gameweek integer, status text, match_date timestamptz,
  live_data_last_synced_at timestamptz
);
create table public.football_players (id uuid primary key, position text);
create table public.squad_members (
  league_id uuid references public.leagues on delete cascade,
  team_id uuid references public.teams on delete cascade,
  player_id uuid references public.football_players,
  is_active_lineup boolean default false,
  leadership_role public.squad_role default 'NONE', acquired_price numeric,
  primary key (league_id, team_id, player_id)
);
create table public.football_match_stats (
  id uuid primary key default gen_random_uuid(),
  match_id uuid references public.football_matches on delete cascade,
  player_id uuid references public.football_players,
  minutes_played integer default 90, goals integer default 0, assists integer default 0,
  clean_sheet boolean default false, saves integer default 0,
  penalty_saves integer default 0, penalty_misses integer default 0,
  yellow_cards integer default 0, red_cards integer default 0,
  own_goals integer default 0, defensive_actions integer default 0,
  recoveries integer default 0, conceded_goals integer default 0,
  raw_pitch_data jsonb, raw_sofascore_data jsonb,
  ground_duels_won integer default 0, aerial_duels_won integer default 0,
  shots_on_target integer default 0, shots_off_target integer default 0,
  big_chances_created integer default 0, key_passes integer default 0,
  successful_dribbles integer default 0, accurate_crosses integer default 0,
  accurate_long_balls integer default 0, hit_woodwork integer default 0,
  fouls_drawn integer default 0, accurate_passes integer default 0,
  passing_accuracy_percent numeric default 0, possession_lost integer default 0,
  dispossessed integer default 0, ground_duels_lost integer default 0,
  aerial_duels_lost integer default 0, offside integer default 0,
  big_chances_missed integer default 0, fouls_committed integer default 0,
  penalty_conceded integer default 0,
  unique (match_id, player_id)
);
create table public.football_fantasy_points (
  match_id uuid references public.football_matches on delete cascade,
  player_id uuid references public.football_players,
  league_id uuid references public.leagues on delete cascade,
  team_id uuid references public.teams on delete cascade,
  leadership_role_snapshot text, multiplier_snapshot double precision,
  auctionroom_custom_base_pts double precision, base_points double precision,
  credited_points double precision, ruleset text, updated_at timestamptz default now(),
  unique (match_id, player_id, league_id)
);
grant select on public.leagues, public.teams to authenticated;
