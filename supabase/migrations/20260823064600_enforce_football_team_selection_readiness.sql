create or replace function public.football_team_selection_ready(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select coalesce((
    select
      count(sm.*) = l.max_squad_size
      and count(*) filter (where sm.leadership_role::text='CAPTAIN') = 1
      and count(*) filter (where sm.leadership_role::text='VICE_CAPTAIN') = 1
      and (
        l.scoring_roster_type::text <> 'TOP_11'
        or count(*) filter (where sm.is_active_lineup=true) = 11
      )
    from teams t
    join leagues l on l.id=t.league_id and l.sport::text='FOOTBALL'
    left join squad_members sm on sm.team_id=t.id
    where t.id=p_team_id
    group by l.max_squad_size,l.scoring_roster_type
  ),false);
$$;

create or replace function public.sync_football_team_completion_flags()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_team uuid := coalesce(new.team_id,old.team_id);
  v_sport text;
  v_max int;
  v_count int;
  v_c int;
  v_vc int;
begin
  select l.sport::text,l.max_squad_size into v_sport,v_max
  from teams t join leagues l on l.id=t.league_id where t.id=v_team;
  if v_team is null or v_sport is distinct from 'FOOTBALL' then return coalesce(new,old); end if;

  select count(*),
         count(*) filter (where leadership_role::text='CAPTAIN'),
         count(*) filter (where leadership_role::text='VICE_CAPTAIN')
    into v_count,v_c,v_vc
  from squad_members where team_id=v_team;

  update teams
  set players_count=v_count,
      all_slots_filled=(v_count=v_max),
      leadership_completed=(v_c=1 and v_vc=1),
      updated_at=now()
  where id=v_team;
  return coalesce(new,old);
end;
$$;

drop trigger if exists trg_sync_football_team_completion_flags on public.squad_members;
create trigger trg_sync_football_team_completion_flags
after insert or delete or update of team_id,leadership_role,is_active_lineup on public.squad_members
for each row execute function public.sync_football_team_completion_flags();

with x as (
  select t.id,l.max_squad_size,
         count(sm.*) cnt,
         count(*) filter (where sm.leadership_role::text='CAPTAIN') c,
         count(*) filter (where sm.leadership_role::text='VICE_CAPTAIN') vc
  from teams t join leagues l on l.id=t.league_id and l.sport::text='FOOTBALL'
  left join squad_members sm on sm.team_id=t.id
  group by t.id,l.max_squad_size
)
update teams t set players_count=x.cnt,
  all_slots_filled=(x.cnt=x.max_squad_size),
  leadership_completed=(x.c=1 and x.vc=1),
  updated_at=now()
from x where t.id=x.id;

create or replace function public.recalculate_football_fantasy_points_for_match(p_match_id uuid)
returns integer
language plpgsql
security definer
set search_path=public
as $$
declare
  affected integer:=0;
  r record;
  v_points double precision;
  v_multiplier double precision;
  v_defensive_actions integer;
begin
  for r in
    select fms.id stat_id,l.id league_id,l.football_scoring_ruleset::text ruleset,l.scoring_roster_type::text roster_type,
      fm.match_date,sm.team_id,sm.player_id,sm.is_active_lineup,sm.leadership_role::text leadership_role,fp.position,
      fms.minutes_played,fms.goals,fms.assists,fms.clean_sheet,fms.saves,fms.penalty_saves,fms.penalty_misses,
      fms.yellow_cards,fms.red_cards,fms.own_goals,fms.defensive_actions,fms.recoveries,fms.conceded_goals,
      fms.raw_pitch_data,fms.raw_sofascore_data
    from football_match_stats fms
    join football_matches fm on fm.id=fms.match_id
    join football_players fp on fp.id=fms.player_id
    join leagues l on l.football_competition_id=fm.competition_id and l.sport::text='FOOTBALL'
    join squad_members sm on sm.league_id=l.id and sm.player_id=fms.player_id
    where fms.match_id=p_match_id and l.status::text='SEASON_ACTIVE'
      and l.scoring_start_at is not null and fm.match_date>=l.scoring_start_at
      and public.football_team_selection_ready(sm.team_id)
  loop
    if r.roster_type='TOP_11' and not coalesce(r.is_active_lineup,false) then continue; end if;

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
      v_points:=public.calculate_football_points(r.ruleset,r.position,r.minutes_played,r.goals,r.assists,r.clean_sheet,r.saves,r.penalty_saves,r.penalty_misses,r.yellow_cards,r.red_cards,r.own_goals,v_defensive_actions,r.recoveries,r.conceded_goals);
    end if;

    v_multiplier:=public.football_leadership_multiplier(r.leadership_role);
    insert into football_fantasy_points(match_id,player_id,league_id,team_id,leadership_role_snapshot,multiplier_snapshot,auctionroom_custom_base_pts,base_points,credited_points,ruleset,updated_at)
    values(p_match_id,r.player_id,r.league_id,r.team_id,r.leadership_role,v_multiplier,case when r.ruleset='AUCTIONROOM_CUSTOM' then v_points else null end,v_points,v_points*v_multiplier,r.ruleset,now())
    on conflict(match_id,player_id,league_id) do update set
      auctionroom_custom_base_pts=excluded.auctionroom_custom_base_pts,
      base_points=excluded.base_points,
      credited_points=excluded.base_points*football_fantasy_points.multiplier_snapshot,
      ruleset=excluded.ruleset,updated_at=now();
    affected:=affected+1;
  end loop;
  return affected;
end;
$$;
