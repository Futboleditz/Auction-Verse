begin;

-- Isolated non-API schema: granting USAGE here grants nothing on the existing
-- private schema or the restricted scoring functions. All callable helpers
-- explicitly check membership before reading a league's current roster.
create schema if not exists auctionverse_grading_private;
revoke all on schema auctionverse_grading_private from public, anon;
grant usage on schema auctionverse_grading_private to authenticated;

create or replace function auctionverse_grading_private.player_performance(p_league_id uuid)
returns table(player_id uuid, output double precision, appearances bigint)
language plpgsql stable security definer
set search_path = ''
as $$
declare l public.leagues%rowtype;
begin
  -- leagues and teams currently allow wider metadata reads. Never use league
  -- visibility alone as authorization for this feature.
  if auth.uid() is null or not exists (
    select 1 from public.leagues x where x.id=p_league_id and (
      x.commissioner_id=auth.uid() or exists (
        select 1 from public.teams t where t.league_id=x.id and t.manager_id=auth.uid()
      )
    )
  ) then
    raise exception 'League membership required' using errcode='42501';
  end if;
  select * into l from public.leagues where id=p_league_id;
  if l.sport::text <> 'FOOTBALL' or coalesce(l.mode,'') not in ('AUCTION','DRAFT') then return; end if;
  return query
  with members as materialized (
    select sm.team_id,sm.player_id,sm.acquired_price,
      public.canonical_football_position(p.position) as position
    from public.squad_members sm
    join public.teams t on t.id=sm.team_id and t.league_id=sm.league_id
    left join public.football_players p on p.id=sm.player_id
    where sm.league_id=p_league_id
  ), finished as materialized (
    select m.id,m.gameweek,m.match_date from public.football_matches m
    where m.competition_id=l.football_competition_id
      and m.match_date <= now()
      and upper(btrim(m.status)) in ('FINISHED','COMPLETED','FT','AET','PEN','ENDED','MATCH FINISHED')
  ), observations as (
    select sm.player_id,
      case when l.football_scoring_ruleset::text='AUCTIONROOM_CUSTOM'
        then public.calculate_auctionroom_custom_points(s.id)::double precision
        else public.calculate_football_points(
          l.football_scoring_ruleset::text, sm.position, s.minutes_played,s.goals,s.assists,
          s.clean_sheet,s.saves,s.penalty_saves,s.penalty_misses,s.yellow_cards,s.red_cards,s.own_goals,
          greatest(coalesce(s.defensive_actions,0),
            coalesce((coalesce(s.raw_pitch_data,s.raw_sofascore_data,'{}'::jsonb)->>'totalClearance')::int,0)
            +coalesce((coalesce(s.raw_pitch_data,s.raw_sofascore_data,'{}'::jsonb)->>'blockedScoringAttempt')::int,0)
            +coalesce((coalesce(s.raw_pitch_data,s.raw_sofascore_data,'{}'::jsonb)->>'interceptionWon')::int,0)
            +coalesce((coalesce(s.raw_pitch_data,s.raw_sofascore_data,'{}'::jsonb)->>'wonTackle')::int,0)),
          s.recoveries,s.conceded_goals
        )::double precision end as points
    from members sm join public.football_match_stats s on s.player_id=sm.player_id
    join finished f on f.id=s.match_id
    where s.minutes_played>0 and sm.position in ('GK','DEF','MID','FWD')
      and f.match_date>=now()-interval '365 days'

  )
  select o.player_id,avg(o.points)::double precision,count(*) from observations o group by o.player_id;
end;
$$;
revoke all on function auctionverse_grading_private.player_performance(uuid) from public, anon;
grant execute on function auctionverse_grading_private.player_performance(uuid) to authenticated;

create or replace function public.get_football_grade_inputs(p_league_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
set statement_timeout = '8s'
as $$
declare
  l public.leagues%rowtype;
  answer jsonb;
begin
  -- leagues and teams currently allow wider metadata reads. Never use league
  -- visibility alone as authorization for this feature.
  if auth.uid() is null or not exists (
    select 1 from public.leagues x where x.id=p_league_id and (
      x.commissioner_id=auth.uid() or exists (
        select 1 from public.teams t where t.league_id=x.id and t.manager_id=auth.uid()
      )
    )
  ) then
    raise exception 'League membership required' using errcode='42501';
  end if;
  select * into l from public.leagues where id=p_league_id;
  if l.sport::text <> 'FOOTBALL' or coalesce(l.mode,'') not in ('AUCTION','DRAFT') then
    return jsonb_build_object('league',jsonb_build_object('id',l.id,'sport',l.sport,'mode',l.mode),
      'teams','[]'::jsonb,'roster','[]'::jsonb,'results','[]'::jsonb,'h2h','[]'::jsonb);
  end if;

  with members as materialized (
    select sm.team_id,sm.player_id,sm.acquired_price,
      public.canonical_football_position(p.position) as position
    from public.squad_members sm
    join public.teams t on t.id=sm.team_id and t.league_id=sm.league_id
    left join public.football_players p on p.id=sm.player_id
    where sm.league_id=p_league_id
  ), finished as materialized (
    select m.id,m.gameweek,m.match_date from public.football_matches m
    where m.competition_id=l.football_competition_id
      and m.match_date <= now()
      and upper(btrim(m.status)) in ('FINISHED','COMPLETED','FT','AET','PEN','ENDED','MATCH FINISHED')
  ), performance as (
    select * from auctionverse_grading_private.player_performance(p_league_id)
  ), picks as (
    select p.team_id,p.player_id,min(p.pick_number) as pick
    from public.draft_sessions ds join public.draft_picks p on p.draft_session_id=ds.id
    where ds.league_id=p_league_id and l.mode='DRAFT'
    group by p.team_id,p.player_id
  ), results as (
    select fp.team_id,f.gameweek,sum(fp.credited_points) as points
    from public.football_fantasy_points fp
    join finished f on f.id=fp.match_id
    join public.football_match_stats s on s.match_id=fp.match_id and s.player_id=fp.player_id
    join public.teams t on t.id=fp.team_id and t.league_id=p_league_id
    where fp.league_id=p_league_id and fp.credited_points is not null
      and fp.ruleset=l.football_scoring_ruleset::text
      and l.scoring_start_at is not null and f.match_date>=l.scoring_start_at
      and f.gameweek>0
    group by fp.team_id,f.gameweek
  )
  select jsonb_build_object(
    'league',jsonb_build_object('id',l.id,'sport',l.sport,'mode',l.mode,'status',l.status,
      'maxSquadSize',l.max_squad_size,'budget',l.total_budget_per_team,
      'acquisitionComplete',l.status::text in ('SEASON_ACTIVE','COMPLETED') or
        (l.mode='DRAFT' and exists(select 1 from public.draft_sessions ds where ds.league_id=l.id and ds.status='COMPLETED')) or
        (exists(select 1 from public.teams t where t.league_id=l.id) and not exists(
          select 1 from public.teams t where t.league_id=l.id and
            (select count(*) from members sm where sm.team_id=t.id)<l.max_squad_size))),
    'teams',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'leagueId',t.league_id,'name',t.team_name) order by t.id)
      from public.teams t where t.league_id=p_league_id),'[]'::jsonb),
    'roster',coalesce((select jsonb_agg(jsonb_build_object('teamId',sm.team_id,'leagueId',p_league_id,
      'playerId',sm.player_id,'position',sm.position,'price',sm.acquired_price,
      'performance',p.output,'appearances',coalesce(p.appearances,0),'pick',dp.pick) order by sm.player_id)
      from members sm left join performance p on p.player_id=sm.player_id
      left join picks dp on dp.player_id=sm.player_id and dp.team_id=sm.team_id),'[]'::jsonb),
    'results',coalesce((select jsonb_agg(jsonb_build_object('leagueId',p_league_id,'teamId',r.team_id,'gameweek',r.gameweek,'points',r.points) order by r.team_id,r.gameweek) from results r),'[]'::jsonb),
    'h2h',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'league_id',m.league_id,
      'home_team_id',m.home_team_id,'away_team_id',m.away_team_id,'status',m.status,
      'is_finalized',m.is_finalized,'is_bye',m.is_bye,'result',m.result,'winner_team_id',m.winner_team_id) order by m.id)
      from public.football_h2h_matchups m where m.league_id=p_league_id
      and m.status='COMPLETED' and m.is_finalized and not m.is_bye),'[]'::jsonb)
  ) into answer;
  return answer;
end;
$$;

revoke all on function public.get_football_grade_inputs(uuid) from public, anon;
grant execute on function public.get_football_grade_inputs(uuid) to authenticated;
comment on function public.get_football_grade_inputs(uuid) is
  'Member-only input snapshot for football_grade_v1. Private scorer helper verifies membership; all other reads preserve RLS. No scoring writes.';

commit;
