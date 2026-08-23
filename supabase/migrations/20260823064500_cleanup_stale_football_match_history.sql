-- Remove unsupported historical data and stale incomplete UCL qualifier rows that
-- cannot affect manager scoring because they have no fantasy-point history.
with doomed as (
  select fm.id
  from football_matches fm
  join football_competitions fc on fc.id=fm.competition_id
  where (
      fc.name='CONMEBOL Sudamericana'
      or (
        fc.name='UEFA Champions League'
        and fm.match_date < '2026-08-19T00:00:00Z'
        and (fm.home_score is null or fm.away_score is null)
      )
    )
    and not exists (
      select 1 from football_fantasy_points ffp where ffp.match_id=fm.id
    )
)
delete from football_match_stats s using doomed d where s.match_id=d.id;

with doomed as (
  select fm.id
  from football_matches fm
  join football_competitions fc on fc.id=fm.competition_id
  where (
      fc.name='CONMEBOL Sudamericana'
      or (
        fc.name='UEFA Champions League'
        and fm.match_date < '2026-08-19T00:00:00Z'
        and (fm.home_score is null or fm.away_score is null)
      )
    )
    and not exists (
      select 1 from football_fantasy_points ffp where ffp.match_id=fm.id
    )
)
delete from football_matches fm using doomed d where fm.id=d.id;
