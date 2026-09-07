create or replace function public.normalize_football_person_name(p_name text)
returns text
language sql
immutable
set search_path = public
as $$
  select regexp_replace(
    lower(translate(coalesce(p_name,''),
      'áàäâãåéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÅÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ',
      'aaaaaaeeeeiiiiooooouuuuncAAAAAAEEEEIIIIOOOOOUUUUNC')),
    '[^a-z0-9]+','','g'
  );
$$;

create or replace function public.canonicalize_football_match_stat_player()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_competition_id uuid;
  v_candidate uuid;
  v_candidate_count integer;
begin
  select fp.name, fm.competition_id
    into v_name, v_competition_id
  from public.football_players fp
  join public.football_matches fm on fm.id = new.match_id
  where fp.id = new.player_id;

  if v_name is null or v_competition_id is null then
    return new;
  end if;

  select count(distinct cand.id), (array_agg(distinct cand.id))[1]
    into v_candidate_count, v_candidate
  from public.football_players cand
  join public.football_teams ct on ct.id = cand.team_id
  where ct.competition_id = v_competition_id
    and public.normalize_football_person_name(cand.name) = public.normalize_football_person_name(v_name)
    and exists (select 1 from public.squad_members sm where sm.player_id = cand.id);

  if v_candidate_count = 1 and v_candidate is distinct from new.player_id then
    new.player_id := v_candidate;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_canonicalize_football_match_stat_player on public.football_match_stats;
create trigger trg_canonicalize_football_match_stat_player
before insert or update of player_id, match_id on public.football_match_stats
for each row execute function public.canonicalize_football_match_stat_player();

with candidate_map as (
  select fms.id as stat_id,
         (array_agg(distinct cand.id))[1] as canonical_player_id,
         count(distinct cand.id) as candidate_count
  from public.football_match_stats fms
  join public.football_players src on src.id=fms.player_id
  join public.football_matches fm on fm.id=fms.match_id
  join public.football_players cand
    on public.normalize_football_person_name(cand.name)=public.normalize_football_person_name(src.name)
  join public.football_teams ct on ct.id=cand.team_id and ct.competition_id=fm.competition_id
  where exists (select 1 from public.squad_members sm where sm.player_id=cand.id)
  group by fms.id
), safe_map as (
  select cm.stat_id,cm.canonical_player_id
  from candidate_map cm
  join public.football_match_stats srcrow on srcrow.id=cm.stat_id
  where cm.candidate_count=1
    and cm.canonical_player_id<>srcrow.player_id
    and not exists (
      select 1 from public.football_match_stats existing
      where existing.match_id=srcrow.match_id
        and existing.player_id=cm.canonical_player_id
        and existing.id<>srcrow.id
    )
)
update public.football_match_stats fms
set player_id=sm.canonical_player_id
from safe_map sm
where fms.id=sm.stat_id;

select public.recalculate_all_football_fantasy_points();
