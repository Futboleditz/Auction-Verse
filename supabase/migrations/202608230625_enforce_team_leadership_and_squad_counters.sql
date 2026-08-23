create unique index if not exists squad_members_one_captain_per_team_uidx
on public.squad_members(team_id)
where leadership_role='CAPTAIN'::squad_role;

create unique index if not exists squad_members_one_vice_captain_per_team_uidx
on public.squad_members(team_id)
where leadership_role='VICE_CAPTAIN'::squad_role;

create or replace function public.sync_team_squad_counters()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  v_count int;
  v_max int;
begin
  if tg_op <> 'DELETE' and new.team_id is not null then
    select count(*)::int into v_count from squad_members where team_id=new.team_id;
    select l.max_squad_size into v_max from teams t join leagues l on l.id=t.league_id where t.id=new.team_id;
    update teams set players_count=v_count, all_slots_filled=(v_max is not null and v_count>=v_max), updated_at=now() where id=new.team_id;
  end if;
  if tg_op <> 'INSERT' and old.team_id is not null and (tg_op='DELETE' or new.team_id is distinct from old.team_id) then
    select count(*)::int into v_count from squad_members where team_id=old.team_id;
    select l.max_squad_size into v_max from teams t join leagues l on l.id=t.league_id where t.id=old.team_id;
    update teams set players_count=v_count, all_slots_filled=(v_max is not null and v_count>=v_max), updated_at=now() where id=old.team_id;
  end if;
  return coalesce(new,old);
end;
$$;

drop trigger if exists trg_sync_team_squad_counters on public.squad_members;
create trigger trg_sync_team_squad_counters
after insert or delete or update of team_id on public.squad_members
for each row execute function public.sync_team_squad_counters();
