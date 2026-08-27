create table if not exists public.football_fpl_bps_shadow (
  match_id uuid not null references public.football_matches(id) on delete cascade,
  player_id uuid not null references public.football_players(id) on delete cascade,
  bps integer not null,
  bonus integer not null default 0,
  confidence text not null check (confidence in ('EXACT','ESTIMATED')),
  missing_inputs jsonb not null default '[]'::jsonb,
  calculated_at timestamptz not null default now(),
  primary key (match_id, player_id)
);

alter table public.football_fpl_bps_shadow enable row level security;
drop policy if exists football_fpl_bps_shadow_select_authenticated on public.football_fpl_bps_shadow;
create policy football_fpl_bps_shadow_select_authenticated on public.football_fpl_bps_shadow for select to authenticated using (true);

create or replace function public.calculate_fpl_bps_2026_27(p_stat_id uuid)
returns table(bps integer, confidence text, missing_inputs jsonb)
language plpgsql
stable
security definer
set search_path='public'
as $$
declare
  s public.football_match_stats%rowtype;
  m public.football_matches%rowtype;
  pos text;
  raw jsonb;
  pts integer := 0;
  mins int := 0;
  g int := 0;
  a int := 0;
  cbi int := 0;
  rec int := 0;
  tackles int := 0;
  chances int := 0;
  big_created int := 0;
  dribbles int := 0;
  sot int := 0;
  soff int := 0;
  fouls_won int := 0;
  fouls_committed int := 0;
  offsides int := 0;
  big_missed int := 0;
  accurate_pass int := 0;
  total_pass int := 0;
  pass_pct numeric := 0;
  successful_crosses int := 0;
  missing jsonb := '[]'::jsonb;
  v int := 0;
begin
  select * into s from public.football_match_stats where id=p_stat_id;
  if not found then raise exception 'football_match_stats row % not found', p_stat_id; end if;
  select * into m from public.football_matches where id=s.match_id;
  select public.canonical_football_position(fp.position) into pos from public.football_players fp where fp.id=s.player_id;
  raw := coalesce(s.raw_pitch_data,s.raw_sofascore_data,'{}'::jsonb);

  mins := greatest(coalesce(s.minutes_played,0),coalesce(nullif(raw->>'minutesPlayed','')::int,0));
  g := greatest(coalesce(s.goals,0),coalesce(nullif(raw->>'goals','')::int,0));
  a := greatest(coalesce(s.assists,0),coalesce(nullif(raw->>'goalAssist','')::int,0));

  if mins between 1 and 60 then pts:=pts+3; elsif mins>60 then pts:=pts+6; end if;

  if g>0 then
    if not (raw ? 'penaltyGoals') then missing:=missing||'"penalty_goal_classification"'::jsonb; end if;
    if pos in ('GK','DEF') then pts:=pts+g*12;
    elsif pos='MID' then pts:=pts+g*18;
    else pts:=pts+g*24; end if;
  end if;

  pts:=pts+a*9;
  if mins>=60 and coalesce(s.clean_sheet,false) and pos in ('GK','DEF') then pts:=pts+12; end if;

  v:=greatest(coalesce(s.saves,0),coalesce(nullif(raw->>'saves','')::int,0));
  pts:=pts+v*2;
  if pos='GK' and v>0 then
    if raw ? 'savesInsideBox' then pts:=pts+coalesce((raw->>'savesInsideBox')::int,0); else missing:=missing||'"saves_inside_box"'::jsonb; end if;
    if raw ? 'bigChanceSaves' then pts:=pts+coalesce((raw->>'bigChanceSaves')::int,0); else missing:=missing||'"big_chance_saves"'::jsonb; end if;
  end if;
  pts:=pts+coalesce(s.penalty_saves,0)*7;

  cbi:=coalesce((raw->>'totalClearance')::int,0)+coalesce((raw->>'blockedScoringAttempt')::int,0)+coalesce((raw->>'interceptionWon')::int,0);
  pts:=pts+floor(cbi/3.0)::int;
  rec:=coalesce(s.recoveries,0);
  pts:=pts+floor(rec/3.0)::int;

  chances:=coalesce(s.key_passes,0);
  pts:=pts+chances;
  big_created:=coalesce(s.big_chances_created,0);
  pts:=pts+big_created*3;

  successful_crosses:=coalesce(s.accurate_crosses,0);
  if raw ? 'successfulOpenPlayCross' then
    pts:=pts+coalesce((raw->>'successfulOpenPlayCross')::int,0);
  elsif successful_crosses>0 then
    pts:=pts+successful_crosses;
    missing:=missing||'"open_play_cross_classification"'::jsonb;
  end if;

  tackles:=greatest(coalesce((raw->>'wonTackle')::int,0),0);
  pts:=pts+tackles*2;
  dribbles:=coalesce(s.successful_dribbles,0);
  pts:=pts+dribbles;

  if raw ? 'winningGoal' then pts:=pts+coalesce((raw->>'winningGoal')::int,0)*3;
  elsif g>0 and coalesce(m.home_score,0)<>coalesce(m.away_score,0) then missing:=missing||'"winning_goal_identification"'::jsonb; end if;

  if raw ? 'goalLineClearance' then pts:=pts+coalesce((raw->>'goalLineClearance')::int,0)*9;
  else missing:=missing||'"goal_line_clearance"'::jsonb; end if;

  fouls_won:=greatest(coalesce(s.fouls_drawn,0),coalesce((raw->>'wasFouled')::int,0));
  pts:=pts+fouls_won;
  sot:=coalesce(s.shots_on_target,0);
  pts:=pts+sot*2;

  accurate_pass:=greatest(coalesce(s.accurate_passes,0),coalesce((raw->>'accuratePass')::int,0));
  total_pass:=coalesce((raw->>'totalPass')::int,0);
  pass_pct:=case when total_pass>0 then accurate_pass::numeric/total_pass*100 else coalesce(s.passing_accuracy_percent,0) end;
  if total_pass>=30 then
    if pass_pct>=90 then pts:=pts+6;
    elsif pass_pct>=80 then pts:=pts+4;
    elsif pass_pct>=70 then pts:=pts+2; end if;
  end if;

  pts:=pts-coalesce(s.conceded_goals,0)*case when pos in ('GK','DEF') then 4 else 0 end;
  pts:=pts-greatest(coalesce(s.penalty_conceded,0),coalesce((raw->>'penaltyConceded')::int,0))*3;
  pts:=pts-greatest(coalesce(s.penalty_misses,0),coalesce((raw->>'penaltyMiss')::int,0))*6;
  pts:=pts-coalesce(s.yellow_cards,0)*3;
  pts:=pts-coalesce(s.red_cards,0)*9;
  pts:=pts-coalesce(s.own_goals,0)*6;
  big_missed:=greatest(coalesce(s.big_chances_missed,0),coalesce((raw->>'bigChanceMissed')::int,0));
  pts:=pts-big_missed*3;
  pts:=pts-coalesce((raw->>'errorLeadToAGoal')::int,0)*3;
  if raw ? 'errorLeadToAttempt' then pts:=pts-coalesce((raw->>'errorLeadToAttempt')::int,0); else missing:=missing||'"error_leading_to_attempt"'::jsonb; end if;
  fouls_committed:=greatest(coalesce(s.fouls_committed,0),coalesce((raw->>'fouls')::int,0));
  pts:=pts-fouls_committed;
  offsides:=greatest(coalesce(s.offside,0),coalesce((raw->>'totalOffside')::int,0));
  pts:=pts-offsides;
  soff:=coalesce(s.shots_off_target,0);
  pts:=pts-soff;

  return query select pts, case when jsonb_array_length(missing)=0 then 'EXACT' else 'ESTIMATED' end, missing;
end;
$$;

create or replace function public.refresh_fpl_bps_shadow_for_match(p_match_id uuid)
returns integer
language plpgsql
security definer
set search_path='public'
as $$
declare
  affected int:=0;
  top1 int;
  top2 int;
  top3 int;
begin
  delete from public.football_fpl_bps_shadow where match_id=p_match_id;

  insert into public.football_fpl_bps_shadow(match_id,player_id,bps,bonus,confidence,missing_inputs,calculated_at)
  select fms.match_id,fms.player_id,c.bps,0,c.confidence,c.missing_inputs,now()
  from public.football_match_stats fms
  cross join lateral public.calculate_fpl_bps_2026_27(fms.id) c
  where fms.match_id=p_match_id;

  select max(bps) into top1 from public.football_fpl_bps_shadow where match_id=p_match_id;
  select max(bps) into top2 from public.football_fpl_bps_shadow where match_id=p_match_id and bps<top1;
  select max(bps) into top3 from public.football_fpl_bps_shadow where match_id=p_match_id and bps<coalesce(top2,top1);

  if top1 is not null then
    if (select count(*) from public.football_fpl_bps_shadow where match_id=p_match_id and bps=top1)>=2 then
      update public.football_fpl_bps_shadow set bonus=3 where match_id=p_match_id and bps=top1;
      if top2 is not null then update public.football_fpl_bps_shadow set bonus=1 where match_id=p_match_id and bps=top2; end if;
    elsif top2 is not null and (select count(*) from public.football_fpl_bps_shadow where match_id=p_match_id and bps=top2)>=2 then
      update public.football_fpl_bps_shadow set bonus=3 where match_id=p_match_id and bps=top1;
      update public.football_fpl_bps_shadow set bonus=2 where match_id=p_match_id and bps=top2;
    else
      update public.football_fpl_bps_shadow set bonus=3 where match_id=p_match_id and bps=top1;
      if top2 is not null then update public.football_fpl_bps_shadow set bonus=2 where match_id=p_match_id and bps=top2; end if;
      if top3 is not null then update public.football_fpl_bps_shadow set bonus=1 where match_id=p_match_id and bps=top3; end if;
    end if;
  end if;

  select count(*) into affected from public.football_fpl_bps_shadow where match_id=p_match_id;
  return affected;
end;
$$;

revoke all on function public.calculate_fpl_bps_2026_27(uuid) from public, anon;
grant execute on function public.calculate_fpl_bps_2026_27(uuid) to authenticated, service_role;
revoke all on function public.refresh_fpl_bps_shadow_for_match(uuid) from public, anon, authenticated;
grant execute on function public.refresh_fpl_bps_shadow_for_match(uuid) to service_role;
