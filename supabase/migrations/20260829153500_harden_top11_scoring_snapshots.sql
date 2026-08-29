-- Harden football TOP_11 scoring so the selected XI and C/VC are frozen per fixture.
-- This prevents later squad/leadership changes or league recalculations from rewriting
-- already-scored match selections.

alter type public.football_scoring_ruleset add value if not exists 'CLASSIC_FPL';

create table if not exists public.football_team_match_selection_snapshots (
  match_id uuid not null references public.football_matches(id) on delete cascade,
  league_id uuid not null references public.leagues(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  player_id uuid not null references public.football_players(id) on delete cascade,
  is_active_lineup boolean not null default false,
  leadership_role text not null default 'NONE',
  multiplier_snapshot double precision not null default 1,
  captured_at timestamptz not null default now(),
  primary key (match_id, league_id, team_id, player_id)
);

create index if not exists football_team_match_selection_snapshots_lookup_idx
  on public.football_team_match_selection_snapshots (league_id, team_id, match_id);

alter table public.football_team_match_selection_snapshots enable row level security;

drop policy if exists "authenticated can read football selection snapshots" on public.football_team_match_selection_snapshots;
create policy "authenticated can read football selection snapshots"
  on public.football_team_match_selection_snapshots
  for select to authenticated
  using (true);

create or replace function public.ensure_football_team_match_selection_snapshot(
  p_match_id uuid,
  p_league_id uuid,
  p_team_id uuid
) returns integer
language plpgsql
security definer
set search_path='public'
as $$
declare
  inserted_count integer := 0;
begin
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

create or replace function public.recalculate_football_fantasy_points_for_match(p_match_id uuid)
returns integer
language plpgsql
security definer
set search_path='public'
as $$
declare
  affected integer:=0;
  r record;
  x record;
  v_points double precision;
  v_defensive_actions integer;
begin
  for x in
    select t.id as team_id, l.id as league_id
    from public.football_matches fm
    join public.leagues l
      on l.football_competition_id=fm.competition_id
     and l.sport::text='FOOTBALL'
     and l.status::text='SEASON_ACTIVE'
     and l.scoring_start_at is not null
     and fm.match_date>=l.scoring_start_at
    join public.teams t on t.league_id=l.id
    where fm.id=p_match_id
      and public.football_team_selection_ready(t.id)
  loop
    perform public.ensure_football_team_match_selection_snapshot(p_match_id,x.league_id,x.team_id);
  end loop;

  for r in
    select fms.id stat_id,
      l.id league_id,
      l.football_scoring_ruleset::text ruleset,
      l.scoring_roster_type::text roster_type,
      fm.match_date,
      snap.team_id,
      snap.player_id,
      snap.is_active_lineup,
      snap.leadership_role,
      snap.multiplier_snapshot,
      fp.position,
      fms.minutes_played,fms.goals,fms.assists,fms.clean_sheet,fms.saves,fms.penalty_saves,fms.penalty_misses,
      fms.yellow_cards,fms.red_cards,fms.own_goals,fms.defensive_actions,fms.recoveries,fms.conceded_goals,
      fms.raw_pitch_data,fms.raw_sofascore_data
    from public.football_match_stats fms
    join public.football_matches fm on fm.id=fms.match_id
    join public.football_players fp on fp.id=fms.player_id
    join public.leagues l on l.football_competition_id=fm.competition_id and l.sport::text='FOOTBALL'
    join public.football_team_match_selection_snapshots snap
      on snap.match_id=fm.id
     and snap.league_id=l.id
     and snap.player_id=fms.player_id
    where fms.match_id=p_match_id
      and l.status::text='SEASON_ACTIVE'
      and l.scoring_start_at is not null
      and fm.match_date>=l.scoring_start_at
  loop
    if r.roster_type='TOP_11' and not coalesce(r.is_active_lineup,false) then
      continue;
    end if;

    if r.ruleset='AUCTIONROOM_CUSTOM' then
      v_points:=public.calculate_auctionroom_custom_points(r.stat_id)::double precision;
    else
      v_defensive_actions:=greatest(
        coalesce(r.defensive_actions,0),
        coalesce((coalesce(r.raw_pitch_data,r.raw_sofascore_data,'{}'::jsonb)->>'totalClearance')::int,0)
        +coalesce((coalesce(r.raw_pitch_data,r.raw_sofascore_data,'{}'::jsonb)->>'blockedScoringAttempt')::int,0)
        +coalesce((coalesce(r.raw_pitch_data,r.raw_sofascore_data,'{}'::jsonb)->>'interceptionWon')::int,0)
        +coalesce((coalesce(r.raw_pitch_data,r.raw_sofascore_data,'{}'::jsonb)->>'wonTackle')::int,0)
      );
      v_points:=public.calculate_football_points(
        r.ruleset,r.position,r.minutes_played,r.goals,r.assists,r.clean_sheet,r.saves,
        r.penalty_saves,r.penalty_misses,r.yellow_cards,r.red_cards,r.own_goals,
        v_defensive_actions,r.recoveries,r.conceded_goals
      );
    end if;

    insert into public.football_fantasy_points(
      match_id,player_id,league_id,team_id,leadership_role_snapshot,multiplier_snapshot,
      auctionroom_custom_base_pts,base_points,credited_points,ruleset,updated_at
    ) values(
      p_match_id,r.player_id,r.league_id,r.team_id,r.leadership_role,r.multiplier_snapshot,
      case when r.ruleset='AUCTIONROOM_CUSTOM' then v_points else null end,
      v_points,v_points*r.multiplier_snapshot,r.ruleset,now()
    )
    on conflict(match_id,player_id,league_id) do update set
      auctionroom_custom_base_pts=excluded.auctionroom_custom_base_pts,
      base_points=excluded.base_points,
      credited_points=excluded.base_points*football_fantasy_points.multiplier_snapshot,
      ruleset=excluded.ruleset,
      updated_at=now();
    affected:=affected+1;
  end loop;
  return affected;
end;
$$;

create or replace function public.recalculate_football_points_for_league(p_league_id uuid)
returns integer
language plpgsql
security definer
set search_path='public'
as $$
declare
  m record;
  total integer := 0;
begin
  for m in
    select distinct fms.match_id
    from public.football_match_stats fms
    join public.football_matches fm on fm.id=fms.match_id
    join public.leagues l on l.id=p_league_id and l.football_competition_id=fm.competition_id
  loop
    total := total + public.recalculate_football_fantasy_points_for_match(m.match_id);
  end loop;
  return total;
end;
$$;

create or replace function public.guard_football_squad_selection_after_kickoff()
returns trigger
language plpgsql
security definer
set search_path='public'
as $$
declare
  v_competition uuid;
  v_real_team uuid;
  v_latest_match uuid;
  v_blocking_match uuid;
begin
  if new.leadership_role is not distinct from old.leadership_role
     and new.is_active_lineup is not distinct from old.is_active_lineup then
    return new;
  end if;

  select l.football_competition_id, fp.team_id
  into v_competition, v_real_team
  from public.leagues l
  join public.football_players fp on fp.id = new.player_id
  where l.id = new.league_id and l.sport::text='FOOTBALL';

  if v_competition is null or v_real_team is null then return new; end if;

  select fm.id into v_latest_match
  from public.football_matches fm
  join public.leagues l on l.id=new.league_id
  where fm.competition_id=v_competition
    and (fm.home_team_id=v_real_team or fm.away_team_id=v_real_team)
    and fm.match_date <= now()
    and (l.scoring_start_at is null or fm.match_date >= l.scoring_start_at)
    and upper(coalesce(fm.status,'')) not in ('SCHEDULED','TIMED','POSTPONED','CANCELLED')
  order by fm.match_date desc
  limit 1;

  if v_latest_match is not null then
    perform public.ensure_football_team_match_selection_snapshot(v_latest_match,new.league_id,new.team_id);
  end if;

  select fm.id into v_blocking_match
  from public.football_matches fm
  where fm.competition_id=v_competition
    and (fm.home_team_id=v_real_team or fm.away_team_id=v_real_team)
    and fm.match_date <= now()
    and upper(coalesce(fm.status,'')) not in ('SCHEDULED','TIMED','POSTPONED','CANCELLED')
    and (
      fm.match_date >= now() - interval '6 hours'
      or (
        exists (
          select 1 from public.football_match_stats fms
          where fms.match_id=fm.id and fms.player_id=new.player_id
        )
        and not exists (
          select 1
          from public.football_team_match_selection_snapshots snap
          where snap.match_id=fm.id
            and snap.league_id=new.league_id
            and snap.team_id=new.team_id
            and snap.player_id=new.player_id
        )
      )
    )
  order by fm.match_date desc
  limit 1;

  if v_blocking_match is not null then
    raise exception 'Selection is locked for this player because their fixture has already kicked off.' using errcode='P0001';
  end if;

  return new;
end;
$$;

create or replace function public.test_top11_scoring_integrity()
returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare
  v_match_id uuid;
  v_competition_id uuid;
  v_match_date timestamptz;
  v_manager_id uuid;
  v_league_id uuid := gen_random_uuid();
  v_team_id uuid := gen_random_uuid();
  v_players uuid[];
  v_point_rows integer;
  v_snapshot_rows integer;
  v_bench_rows integer;
  v_captain_mult double precision;
  v_vice_mult double precision;
  v_normal_mult double precision;
  v_recalc_rows integer;
  v_point_rows_after integer;
  v_passed boolean := false;
begin
  select fm.id,fm.competition_id,fm.match_date,array_agg(fms.player_id order by fms.player_id)
  into v_match_id,v_competition_id,v_match_date,v_players
  from public.football_matches fm
  join public.football_match_stats fms on fms.match_id=fm.id
  where fm.match_date < now() - interval '6 hours'
  group by fm.id,fm.competition_id,fm.match_date
  having count(distinct fms.player_id) >= 12
  order by fm.match_date desc
  limit 1;

  if v_match_id is null then
    return jsonb_build_object('passed',false,'error','No completed match with at least 12 player stat rows available');
  end if;

  v_players := v_players[1:12];
  select id into v_manager_id from public.profiles limit 1;
  if v_manager_id is null then
    return jsonb_build_object('passed',false,'error','No profile available for isolated regression fixture');
  end if;

  insert into public.leagues(id,commissioner_id,name,sport,invite_code,status,max_squad_size,max_teams,scoring_roster_type,football_scoring_ruleset,football_competition_id,scoring_start_at)
  values(v_league_id,v_manager_id,'__top11_regression__','FOOTBALL',upper(substr(replace(v_league_id::text,'-',''),1,6)),'SEASON_ACTIVE',12,2,'TOP_11','CLASSIC_FPL',v_competition_id,v_match_date-interval '1 day');

  insert into public.teams(id,league_id,manager_id,team_name,budget,remaining_budget,remaining_waiver_budget)
  values(v_team_id,v_league_id,v_manager_id,'__top11_regression_team__',110,110,100);

  for i in 1..12 loop
    insert into public.squad_members(league_id,team_id,player_id,acquired_price,leadership_role,is_active_lineup)
    values(v_league_id,v_team_id,v_players[i],1,
      case when i=1 then 'CAPTAIN'::public.squad_role when i=2 then 'VICE_CAPTAIN'::public.squad_role else 'NONE'::public.squad_role end,
      i<=11);
  end loop;

  perform public.recalculate_football_fantasy_points_for_match(v_match_id);

  select count(*) into v_point_rows from public.football_fantasy_points where league_id=v_league_id and match_id=v_match_id;
  select count(*) into v_snapshot_rows from public.football_team_match_selection_snapshots where league_id=v_league_id and team_id=v_team_id and match_id=v_match_id;
  select count(*) into v_bench_rows from public.football_fantasy_points where league_id=v_league_id and match_id=v_match_id and player_id=v_players[12];
  select multiplier_snapshot into v_captain_mult from public.football_fantasy_points where league_id=v_league_id and match_id=v_match_id and player_id=v_players[1];
  select multiplier_snapshot into v_vice_mult from public.football_fantasy_points where league_id=v_league_id and match_id=v_match_id and player_id=v_players[2];
  select multiplier_snapshot into v_normal_mult from public.football_fantasy_points where league_id=v_league_id and match_id=v_match_id and player_id=v_players[3];

  v_recalc_rows := public.recalculate_football_points_for_league(v_league_id);
  select count(*) into v_point_rows_after from public.football_fantasy_points where league_id=v_league_id and match_id=v_match_id;

  v_passed := v_point_rows=11 and v_snapshot_rows=12 and v_bench_rows=0 and v_captain_mult=2 and v_vice_mult=1.5 and v_normal_mult=1 and v_point_rows_after=11;

  delete from public.football_fantasy_points where league_id=v_league_id;
  delete from public.football_team_match_selection_snapshots where league_id=v_league_id;
  delete from public.squad_members where league_id=v_league_id;
  delete from public.teams where league_id=v_league_id;
  delete from public.leagues where id=v_league_id;

  return jsonb_build_object('passed',v_passed,'match_id',v_match_id,'point_rows',v_point_rows,'selection_snapshot_rows',v_snapshot_rows,'bench_point_rows',v_bench_rows,'captain_multiplier',v_captain_mult,'vice_captain_multiplier',v_vice_mult,'normal_multiplier',v_normal_mult,'recalc_rows',v_recalc_rows,'point_rows_after_recalc',v_point_rows_after);
exception when others then
  begin
    delete from public.football_fantasy_points where league_id=v_league_id;
    delete from public.football_team_match_selection_snapshots where league_id=v_league_id;
    delete from public.squad_members where league_id=v_league_id;
    delete from public.teams where league_id=v_league_id;
    delete from public.leagues where id=v_league_id;
  exception when others then null;
  end;
  return jsonb_build_object('passed',false,'error',sqlerrm);
end;
$$;
