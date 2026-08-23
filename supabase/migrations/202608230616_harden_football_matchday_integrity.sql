-- Prevent provider duplicates and harden football scoring/selection integrity.

alter table public.football_matches
  add column if not exists canonical_fixture_key text;

create or replace function public.build_football_fixture_key(
  p_competition_id uuid,
  p_home_team_id uuid,
  p_away_team_id uuid,
  p_match_date timestamptz
) returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_competition_id is null or p_home_team_id is null or p_away_team_id is null or p_match_date is null then null
    else p_competition_id::text || ':' || p_home_team_id::text || ':' || p_away_team_id::text || ':' || to_char(p_match_date at time zone 'UTC','YYYY-MM-DD')
  end
$$;

create or replace function public.set_football_fixture_key()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.canonical_fixture_key := public.build_football_fixture_key(new.competition_id,new.home_team_id,new.away_team_id,new.match_date);
  return new;
end;
$$;

drop trigger if exists trg_set_football_fixture_key on public.football_matches;
create trigger trg_set_football_fixture_key
before insert or update of competition_id,home_team_id,away_team_id,match_date
on public.football_matches
for each row execute function public.set_football_fixture_key();

update public.football_matches
set canonical_fixture_key = public.build_football_fixture_key(competition_id,home_team_id,away_team_id,match_date)
where canonical_fixture_key is distinct from public.build_football_fixture_key(competition_id,home_team_id,away_team_id,match_date);

create unique index if not exists football_matches_canonical_fixture_key_uidx
on public.football_matches(canonical_fixture_key)
where canonical_fixture_key is not null;

create or replace function public.calculate_auctionroom_custom_points(p_stat_id uuid)
returns numeric
language plpgsql
stable security definer
set search_path = public
as $$
declare
  s public.football_match_stats%rowtype;
  pos text;
  raw jsonb;
  pts numeric := 0;
  mins int := 0;
  g int := 0;
  a int := 0;
  accurate_passes int := 0;
  total_passes int := 0;
  pass_acc numeric := 0;
  v numeric := 0;
begin
  select fs.* into s from public.football_match_stats fs where fs.id = p_stat_id;
  if not found then raise exception 'football_match_stats row % not found', p_stat_id; end if;
  select public.canonical_football_position(fp.position) into pos from public.football_players fp where fp.id = s.player_id;

  raw := coalesce(s.raw_pitch_data, s.raw_sofascore_data, '{}'::jsonb);
  mins := greatest(coalesce(s.minutes_played,0), coalesce((raw->>'minutesPlayed')::int,0));
  g := greatest(coalesce(s.goals,0), coalesce((raw->>'goals')::int,0));
  a := greatest(coalesce(s.assists,0), coalesce((raw->>'goalAssist')::int,0));

  if mins between 1 and 59 then pts := pts + 10;
  elsif mins >= 60 then pts := pts + 15; end if;

  if g > 0 then
    pts := pts + g * case pos when 'GK' then 100 when 'DEF' then 60 when 'MID' then 55 when 'FWD' then 50 else 50 end;
    if g >= 3 then pts := pts + 50;
    elsif g = 2 then pts := pts + 20; end if;
  end if;
  pts := pts + a * 30;

  pts := pts + coalesce((raw->>'penaltyWon')::numeric,0) * 15;
  pts := pts - greatest(coalesce(s.penalty_misses,0), coalesce((raw->>'penaltyMiss')::int,0)) * 25;
  pts := pts - coalesce(s.own_goals,0) * 30;

  if mins >= 60 and coalesce(s.clean_sheet,false) then
    pts := pts + case pos when 'GK' then 40 when 'DEF' then 35 when 'MID' then 15 else 0 end;
  end if;
  if pos in ('GK','DEF') then pts := pts - coalesce(s.conceded_goals,0) * 5; end if;
  if pos = 'GK' then
    pts := pts + greatest(coalesce(s.saves,0), coalesce((raw->>'saves')::int,0)) * 7;
    pts := pts + coalesce(s.penalty_saves,0) * 50;
    pts := pts + (coalesce((raw->>'goodHighClaim')::numeric,0) + coalesce((raw->>'punches')::numeric,0)) * 5;
  end if;
  pts := pts - coalesce((raw->>'errorLeadToAGoal')::numeric,0) * 30;

  pts := pts + coalesce((raw->>'totalClearance')::numeric,0) * 3;
  pts := pts + coalesce((raw->>'blockedScoringAttempt')::numeric,0) * 8;
  pts := pts + coalesce((raw->>'interceptionWon')::numeric,0) * 6;
  pts := pts + coalesce((raw->>'wonTackle')::numeric,0) * 6;
  pts := pts + coalesce(s.ground_duels_won,0) * 3;
  pts := pts + coalesce(s.aerial_duels_won,0) * 4;
  pts := pts - coalesce((raw->>'challengeLost')::numeric,0) * 4;

  pts := pts + coalesce(s.shots_on_target,0) * 11;
  pts := pts + coalesce(s.shots_off_target,0) * 3;
  pts := pts + coalesce(s.big_chances_created,0) * 18;
  pts := pts + coalesce(s.key_passes,0) * 8;
  pts := pts + coalesce(s.successful_dribbles,0) * 6;
  pts := pts + coalesce(s.accurate_crosses,0) * 4;
  pts := pts + coalesce(s.accurate_long_balls,0) * 3;
  pts := pts + coalesce(s.hit_woodwork,0) * 11;
  pts := pts + greatest(coalesce(s.fouls_drawn,0),coalesce((raw->>'wasFouled')::int,0)) * 3;

  accurate_passes := greatest(coalesce(s.accurate_passes,0), coalesce((raw->>'accuratePass')::int,0));
  total_passes := coalesce((raw->>'totalPass')::int,0);
  pass_acc := case
    when s.passing_accuracy_percent is not null and s.passing_accuracy_percent > 0 then s.passing_accuracy_percent
    when total_passes > 0 then (accurate_passes::numeric / total_passes::numeric) * 100
    else 0 end;
  if accurate_passes >= 40 then pts := pts + 10 + floor((accurate_passes - 40) / 10.0) * 2; end if;
  if total_passes >= 25 and pass_acc >= 83 then pts := pts + 10; end if;

  v := greatest(coalesce(s.possession_lost,0), coalesce((raw->>'possessionLostCtrl')::int,0));
  pts := pts - v * case pos when 'GK' then 2 when 'DEF' then 2.5 when 'MID' then 2 when 'FWD' then 1 else 1 end;
  v := greatest(coalesce(s.dispossessed,0), coalesce((raw->>'dispossessed')::int,0));
  pts := pts - v * case when pos in ('GK','DEF') then 2 else 1 end;
  v := coalesce(s.ground_duels_lost,0);
  pts := pts - v * case when pos in ('GK','DEF') then 2 else 1 end;
  v := coalesce(s.aerial_duels_lost,0);
  pts := pts - v * case when pos in ('GK','DEF','MID') then 2 else 1 end;
  v := greatest(coalesce(s.offside,0), coalesce((raw->>'totalOffside')::int,0));
  pts := pts - v * case when pos in ('GK','DEF') then 3 when pos='MID' then 2 else 1 end;
  v := greatest(coalesce(s.big_chances_missed,0), coalesce((raw->>'bigChanceMissed')::int,0));
  pts := pts - v * case when pos in ('GK','DEF') then 4 when pos='MID' then 6 else 10 end;

  pts := pts - coalesce(s.yellow_cards,0) * 10;
  pts := pts - coalesce(s.red_cards,0) * 50;
  pts := pts - greatest(coalesce(s.fouls_committed,0), coalesce((raw->>'fouls')::int,0)) * 3;
  pts := pts - greatest(coalesce(s.penalty_conceded,0), coalesce((raw->>'penaltyConceded')::int,0)) * 20;
  return pts;
end;
$$;

create or replace function public.recalculate_football_fantasy_points_for_match(p_match_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  affected integer := 0;
  r record;
  v_points double precision;
  v_multiplier double precision;
begin
  for r in
    select fms.id stat_id, l.id league_id, l.football_scoring_ruleset::text ruleset,
      l.scoring_roster_type::text roster_type, fm.match_date, sm.team_id, sm.player_id,
      sm.is_active_lineup, sm.leadership_role::text leadership_role, fp.position,
      fms.minutes_played,fms.goals,fms.assists,fms.clean_sheet,fms.saves,fms.penalty_saves,
      fms.penalty_misses,fms.yellow_cards,fms.red_cards,fms.own_goals,fms.defensive_actions,
      fms.recoveries,fms.conceded_goals,
      exists(select 1 from squad_members sm2 where sm2.team_id=sm.team_id and sm2.is_active_lineup=true) team_has_lineup
    from football_match_stats fms
    join football_matches fm on fm.id=fms.match_id
    join football_players fp on fp.id=fms.player_id
    join leagues l on l.football_competition_id=fm.competition_id and l.sport='FOOTBALL'
    join squad_members sm on sm.league_id=l.id and sm.player_id=fms.player_id
    where fms.match_id=p_match_id and l.status::text='SEASON_ACTIVE'
      and l.scoring_start_at is not null and fm.match_date>=l.scoring_start_at
  loop
    if r.roster_type='TOP_11' and r.team_has_lineup and not coalesce(r.is_active_lineup,false) then continue; end if;
    if r.ruleset='AUCTIONROOM_CUSTOM' then
      v_points := public.calculate_auctionroom_custom_points(r.stat_id)::double precision;
    else
      v_points := public.calculate_football_points(r.ruleset,r.position,r.minutes_played,r.goals,r.assists,r.clean_sheet,r.saves,r.penalty_saves,r.penalty_misses,r.yellow_cards,r.red_cards,r.own_goals,r.defensive_actions,r.recoveries,r.conceded_goals);
    end if;
    v_multiplier := case when r.leadership_role='CAPTAIN' then 2 when r.leadership_role='VICE_CAPTAIN' then 1.5 else 1 end;
    insert into football_fantasy_points(match_id,player_id,league_id,team_id,leadership_role_snapshot,multiplier_snapshot,auctionroom_custom_base_pts,base_points,credited_points,ruleset,updated_at)
    values(p_match_id,r.player_id,r.league_id,r.team_id,r.leadership_role,v_multiplier,case when r.ruleset='AUCTIONROOM_CUSTOM' then v_points else null end,v_points,v_points*v_multiplier,r.ruleset,now())
    on conflict(match_id,player_id,league_id) do update set
      auctionroom_custom_base_pts=excluded.auctionroom_custom_base_pts,
      base_points=excluded.base_points,
      credited_points=excluded.base_points*football_fantasy_points.multiplier_snapshot,
      ruleset=excluded.ruleset,updated_at=now();
    affected := affected+1;
  end loop;
  return affected;
end;
$$;

create or replace function public.guard_football_squad_selection_after_kickoff()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_competition uuid;
  v_real_team uuid;
  v_blocking_match uuid;
begin
  if new.leadership_role is not distinct from old.leadership_role and new.is_active_lineup is not distinct from old.is_active_lineup then return new; end if;
  select l.football_competition_id,fp.team_id into v_competition,v_real_team
  from leagues l join football_players fp on fp.id=new.player_id
  where l.id=new.league_id and l.sport::text='FOOTBALL';
  if v_competition is null or v_real_team is null then return new; end if;
  select fm.id into v_blocking_match
  from football_matches fm
  where fm.competition_id=v_competition and (fm.home_team_id=v_real_team or fm.away_team_id=v_real_team)
    and fm.match_date<=now() and upper(coalesce(fm.status,'')) not in ('SCHEDULED','TIMED','POSTPONED','CANCELLED')
    and (fm.match_date>=now()-interval '6 hours' or exists(
      select 1 from football_match_stats fms where fms.match_id=fm.id and fms.player_id=new.player_id
      and not exists(select 1 from football_fantasy_points ffp where ffp.match_id=fm.id and ffp.player_id=new.player_id and ffp.league_id=new.league_id)
    ))
  order by fm.match_date desc limit 1;
  if v_blocking_match is not null then raise exception 'Selection is locked for this player because their fixture has already kicked off.' using errcode='P0001'; end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_football_squad_selection_after_kickoff on public.squad_members;
create trigger trg_guard_football_squad_selection_after_kickoff
before update of leadership_role,is_active_lineup on public.squad_members
for each row execute function public.guard_football_squad_selection_after_kickoff();

create or replace function public.auctionverse_integrity_report()
returns jsonb
language sql
stable security definer
set search_path = public
as $$
select jsonb_build_object(
  'duplicate_fixtures',(select count(*) from (select canonical_fixture_key from football_matches where canonical_fixture_key is not null group by canonical_fixture_key having count(*)>1) q),
  'invalid_football_positions',(select count(*) from football_players where position is not null and position not in ('GK','DEF','MID','FWD')),
  'orphan_match_stats',(select count(*) from football_match_stats s left join football_matches m on m.id=s.match_id left join football_players p on p.id=s.player_id where m.id is null or p.id is null),
  'orphan_fantasy_points',(select count(*) from football_fantasy_points f left join football_matches m on m.id=f.match_id left join football_players p on p.id=f.player_id left join leagues l on l.id=f.league_id where m.id is null or p.id is null or l.id is null),
  'negative_team_budgets',(select count(*) from teams where remaining_budget<0 or remaining_waiver_budget<0),
  'squad_count_mismatches',(select count(*) from teams t where t.players_count<>(select count(*) from squad_members sm where sm.team_id=t.id)),
  'football_teams_missing_captain',(select count(*) from teams t join leagues l on l.id=t.league_id where l.sport::text='FOOTBALL' and l.status::text='SEASON_ACTIVE' and not exists(select 1 from squad_members sm where sm.team_id=t.id and sm.leadership_role::text='CAPTAIN')),
  'football_teams_missing_vice_captain',(select count(*) from teams t join leagues l on l.id=t.league_id where l.sport::text='FOOTBALL' and l.status::text='SEASON_ACTIVE' and not exists(select 1 from squad_members sm where sm.team_id=t.id and sm.leadership_role::text='VICE_CAPTAIN')),
  'generated_at',now()
)
$$;

-- Repair derived team counters from the authoritative squad membership table.
update teams t set players_count=q.actual_count, all_slots_filled=(q.actual_count>=l.max_squad_size), updated_at=now()
from (select t2.id,count(sm.id)::int actual_count from teams t2 left join squad_members sm on sm.team_id=t2.id group by t2.id) q
join leagues l on l.id=(select league_id from teams tx where tx.id=q.id)
where t.id=q.id and (t.players_count is distinct from q.actual_count or t.all_slots_filled is distinct from (q.actual_count>=l.max_squad_size));
