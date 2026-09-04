update public.leagues l
set esports_tournament_id = t.id,
    updated_at = now()
from public.esports_tournaments t
where l.sport = 'BGMI'
  and l.esports_tournament_id is null
  and t.sport = 'BGMI'
  and t.source_key = 'bgms-2026';

insert into public.league_player_pool (league_id, player_id, selected_by)
select l.id, etp.player_id, l.commissioner_id
from public.leagues l
join public.esports_tournaments t on t.id = l.esports_tournament_id
join public.esports_tournament_players etp on etp.tournament_id = t.id
where l.sport = 'BGMI'
  and t.source_key = 'bgms-2026'
  and etp.is_current = true
on conflict (league_id, player_id) do nothing;

update public.leagues l
set player_pool_configured = exists (
      select 1 from public.league_player_pool p where p.league_id = l.id
    ),
    updated_at = now()
where l.sport = 'BGMI';
