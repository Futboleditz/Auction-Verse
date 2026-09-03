-- Persistent head-to-head matchdays for private Football fantasy leagues.
-- Scores are derived exclusively from football_fantasy_points.credited_points,
-- which already contains the locked TOP_11/ALL_PLAYERS and C/VC snapshots.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.football_h2h_matchups (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  round integer not null check (round > 0),
  gameweek integer not null check (gameweek > 0),
  home_team_id uuid not null references public.teams(id) on delete cascade,
  away_team_id uuid references public.teams(id) on delete cascade,
  home_fantasy_score numeric(12, 2) not null default 0,
  away_fantasy_score numeric(12, 2) not null default 0,
  winner_team_id uuid references public.teams(id) on delete set null,
  result text check (result is null or result in ('HOME_WIN', 'AWAY_WIN', 'DRAW', 'BYE')),
  status text not null default 'PENDING' check (status in ('PENDING', 'LIVE', 'COMPLETED', 'BYE')),
  is_bye boolean not null default false,
  is_finalized boolean not null default false,
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint football_h2h_distinct_teams check (away_team_id is null or home_team_id <> away_team_id),
  constraint football_h2h_bye_shape check (
    (is_bye and away_team_id is null and status = 'BYE' and result = 'BYE')
    or
    (not is_bye and away_team_id is not null and status <> 'BYE' and result is distinct from 'BYE')
  ),
  constraint football_h2h_winner_is_participant check (
    winner_team_id is null or winner_team_id = home_team_id or winner_team_id = away_team_id
  ),
  constraint football_h2h_finalization_timestamp check (
    (is_finalized and finalized_at is not null) or (not is_finalized and finalized_at is null)
  ),
  unique (league_id, gameweek, home_team_id, away_team_id)
);

create unique index football_h2h_matchups_pair_per_gameweek_uidx
  on public.football_h2h_matchups (
    league_id,
    gameweek,
    least(home_team_id::text, away_team_id::text),
    greatest(home_team_id::text, away_team_id::text)
  )
  where away_team_id is not null;

create unique index football_h2h_matchups_bye_per_gameweek_uidx
  on public.football_h2h_matchups (league_id, gameweek, home_team_id)
  where is_bye;

create index football_h2h_matchups_league_gameweek_idx
  on public.football_h2h_matchups (league_id, gameweek);

create index football_h2h_matchups_home_team_idx
  on public.football_h2h_matchups (home_team_id, league_id);

create index football_h2h_matchups_away_team_idx
  on public.football_h2h_matchups (away_team_id, league_id)
  where away_team_id is not null;

create index if not exists teams_league_manager_h2h_access_idx
  on public.teams (league_id, manager_id);

create index if not exists football_matches_competition_gameweek_h2h_idx
  on public.football_matches (competition_id, gameweek)
  where gameweek is not null;

create index if not exists football_fantasy_points_h2h_score_idx
  on public.football_fantasy_points (league_id, team_id, match_id);

alter table public.football_h2h_matchups enable row level security;

revoke all on table public.football_h2h_matchups from public, anon, authenticated;
grant select on table public.football_h2h_matchups to authenticated;

create policy football_h2h_matchups_select_league_members
  on public.football_h2h_matchups
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.leagues l
      where l.id = football_h2h_matchups.league_id
        and l.commissioner_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.teams t
      where t.league_id = football_h2h_matchups.league_id
        and t.manager_id = (select auth.uid())
    )
  );

create or replace function private.generate_football_h2h_schedule(
  p_league_id uuid,
  p_rebuild_preseason boolean default false
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_league public.leagues%rowtype;
  v_team_ids uuid[];
  v_rotation uuid[];
  v_team_count integer;
  v_slot_count integer;
  v_cycle_rounds integer;
  v_start_gameweek integer;
  v_last_gameweek integer;
  v_existing_last integer;
  v_gameweek integer;
  v_cycle integer;
  v_round_in_cycle integer;
  v_pair integer;
  v_left uuid;
  v_right uuid;
  v_home uuid;
  v_away uuid;
  v_inserted integer := 0;
  v_rows integer := 0;
begin
  select * into v_league
  from public.leagues
  where id = p_league_id and sport::text = 'FOOTBALL';

  if not found or v_league.football_competition_id is null then
    return 0;
  end if;

  -- Before activation, membership changes may rebuild an unplayed schedule.
  -- Once active, the teams already present in stored fixtures are frozen; a late
  -- joiner remains eligible for Overall and enters H2H in the next season.
  if p_rebuild_preseason
     and v_league.status::text in ('UPCOMING', 'LIVE_AUCTION')
     and exists (
       select 1
       from public.teams t
       where t.league_id = p_league_id
         and not exists (
           select 1
           from public.football_h2h_matchups h
           where h.league_id = p_league_id
             and (h.home_team_id = t.id or h.away_team_id = t.id)
         )
     ) then
    delete from public.football_h2h_matchups where league_id = p_league_id;
  end if;

  select max(gameweek) into v_existing_last
  from public.football_h2h_matchups
  where league_id = p_league_id;

  if v_existing_last is null then
    select array_agg(t.id order by t.created_at, t.id)
    into v_team_ids
    from public.teams t
    where t.league_id = p_league_id;
  else
    select array_agg(q.team_id order by q.team_id)
    into v_team_ids
    from (
      select home_team_id as team_id
      from public.football_h2h_matchups
      where league_id = p_league_id
      union
      select away_team_id
      from public.football_h2h_matchups
      where league_id = p_league_id and away_team_id is not null
    ) q;
  end if;

  v_team_count := coalesce(array_length(v_team_ids, 1), 0);
  if v_team_count < 2 then
    return 0;
  end if;

  if v_team_count % 2 = 1 then
    v_team_ids := array_append(v_team_ids, null::uuid);
  end if;

  v_slot_count := array_length(v_team_ids, 1);
  v_cycle_rounds := v_slot_count - 1;

  select coalesce(
    min(fm.gameweek) filter (
      where v_league.scoring_start_at is null or fm.match_date >= v_league.scoring_start_at
    ),
    min(fm.gameweek),
    1
  )
  into v_start_gameweek
  from public.football_matches fm
  where fm.competition_id = v_league.football_competition_id
    and fm.gameweek is not null;

  select greatest(
    coalesce(max(fm.gameweek), v_start_gameweek + v_cycle_rounds - 1),
    v_start_gameweek + v_cycle_rounds - 1
  )
  into v_last_gameweek
  from public.football_matches fm
  where fm.competition_id = v_league.football_competition_id
    and fm.gameweek is not null;

  for v_gameweek in v_start_gameweek..v_last_gameweek loop
    if v_existing_last is not null and v_gameweek <= v_existing_last then
      continue;
    end if;

    v_cycle := ((v_gameweek - v_start_gameweek) / v_cycle_rounds);
    v_round_in_cycle := ((v_gameweek - v_start_gameweek) % v_cycle_rounds) + 1;
    v_rotation := v_team_ids;

    for i in 2..v_round_in_cycle loop
      v_rotation := array_cat(
        array[v_rotation[1], v_rotation[v_slot_count]],
        v_rotation[2:v_slot_count - 1]
      );
    end loop;

    for v_pair in 1..(v_slot_count / 2) loop
      v_left := v_rotation[v_pair];
      v_right := v_rotation[v_slot_count + 1 - v_pair];

      if v_left is null or v_right is null then
        v_home := coalesce(v_left, v_right);
        insert into public.football_h2h_matchups (
          league_id, round, gameweek, home_team_id, away_team_id,
          status, result, is_bye, is_finalized, finalized_at
        ) values (
          p_league_id, v_gameweek, v_gameweek, v_home, null,
          'BYE', 'BYE', true, true, now()
        ) on conflict do nothing;
      else
        -- Alternate home/away across rounds and repeat cycles.
        if (v_round_in_cycle + v_pair + v_cycle) % 2 = 0 then
          v_home := v_left;
          v_away := v_right;
        else
          v_home := v_right;
          v_away := v_left;
        end if;

        insert into public.football_h2h_matchups (
          league_id, round, gameweek, home_team_id, away_team_id
        ) values (
          p_league_id, v_gameweek, v_gameweek, v_home, v_away
        ) on conflict do nothing;
      end if;

      get diagnostics v_rows = row_count;
      v_inserted := v_inserted + v_rows;
    end loop;
  end loop;

  return v_inserted;
end;
$$;

revoke all on function private.generate_football_h2h_schedule(uuid, boolean)
  from public, anon, authenticated;
grant execute on function private.generate_football_h2h_schedule(uuid, boolean)
  to service_role;

create or replace function private.refresh_football_h2h_scores(
  p_league_id uuid,
  p_allow_finalize boolean
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_competition_id uuid;
  v_updated integer := 0;
  v_rows integer := 0;
begin
  select football_competition_id into v_competition_id
  from public.leagues
  where id = p_league_id and sport::text = 'FOOTBALL';

  if v_competition_id is null then
    return 0;
  end if;

  with matchup_scores as (
    select
      h.id,
      coalesce((
        select sum(coalesce(ffp.credited_points, ffp.base_points * coalesce(ffp.multiplier_snapshot, 1), 0))
        from public.football_fantasy_points ffp
        join public.football_matches fm on fm.id = ffp.match_id
        where ffp.league_id = h.league_id and ffp.team_id = h.home_team_id
          and fm.competition_id = v_competition_id and fm.gameweek = h.gameweek
      ), 0)::numeric(12, 2) as home_score,
      coalesce((
        select sum(coalesce(ffp.credited_points, ffp.base_points * coalesce(ffp.multiplier_snapshot, 1), 0))
        from public.football_fantasy_points ffp
        join public.football_matches fm on fm.id = ffp.match_id
        where ffp.league_id = h.league_id and ffp.team_id = h.away_team_id
          and fm.competition_id = v_competition_id and fm.gameweek = h.gameweek
      ), 0)::numeric(12, 2) as away_score,
      exists (
        select 1
        from public.football_fantasy_points ffp
        join public.football_matches fm on fm.id = ffp.match_id
        where ffp.league_id = h.league_id and fm.competition_id = v_competition_id
          and fm.gameweek = h.gameweek
      ) as has_points
    from public.football_h2h_matchups h
    where h.league_id = p_league_id
      and not h.is_bye
      and not h.is_finalized
  )
  update public.football_h2h_matchups h
  set
    home_fantasy_score = s.home_score,
    away_fantasy_score = s.away_score,
    status = case when s.has_points then 'LIVE' else 'PENDING' end,
    updated_at = now()
  from matchup_scores s
  where h.id = s.id
    and (
      h.home_fantasy_score is distinct from s.home_score
      or h.away_fantasy_score is distinct from s.away_score
      or h.status is distinct from (case when s.has_points then 'LIVE' else 'PENDING' end)
    );

  get diagnostics v_rows = row_count;
  v_updated := v_updated + v_rows;

  if p_allow_finalize then
    update public.football_h2h_matchups h
    set
      winner_team_id = case
        when h.home_fantasy_score > h.away_fantasy_score then h.home_team_id
        when h.away_fantasy_score > h.home_fantasy_score then h.away_team_id
        else null
      end,
      result = case
        when h.home_fantasy_score > h.away_fantasy_score then 'HOME_WIN'
        when h.away_fantasy_score > h.home_fantasy_score then 'AWAY_WIN'
        else 'DRAW'
      end,
      status = 'COMPLETED',
      is_finalized = true,
      finalized_at = now(),
      updated_at = now()
    where h.league_id = p_league_id
      and not h.is_bye
      and not h.is_finalized
      and exists (
        select 1
        from public.football_fantasy_points ffp
        join public.football_matches fm on fm.id = ffp.match_id
        where ffp.league_id = h.league_id
          and fm.competition_id = v_competition_id
          and fm.gameweek = h.gameweek
      )
      and exists (
        select 1 from public.football_matches fm
        where fm.competition_id = v_competition_id and fm.gameweek = h.gameweek
      )
      and not exists (
        select 1 from public.football_matches fm
        where fm.competition_id = v_competition_id
          and fm.gameweek = h.gameweek
          and upper(trim(coalesce(fm.status, ''))) not in (
            'FINISHED', 'COMPLETED', 'FT', 'AET', 'PEN', 'ENDED', 'MATCH FINISHED', 'AWARDED'
          )
      )
      and not exists (
        select 1
        from public.football_matches fm
        cross join lateral (
          values (h.home_team_id), (h.away_team_id)
        ) participant(team_id)
        where fm.competition_id = v_competition_id
          and fm.gameweek = h.gameweek
          and not exists (
            select 1
            from public.football_team_match_selection_snapshots snap
            where snap.match_id = fm.id
              and snap.league_id = h.league_id
              and snap.team_id = participant.team_id
          )
      );

    get diagnostics v_rows = row_count;
    v_updated := v_updated + v_rows;
  end if;

  return v_updated;
end;
$$;

revoke all on function private.refresh_football_h2h_scores(uuid, boolean)
  from public, anon, authenticated;
grant execute on function private.refresh_football_h2h_scores(uuid, boolean)
  to service_role;

create or replace function public.refresh_football_h2h(p_league_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.leagues l
    where l.id = p_league_id
      and l.sport::text = 'FOOTBALL'
      and (
        l.commissioner_id = (select auth.uid())
        or exists (
          select 1 from public.teams t
          where t.league_id = l.id and t.manager_id = (select auth.uid())
        )
      )
  ) then
    raise exception 'Not authorized for this Football league' using errcode = '42501';
  end if;

  perform private.generate_football_h2h_schedule(p_league_id, true);
  return private.refresh_football_h2h_scores(p_league_id, true);
end;
$$;

revoke all on function public.refresh_football_h2h(uuid) from public, anon;
grant execute on function public.refresh_football_h2h(uuid) to authenticated, service_role;

create or replace function private.on_football_h2h_team_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.generate_football_h2h_schedule(new.league_id, true);
  return new;
end;
$$;

create or replace function private.on_football_h2h_league_activation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.sport::text = 'FOOTBALL'
     and new.status::text = 'SEASON_ACTIVE'
     and old.status is distinct from new.status then
    perform private.generate_football_h2h_schedule(new.id, false);
  end if;
  return new;
end;
$$;

create or replace function private.on_football_h2h_fixture_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_league_id uuid;
begin
  for v_league_id in
    select l.id from public.leagues l
    where l.sport::text = 'FOOTBALL'
      and l.football_competition_id = new.competition_id
  loop
    perform private.generate_football_h2h_schedule(v_league_id, false);
    perform private.refresh_football_h2h_scores(v_league_id, false);
  end loop;
  return new;
end;
$$;

create or replace function private.guard_finalized_football_h2h_matchup()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_finalized and (
    new.home_fantasy_score is distinct from old.home_fantasy_score
    or new.away_fantasy_score is distinct from old.away_fantasy_score
    or new.winner_team_id is distinct from old.winner_team_id
    or new.result is distinct from old.result
    or new.status is distinct from old.status
    or new.home_team_id is distinct from old.home_team_id
    or new.away_team_id is distinct from old.away_team_id
    or new.gameweek is distinct from old.gameweek
  ) then
    raise exception 'Finalized H2H matchups are immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_football_h2h_team_change on public.teams;
create trigger trg_football_h2h_team_change
after insert on public.teams
for each row execute function private.on_football_h2h_team_change();

drop trigger if exists trg_football_h2h_league_activation on public.leagues;
create trigger trg_football_h2h_league_activation
after update of status on public.leagues
for each row execute function private.on_football_h2h_league_activation();

drop trigger if exists trg_football_h2h_fixture_change on public.football_matches;
create trigger trg_football_h2h_fixture_change
after insert or update of competition_id, gameweek, status on public.football_matches
for each row execute function private.on_football_h2h_fixture_change();

drop trigger if exists trg_guard_finalized_football_h2h_matchup on public.football_h2h_matchups;
create trigger trg_guard_finalized_football_h2h_matchup
before update on public.football_h2h_matchups
for each row execute function private.guard_finalized_football_h2h_matchup();

create or replace view public.football_h2h_standings
with (security_invoker = true)
as
with participants as (
  select league_id, home_team_id as team_id from public.football_h2h_matchups
  union
  select league_id, away_team_id from public.football_h2h_matchups where away_team_id is not null
), totals as (
  select
    p.league_id,
    p.team_id,
    count(h.id) filter (where h.is_finalized and not h.is_bye)::integer as played,
    count(h.id) filter (where h.is_finalized and not h.is_bye and h.winner_team_id = p.team_id)::integer as won,
    count(h.id) filter (where h.is_finalized and not h.is_bye and h.result = 'DRAW')::integer as drawn,
    count(h.id) filter (
      where h.is_finalized and not h.is_bye and h.winner_team_id is not null and h.winner_team_id <> p.team_id
    )::integer as lost,
    coalesce(sum(case
      when h.is_finalized and not h.is_bye and h.home_team_id = p.team_id then h.home_fantasy_score
      when h.is_finalized and not h.is_bye and h.away_team_id = p.team_id then h.away_fantasy_score
      else 0 end), 0)::numeric(12, 2) as fantasy_points_for,
    coalesce(sum(case
      when h.is_finalized and not h.is_bye and h.home_team_id = p.team_id then h.away_fantasy_score
      when h.is_finalized and not h.is_bye and h.away_team_id = p.team_id then h.home_fantasy_score
      else 0 end), 0)::numeric(12, 2) as fantasy_points_against,
    (
      count(h.id) filter (where h.is_finalized and not h.is_bye and h.winner_team_id = p.team_id) * 3
      + count(h.id) filter (where h.is_finalized and not h.is_bye and h.result = 'DRAW')
    )::integer as h2h_points
  from participants p
  left join public.football_h2h_matchups h
    on h.league_id = p.league_id
   and (h.home_team_id = p.team_id or h.away_team_id = p.team_id)
  group by p.league_id, p.team_id
), ranked as (
  select
    t.*,
    (t.fantasy_points_for - t.fantasy_points_against)::numeric(12, 2) as fantasy_points_difference
  from totals t
)
select
  row_number() over (
    partition by r.league_id
    order by r.h2h_points desc,
      (r.fantasy_points_for - r.fantasy_points_against) desc,
      r.fantasy_points_for desc,
      r.team_id
  )::integer as rank,
  r.league_id,
  r.team_id,
  tm.team_name,
  tm.manager_id,
  r.played,
  r.won,
  r.drawn,
  r.lost,
  r.fantasy_points_for,
  r.fantasy_points_against,
  r.fantasy_points_difference,
  r.h2h_points
from ranked r
join public.teams tm on tm.id = r.team_id;

revoke all on table public.football_h2h_standings from public, anon, authenticated;
grant select on table public.football_h2h_standings to authenticated;

comment on table public.football_h2h_matchups is
  'Persistent Football manager H2H fixtures and immutable finalized results. Late teams joining after activation are excluded from the current stored H2H schedule.';
comment on column public.football_h2h_matchups.gameweek is
  'The selected football competition gameweek; H2H round uses the same displayed number.';
comment on function public.refresh_football_h2h(uuid) is
  'Refreshes H2H scores from authoritative football_fantasy_points and finalizes only completed, fully snapshotted competition gameweeks.';

-- Backfill schedules for existing Football leagues without changing any fantasy points.
do $$
declare
  v_league_id uuid;
begin
  for v_league_id in
    select l.id
    from public.leagues l
    where l.sport::text = 'FOOTBALL'
      and l.football_competition_id is not null
      and (select count(*) from public.teams t where t.league_id = l.id) >= 2
  loop
    perform private.generate_football_h2h_schedule(v_league_id, false);
    perform private.refresh_football_h2h_scores(v_league_id, false);
  end loop;
end;
$$;
