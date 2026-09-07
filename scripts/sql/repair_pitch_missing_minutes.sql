-- Repair only the missing-basic-minutes parser defect using retained provider data.
-- No lineup, ownership, leadership or scoring-start snapshots are changed.
-- The existing match-stat trigger recalculates points and queues H2H settlement.
with candidates as (
  select s.id,
    (s.raw_pitch_data #>> '{pitch_advanced,minutes_played}')::integer as minutes
  from public.football_match_stats s
  where coalesce(s.minutes_played, 0) = 0
    and s.raw_pitch_data->>'provider' = 'pitch'
    and s.raw_pitch_data #>> '{pitch_advanced,minutes_played}' ~ '^[0-9]{1,3}$'
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(s.raw_pitch_data->'pitch_stats', '[]'::jsonb)) section,
           jsonb_each(coalesce(section->'stats', '{}'::jsonb)) entry
      where entry.value->>'key' = 'minutes_played'
        and entry.value #>> '{stat,value}' is not null
    )
)
update public.football_match_stats s
set minutes_played = c.minutes,
    clean_sheet = c.minutes >= 60 and s.conceded_goals = 0,
    raw_pitch_data = jsonb_set(s.raw_pitch_data, '{minutesPlayed}', to_jsonb(c.minutes))
from candidates c
where s.id = c.id and c.minutes > 0
returning s.id, s.match_id, s.player_id, s.minutes_played, s.clean_sheet;
