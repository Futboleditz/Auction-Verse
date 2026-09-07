create or replace function public.assign_football_active_lineup_on_squad_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sport text;
  v_roster_type text;
  v_active_count integer;
begin
  select l.sport::text, l.scoring_roster_type::text
    into v_sport, v_roster_type
  from public.leagues l
  where l.id = new.league_id;

  if v_sport = 'FOOTBALL' then
    if v_roster_type = 'TOP_11' then
      select count(*) into v_active_count
      from public.squad_members sm
      where sm.team_id = new.team_id
        and sm.is_active_lineup = true;
      new.is_active_lineup := v_active_count < 11;
    else
      new.is_active_lineup := true;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_assign_football_active_lineup_on_squad_insert on public.squad_members;
create trigger trg_assign_football_active_lineup_on_squad_insert
before insert on public.squad_members
for each row execute function public.assign_football_active_lineup_on_squad_insert();

create temporary table _av_lineup_state on commit drop as
select id, leadership_selection_open
from public.leagues
where sport::text='FOOTBALL'
  and scoring_roster_type::text='TOP_11';

update public.leagues l
set leadership_selection_open = true
from _av_lineup_state s
where l.id=s.id;

with ranked as (
  select sm.id,
         row_number() over (
           partition by sm.team_id
           order by
             case sm.leadership_role::text when 'CAPTAIN' then 0 when 'VICE_CAPTAIN' then 1 else 2 end,
             sm.acquired_at asc nulls last,
             sm.id
         ) as rn
  from public.squad_members sm
  join public.leagues l on l.id = sm.league_id
  where l.sport::text = 'FOOTBALL'
    and l.scoring_roster_type::text = 'TOP_11'
)
update public.squad_members sm
set is_active_lineup = (ranked.rn <= 11)
from ranked
where sm.id = ranked.id
  and sm.is_active_lineup is distinct from (ranked.rn <= 11);

update public.leagues l
set leadership_selection_open = s.leadership_selection_open
from _av_lineup_state s
where l.id=s.id;

select public.recalculate_all_football_fantasy_points();
