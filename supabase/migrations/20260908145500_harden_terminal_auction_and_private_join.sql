-- Keep auction state terminal once a league becomes SEASON_ACTIVE/COMPLETED.
create or replace function public.normalize_terminal_auction_state(p_league_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('auctionverse.server_context','1',true);

  update public.auction_player_queue
  set status = 'SKIPPED', updated_at = now()
  where league_id = p_league_id
    and status in ('PENDING','ACTIVE');

  update public.auction_sessions
  set current_player_id = null,
      current_bid = 0,
      highest_bidder_team_id = null,
      timer_expires_at = null,
      is_paused = true,
      player_status = 'UNSOLD',
      updated_at = now()
  where league_id = p_league_id
    and (
      current_player_id is not null
      or coalesce(current_bid,0) <> 0
      or highest_bidder_team_id is not null
      or timer_expires_at is not null
      or coalesce(is_paused,false) = false
      or player_status is distinct from 'UNSOLD'::player_auction_status
    );

  perform set_config('auctionverse.server_context','0',true);
end;
$$;

revoke all on function public.normalize_terminal_auction_state(uuid) from public;

create or replace function public.on_league_terminal_auction_cleanup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('SEASON_ACTIVE','COMPLETED')
     and old.status is distinct from new.status then
    perform public.normalize_terminal_auction_state(new.id);
  end if;
  return new;
end;
$$;

revoke all on function public.on_league_terminal_auction_cleanup() from public;

drop trigger if exists trg_cleanup_auction_on_terminal_league on public.leagues;
create trigger trg_cleanup_auction_on_terminal_league
after update of status on public.leagues
for each row
execute function public.on_league_terminal_auction_cleanup();

create or replace function public.guard_terminal_auction_session_state()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status league_status;
begin
  select status into v_status from public.leagues where id = new.league_id;
  if v_status in ('SEASON_ACTIVE','COMPLETED') then
    new.current_player_id := null;
    new.current_bid := 0;
    new.highest_bidder_team_id := null;
    new.timer_expires_at := null;
    new.is_paused := true;
    new.player_status := 'UNSOLD';
    new.updated_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.guard_terminal_auction_session_state() from public;

drop trigger if exists trg_guard_terminal_auction_session_state on public.auction_sessions;
create trigger trg_guard_terminal_auction_session_state
before insert or update on public.auction_sessions
for each row
execute function public.guard_terminal_auction_session_state();

create or replace function public.guard_terminal_auction_queue_state()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status league_status;
begin
  select status into v_status from public.leagues where id = new.league_id;
  if v_status in ('SEASON_ACTIVE','COMPLETED')
     and new.status in ('PENDING','ACTIVE') then
    new.status := 'SKIPPED';
    new.updated_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.guard_terminal_auction_queue_state() from public;

drop trigger if exists trg_guard_terminal_auction_queue_state on public.auction_player_queue;
create trigger trg_guard_terminal_auction_queue_state
before insert or update on public.auction_player_queue
for each row
execute function public.guard_terminal_auction_queue_state();

do $$
declare r record;
begin
  for r in select id from public.leagues where status in ('SEASON_ACTIVE','COMPLETED') loop
    perform public.normalize_terminal_auction_state(r.id);
  end loop;
end $$;

-- Exact invite-code lookup for authenticated users. This replaces broad direct
-- league/team reads during the pre-membership join flow.
create or replace function public.lookup_private_league_by_invite_code(p_invite_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_league public.leagues%rowtype;
  v_team public.teams%rowtype;
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_league
  from public.leagues
  where upper(invite_code) = upper(trim(coalesce(p_invite_code,'')))
  limit 1;

  if not found then
    return null;
  end if;

  select count(*) into v_count
  from public.teams
  where league_id = v_league.id;

  select * into v_team
  from public.teams
  where league_id = v_league.id
    and manager_id = auth.uid()
  limit 1;

  return jsonb_build_object(
    'league', to_jsonb(v_league),
    'joined_teams_count', v_count,
    'existing_team', case when v_team.id is null then null else to_jsonb(v_team) end
  );
end;
$$;

revoke all on function public.lookup_private_league_by_invite_code(text) from public;
grant execute on function public.lookup_private_league_by_invite_code(text) to authenticated;

create or replace function public.join_private_league(
  p_invite_code text,
  p_team_name text,
  p_team_logo_url text default null
)
returns public.teams
language plpgsql
security definer
set search_path = public
as $$
declare
  v_league public.leagues%rowtype;
  v_existing public.teams%rowtype;
  v_team public.teams%rowtype;
  v_count integer;
  v_name text := trim(coalesce(p_team_name,''));
begin
  if auth.uid() is null then
    raise exception 'You must be logged in to create a team.';
  end if;

  if length(v_name) < 2 or length(v_name) > 30 then
    raise exception 'Team name must be between 2 and 30 characters.';
  end if;

  select * into v_league
  from public.leagues
  where upper(invite_code) = upper(trim(coalesce(p_invite_code,'')))
  for update;

  if not found then
    raise exception 'Invalid invite code.';
  end if;

  if v_league.status = 'COMPLETED' then
    raise exception 'Cannot join a league that has already completed.';
  end if;

  select * into v_existing
  from public.teams
  where league_id = v_league.id
    and manager_id = auth.uid()
  limit 1;

  if found then
    raise exception 'You already have a team ("%") in this league.', v_existing.team_name;
  end if;

  select count(*) into v_count
  from public.teams
  where league_id = v_league.id;

  if v_count >= v_league.max_teams then
    raise exception 'This league has reached its maximum capacity of % teams.', v_league.max_teams;
  end if;

  if exists (
    select 1 from public.teams
    where league_id = v_league.id
      and lower(trim(team_name)) = lower(v_name)
  ) then
    raise exception 'A team with this name already exists in this league. Please choose a unique name.';
  end if;

  insert into public.teams(
    league_id, manager_id, team_name, team_logo_url,
    budget, remaining_budget, remaining_waiver_budget,
    players_count, all_slots_filled, leadership_completed
  ) values (
    v_league.id, auth.uid(), v_name, nullif(trim(coalesce(p_team_logo_url,'')),''),
    coalesce(v_league.total_budget_per_team,100),
    coalesce(v_league.total_budget_per_team,100),
    coalesce(v_league.default_waiver_budget,100),
    0, false, false
  ) returning * into v_team;

  return v_team;
exception
  when unique_violation then
    if exists (select 1 from public.teams where league_id=v_league.id and manager_id=auth.uid()) then
      raise exception 'You already have a team in this league.';
    end if;
    raise exception 'A team with this name already exists in this league. Please choose a unique name.';
end;
$$;

revoke all on function public.join_private_league(text,text,text) from public;
grant execute on function public.join_private_league(text,text,text) to authenticated;

-- Do not create selection snapshots for fixtures before scoring starts.
create or replace function public.ensure_football_team_match_selection_snapshot(
  p_match_id uuid,
  p_league_id uuid,
  p_team_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_count integer := 0;
  v_scoring_start timestamptz;
  v_match_date timestamptz;
begin
  select scoring_start_at into v_scoring_start
  from public.leagues
  where id = p_league_id;

  select match_date into v_match_date
  from public.football_matches
  where id = p_match_id;

  if v_scoring_start is not null
     and v_match_date is not null
     and v_match_date < v_scoring_start then
    return 0;
  end if;

  if exists (
    select 1 from public.football_team_match_selection_snapshots
    where match_id=p_match_id and league_id=p_league_id and team_id=p_team_id
  ) then
    return 0;
  end if;

  insert into public.football_team_match_selection_snapshots(
    match_id, league_id, team_id, player_id, is_active_lineup,
    leadership_role, multiplier_snapshot, captured_at
  )
  select
    p_match_id, p_league_id, p_team_id, sm.player_id,
    coalesce(sm.is_active_lineup,false),
    coalesce(sm.leadership_role::text,'NONE'),
    public.football_leadership_multiplier(coalesce(sm.leadership_role::text,'NONE')),
    now()
  from public.squad_members sm
  where sm.league_id=p_league_id and sm.team_id=p_team_id
  on conflict do nothing;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

delete from public.football_team_match_selection_snapshots s
using public.leagues l, public.football_matches m
where s.league_id = l.id
  and s.match_id = m.id
  and l.scoring_start_at is not null
  and m.match_date < l.scoring_start_at
  and not exists (
    select 1 from public.football_fantasy_points fp
    where fp.league_id=s.league_id
      and fp.team_id=s.team_id
      and fp.match_id=s.match_id
      and fp.player_id=s.player_id
  );