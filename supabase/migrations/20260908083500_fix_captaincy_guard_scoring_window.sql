create or replace function public.guard_football_squad_selection_after_kickoff()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_competition uuid;
  v_real_team uuid;
  v_latest_match uuid;
  v_blocking_match uuid;
  v_league_status text;
  v_leadership_selection_open boolean;
begin
  if new.leadership_role is not distinct from old.leadership_role
     and new.is_active_lineup is not distinct from old.is_active_lineup then
    return new;
  end if;

  select l.football_competition_id,
         fp.team_id,
         l.status::text,
         coalesce(l.leadership_selection_open,false)
  into v_competition,
       v_real_team,
       v_league_status,
       v_leadership_selection_open
  from public.leagues l
  join public.football_players fp on fp.id = new.player_id
  where l.id = new.league_id and l.sport::text='FOOTBALL';

  if v_competition is null or v_real_team is null then
    return new;
  end if;

  if v_league_status is distinct from 'SEASON_ACTIVE'
     or v_leadership_selection_open then
    return new;
  end if;

  -- Only freeze/check fixtures that actually belong to this fantasy league's
  -- scoring window and where this squad member was already owned at kickoff.
  -- Historical provider matches from before scoring_start_at, and matches from
  -- before the player was acquired, must never block a future C/VC change.
  select fm.id into v_latest_match
  from public.football_matches fm
  join public.leagues l on l.id=new.league_id
  where fm.competition_id=v_competition
    and (fm.home_team_id=v_real_team or fm.away_team_id=v_real_team)
    and fm.match_date <= now()
    and (l.scoring_start_at is null or fm.match_date >= l.scoring_start_at)
    and coalesce(new.acquired_at, '-infinity'::timestamptz) <= fm.match_date
    and upper(coalesce(fm.status,'')) not in ('SCHEDULED','TIMED','POSTPONED','CANCELLED')
  order by fm.match_date desc
  limit 1;

  if v_latest_match is not null then
    perform public.ensure_football_team_match_selection_snapshot(v_latest_match,new.league_id,new.team_id);
  end if;

  select fm.id into v_blocking_match
  from public.football_matches fm
  join public.leagues l on l.id=new.league_id
  where fm.competition_id=v_competition
    and (fm.home_team_id=v_real_team or fm.away_team_id=v_real_team)
    and fm.match_date <= now()
    and (l.scoring_start_at is null or fm.match_date >= l.scoring_start_at)
    and coalesce(new.acquired_at, '-infinity'::timestamptz) <= fm.match_date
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
    raise exception 'Selection is locked for this player because their current scoring fixture has already kicked off.' using errcode='P0001';
  end if;

  return new;
end;
$function$;
