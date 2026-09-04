create or replace function public.assign_default_bgmi_trial_tournament()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.sport = 'BGMI' and new.esports_tournament_id is null then
    select id into new.esports_tournament_id
    from public.esports_tournaments
    where sport = 'BGMI'
      and source_key = 'bgms-2026'
      and is_launch_available = true
    limit 1;
  end if;
  return new;
end;
$$;

create or replace function public.seed_bgmi_trial_player_pool()
returns trigger
language plpgsql
security definer
set search_path = public
as $$;
begin
  if new.sport = 'BGMI' and new.esports_tournament_id is not null then
    insert into public.league_player_pool (league_id, player_id, selected_by)
    select new.id, etp.player_id, new.commissioner_id
    from public.esports_tournament_players etp
    where etp.tournament_id = new.esports_tournament_id
      and etp.is_current = true
    on conflict (league_id, player_id) do nothing;

    update public.leagues
    set player_pool_configured = exists (
      select 1 from public.league_player_pool p where p.league_id = new.id
    )
    where id = new.id;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_assign_default_bgmi_trial_tournament on public.leagues;
create trigger trg_assign_default_bgmi_trial_tournament
before insert on public.leagues
for each row
execute function public.assign_default_bgmi_trial_tournament();

drop trigger if exists trg_seed_bgmi_trial_player_pool on public.leagues;
create trigger trg_seed_bgmi_trial_player_pool
after insert on public.leagues
for each row
execute function public.seed_bgmi_trial_player_pool();
