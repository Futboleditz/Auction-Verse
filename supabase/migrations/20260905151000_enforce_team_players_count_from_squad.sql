create or replace function public.enforce_team_players_count_from_squad()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_count int;
  v_max int;
begin
  if new.id is null then
    return new;
  end if;

  select count(*)::int into v_count
  from public.squad_members
  where team_id = new.id;

  select l.max_squad_size into v_max
  from public.leagues l
  where l.id = new.league_id;

  new.players_count := coalesce(v_count, 0);
  new.all_slots_filled := (v_max is not null and coalesce(v_count, 0) >= v_max);
  return new;
end;
$$;

drop trigger if exists trg_enforce_team_players_count_from_squad on public.teams;
create trigger trg_enforce_team_players_count_from_squad
before insert or update of players_count, all_slots_filled on public.teams
for each row execute function public.enforce_team_players_count_from_squad();
