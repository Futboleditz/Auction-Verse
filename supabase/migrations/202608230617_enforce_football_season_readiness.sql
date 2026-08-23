create or replace function public.guard_football_season_activation()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_bad_team record;
begin
  if new.sport::text <> 'FOOTBALL' or new.status::text <> 'SEASON_ACTIVE' or old.status::text = 'SEASON_ACTIVE' then
    return new;
  end if;

  select t.id,t.team_name,
         count(sm.id) as squad_count,
         count(*) filter (where sm.leadership_role::text='CAPTAIN') as captain_count,
         count(*) filter (where sm.leadership_role::text='VICE_CAPTAIN') as vice_count
  into v_bad_team
  from teams t
  left join squad_members sm on sm.team_id=t.id
  where t.league_id=new.id
  group by t.id,t.team_name
  having count(sm.id) < new.max_squad_size
      or count(*) filter (where sm.leadership_role::text='CAPTAIN') <> 1
      or count(*) filter (where sm.leadership_role::text='VICE_CAPTAIN') <> 1
  order by t.team_name
  limit 1;

  if found then
    raise exception 'Cannot activate football season: team % is not ready (squad %, captain %, vice-captain %).',
      v_bad_team.team_name,v_bad_team.squad_count,v_bad_team.captain_count,v_bad_team.vice_count
      using errcode='P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_football_season_activation on public.leagues;
create trigger trg_guard_football_season_activation
before update of status on public.leagues
for each row execute function public.guard_football_season_activation();
