create or replace function public.keep_ucl_league_phase_fixtures_visible()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  v_ucl_id uuid;
  v_is_current_pair boolean;
begin
  select id into v_ucl_id
  from public.football_competitions
  where name = 'UEFA Champions League' and season_label = '2026/27'
  limit 1;

  if v_ucl_id is null or new.competition_id is distinct from v_ucl_id then
    return new;
  end if;

  select
    exists (
      select 1 from public.football_team_competitions ftc
      where ftc.team_id = new.home_team_id
        and ftc.competition_id = v_ucl_id
        and ftc.season = '2026/27'
    )
    and exists (
      select 1 from public.football_team_competitions ftc
      where ftc.team_id = new.away_team_id
        and ftc.competition_id = v_ucl_id
        and ftc.season = '2026/27'
    )
  into v_is_current_pair;

  if not coalesce(v_is_current_pair, false) then
    new.competition_id := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_keep_ucl_league_phase_fixtures_visible on public.football_matches;
create trigger trg_keep_ucl_league_phase_fixtures_visible
before insert or update of competition_id, home_team_id, away_team_id
on public.football_matches
for each row
execute function public.keep_ucl_league_phase_fixtures_visible();

with ucl as (
  select id from public.football_competitions
  where name='UEFA Champions League' and season_label='2026/27'
  limit 1
), current_teams as (
  select ftc.team_id
  from public.football_team_competitions ftc
  join ucl on ucl.id=ftc.competition_id
  where ftc.season='2026/27'
)
update public.football_matches fm
set competition_id = null
from ucl
where fm.competition_id = ucl.id
  and (
    not exists (select 1 from current_teams ct where ct.team_id=fm.home_team_id)
    or not exists (select 1 from current_teams ct where ct.team_id=fm.away_team_id)
  );
