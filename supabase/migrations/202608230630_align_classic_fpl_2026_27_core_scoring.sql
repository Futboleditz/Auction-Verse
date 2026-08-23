-- Align core Classic FPL scoring to the 2026/27 rules available from the Premier League.
-- BPS bonus points remain intentionally excluded until an Opta/FPL-compatible BPS source is available.

create or replace function public.calculate_football_points(
  p_ruleset text,
  p_position text,
  p_minutes integer,
  p_goals integer,
  p_assists integer,
  p_clean_sheet boolean,
  p_saves integer,
  p_penalty_saves integer,
  p_penalty_misses integer,
  p_yellow_cards integer,
  p_red_cards integer,
  p_own_goals integer,
  p_defensive_actions integer,
  p_recoveries integer,
  p_conceded_goals integer
) returns double precision
language plpgsql
immutable
set search_path=public
as $$
declare
  pts double precision := 0;
  pos text := public.canonical_football_position(p_position);
  is_gk boolean := pos='GK';
  is_def boolean := pos='DEF';
  is_mid boolean := pos='MID';
  is_fwd boolean := pos='FWD';
  dc_total integer := 0;
begin
  if coalesce(p_ruleset,'CLASSIC_FPL')='AUCTIONROOM_CUSTOM' then
    pts := pts + 4;
    if is_gk then pts := pts + coalesce(p_goals,0)*100;
    elsif is_def then pts := pts + coalesce(p_goals,0)*60;
    elsif is_mid then pts := pts + coalesce(p_goals,0)*55;
    else pts := pts + coalesce(p_goals,0)*50;
    end if;
    if coalesce(p_goals,0)>=3 then pts:=pts+50;
    elsif coalesce(p_goals,0)=2 then pts:=pts+20; end if;
    pts:=pts+coalesce(p_assists,0)*30;
    if coalesce(p_minutes,0)>=60 then pts:=pts+15;
    elsif coalesce(p_minutes,0)>0 then pts:=pts+10; end if;
    pts:=pts-coalesce(p_penalty_misses,0)*25-coalesce(p_own_goals,0)*30;
    if coalesce(p_minutes,0)>=60 and coalesce(p_clean_sheet,false) then
      if is_gk then pts:=pts+40; elsif is_def then pts:=pts+35; elsif is_mid then pts:=pts+15; end if;
    end if;
    if is_gk or is_def then pts:=pts-coalesce(p_conceded_goals,0)*5; end if;
    if is_gk then pts:=pts+coalesce(p_saves,0)*7+coalesce(p_penalty_saves,0)*50; end if;
    pts:=pts+coalesce(p_defensive_actions,0)*3;
    pts:=pts-coalesce(p_yellow_cards,0)*10-coalesce(p_red_cards,0)*50;
    return pts;
  end if;

  if coalesce(p_minutes,0)>0 and coalesce(p_minutes,0)<60 then pts:=pts+1;
  elsif coalesce(p_minutes,0)>=60 then pts:=pts+2; end if;

  if is_gk then pts:=pts+coalesce(p_goals,0)*10;
  elsif is_def then pts:=pts+coalesce(p_goals,0)*6;
  elsif is_mid then pts:=pts+coalesce(p_goals,0)*5;
  else pts:=pts+coalesce(p_goals,0)*4;
  end if;

  pts:=pts+coalesce(p_assists,0)*3;

  if coalesce(p_minutes,0)>=60 and coalesce(p_clean_sheet,false) then
    if is_gk or is_def then pts:=pts+4;
    elsif is_mid then pts:=pts+1; end if;
  end if;

  if is_gk then
    pts:=pts+floor(coalesce(p_saves,0)::numeric/3);
    pts:=pts+coalesce(p_penalty_saves,0)*5;
  end if;

  if is_gk or is_def then pts:=pts-floor(coalesce(p_conceded_goals,0)::numeric/2); end if;

  dc_total := coalesce(p_defensive_actions,0) + case when is_mid or is_fwd then coalesce(p_recoveries,0) else 0 end;
  if is_def and dc_total>=10 then pts:=pts+2;
  elsif (is_mid or is_fwd) and dc_total>=12 then pts:=pts+2;
  end if;

  pts:=pts-coalesce(p_penalty_misses,0)*2;
  pts:=pts-coalesce(p_yellow_cards,0);
  pts:=pts-coalesce(p_red_cards,0)*3;
  pts:=pts-coalesce(p_own_goals,0)*2;
  return pts;
end;
$$;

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
      fms.raw_pitch_data,fms.raw_sofascore_data,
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

create or replace function public.football_scoring_regression_report()
returns jsonb
language sql
stable
set search_path=public
as $$
select jsonb_build_object(
  'classic_fpl',jsonb_build_object(
    'gk_90_goal_clean_4_saves',public.calculate_football_points('CLASSIC_FPL','GK',90,1,0,true,4,0,0,0,0,0,0,0,0),
    'def_90_goal_clean',public.calculate_football_points('CLASSIC_FPL','DEF',90,1,0,true,0,0,0,0,0,0,0,0,0),
    'def_90_10_def_contrib',public.calculate_football_points('CLASSIC_FPL','DEF',90,0,0,false,0,0,0,0,0,0,10,0,1),
    'mid_90_12_def_contrib',public.calculate_football_points('CLASSIC_FPL','MID',90,0,0,false,0,0,0,0,0,0,8,4,0),
    'fwd_90_goal_assist',public.calculate_football_points('CLASSIC_FPL','FWD',90,1,1,false,0,0,0,0,0,0,0,0,0)
  ),
  'leadership',jsonb_build_object('none',1,'captain',public.football_leadership_multiplier('CAPTAIN'),'vice_captain',public.football_leadership_multiplier('VICE_CAPTAIN')),
  'bps_bonus_supported',false,
  'passed',(
    public.calculate_football_points('CLASSIC_FPL','GK',90,1,0,true,4,0,0,0,0,0,0,0,0)=17
    and public.calculate_football_points('CLASSIC_FPL','DEF',90,1,0,true,0,0,0,0,0,0,0,0,0)=12
    and public.calculate_football_points('CLASSIC_FPL','DEF',90,0,0,false,0,0,0,0,0,0,10,0,1)=4
    and public.calculate_football_points('CLASSIC_FPL','MID',90,0,0,false,0,0,0,0,0,0,8,4,0)=4
    and public.calculate_football_points('CLASSIC_FPL','FWD',90,1,1,false,0,0,0,0,0,0,0,0,0)=9
    and public.football_leadership_multiplier('CAPTAIN')=2 and public.football_leadership_multiplier('VICE_CAPTAIN')=1.5
  )
)
$$;
