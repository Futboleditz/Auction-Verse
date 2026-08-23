begin;

update public.football_players
set position = case upper(trim(position))
  when 'G' then 'GK'
  when 'GK' then 'GK'
  when 'D' then 'DEF'
  when 'DEF' then 'DEF'
  when 'M' then 'MID'
  when 'MID' then 'MID'
  when 'F' then 'FWD'
  when 'FW' then 'FWD'
  when 'FWD' then 'FWD'
  else position
end
where position is not null;

create or replace function public.canonical_football_position(p_position text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_position is null or btrim(p_position) = '' then null
    when upper(btrim(p_position)) in ('G','GK','GOALKEEPER','KEEPER') then 'GK'
    when upper(btrim(p_position)) in ('D','DEF','DEFENDER','CB','LB','RB','LWB','RWB','BACK') then 'DEF'
    when upper(btrim(p_position)) in ('M','MID','MIDFIELDER','CM','CAM','CDM','LM','RM') then 'MID'
    when upper(btrim(p_position)) in ('F','FW','FWD','FORWARD','ST','STRIKER','LW','RW') then 'FWD'
    else upper(btrim(p_position))
  end;
$$;

create or replace function public.normalize_football_player_position()
returns trigger
language plpgsql
set search_path = 'public'
as $$
begin
  new.position := public.canonical_football_position(new.position);
  return new;
end;
$$;

drop trigger if exists trg_normalize_football_player_position on public.football_players;
create trigger trg_normalize_football_player_position
before insert or update of position on public.football_players
for each row execute function public.normalize_football_player_position();

alter table public.football_players
  drop constraint if exists football_players_position_canonical_check;
alter table public.football_players
  add constraint football_players_position_canonical_check
  check (position is null or position in ('GK','DEF','MID','FWD'));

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
)
returns double precision
language plpgsql
immutable
set search_path = 'public'
as $$
declare
  pts double precision := 0;
  pos text := public.canonical_football_position(p_position);
  is_gk boolean := pos = 'GK';
  is_def boolean := pos = 'DEF';
  is_mid boolean := pos = 'MID';
begin
  if coalesce(p_ruleset,'CLASSIC_FPL') = 'AUCTIONROOM_CUSTOM' then
    pts := pts + 4;
    if is_gk then pts := pts + coalesce(p_goals,0) * 100;
    elsif is_def then pts := pts + coalesce(p_goals,0) * 60;
    elsif is_mid then pts := pts + coalesce(p_goals,0) * 55;
    else pts := pts + coalesce(p_goals,0) * 50;
    end if;

    if coalesce(p_goals,0) >= 3 then pts := pts + 50;
    elsif coalesce(p_goals,0) = 2 then pts := pts + 20;
    end if;

    pts := pts + coalesce(p_assists,0) * 30;
    if coalesce(p_minutes,0) >= 60 then pts := pts + 15;
    elsif coalesce(p_minutes,0) > 0 then pts := pts + 10;
    end if;

    pts := pts - coalesce(p_penalty_misses,0) * 25;
    pts := pts - coalesce(p_own_goals,0) * 30;

    if coalesce(p_minutes,0) >= 60 and coalesce(p_clean_sheet,false) then
      if is_gk then pts := pts + 40;
      elsif is_def then pts := pts + 35;
      elsif is_mid then pts := pts + 15;
      end if;
    end if;

    if is_gk or is_def then pts := pts - coalesce(p_conceded_goals,0) * 5; end if;
    if is_gk then
      pts := pts + coalesce(p_saves,0) * 7;
      pts := pts + coalesce(p_penalty_saves,0) * 50;
    end if;

    pts := pts + coalesce(p_defensive_actions,0) * 3;
    pts := pts - coalesce(p_yellow_cards,0) * 10;
    pts := pts - coalesce(p_red_cards,0) * 50;
    return pts;
  end if;

  if coalesce(p_minutes,0) > 0 and coalesce(p_minutes,0) < 60 then pts := pts + 1;
  elsif coalesce(p_minutes,0) >= 60 then pts := pts + 2;
  end if;

  if is_gk or is_def then pts := pts + coalesce(p_goals,0) * 6;
  elsif is_mid then pts := pts + coalesce(p_goals,0) * 5;
  else pts := pts + coalesce(p_goals,0) * 4;
  end if;

  pts := pts + coalesce(p_assists,0) * 3;

  if coalesce(p_minutes,0) >= 60 and coalesce(p_clean_sheet,false) then
    if is_gk or is_def then pts := pts + 4;
    elsif is_mid then pts := pts + 1;
    end if;
  end if;

  if is_gk then
    pts := pts + floor(coalesce(p_saves,0)::numeric / 3);
    pts := pts + coalesce(p_penalty_saves,0) * 5;
  end if;

  if is_gk or is_def then
    pts := pts - floor(coalesce(p_conceded_goals,0)::numeric / 2);
  end if;

  pts := pts - coalesce(p_penalty_misses,0) * 2;
  pts := pts - coalesce(p_yellow_cards,0);
  pts := pts - coalesce(p_red_cards,0) * 3;
  pts := pts - coalesce(p_own_goals,0) * 2;
  return pts;
end;
$$;

commit;
