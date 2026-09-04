create table if not exists public.esports_tournaments (
  id uuid primary key default gen_random_uuid(),
  sport text not null check (sport in ('BGMI','FREE_FIRE')),
  provider text not null,
  source_key text not null,
  name text not null,
  source_url text,
  starts_on date,
  ends_on date,
  status text not null default 'UPCOMING' check (status in ('UPCOMING','LIVE','COMPLETED')),
  is_launch_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, sport, source_key)
);

create table if not exists public.esports_tournament_players (
  tournament_id uuid not null references public.esports_tournaments(id) on delete cascade,
  player_id uuid not null references public.sport_players(id) on delete cascade,
  provider text not null,
  source_player_key text not null,
  source_team_key text,
  source_team_name text,
  source_role text,
  is_current boolean not null default true,
  last_seen_at timestamptz not null default now(),
  primary key (tournament_id, player_id),
  unique (tournament_id, provider, source_player_key)
);

create index if not exists esports_tournament_players_current_idx on public.esports_tournament_players (tournament_id, is_current, player_id);

alter table public.esports_tournaments enable row level security;
alter table public.esports_tournament_players enable row level security;
grant select on public.esports_tournaments to authenticated;
grant select on public.esports_tournament_players to authenticated;
create policy "Authenticated users can read esports tournaments" on public.esports_tournaments for select to authenticated using (true);
create policy "Authenticated users can read esports tournament players" on public.esports_tournament_players for select to authenticated using (true);

alter table public.leagues add column if not exists esports_tournament_id uuid references public.esports_tournaments(id) on delete set null;

alter table public.league_player_pool drop constraint if exists league_player_pool_player_id_fkey;
alter table public.auction_player_queue drop constraint if exists auction_player_queue_player_id_fkey;
alter table public.auction_bids drop constraint if exists auction_bids_player_id_fkey;

create or replace function public.validate_cross_sport_player_reference()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_sport text;
begin
  select l.sport::text into v_sport from public.leagues l where l.id = new.league_id;
  if v_sport is null then raise exception 'League not found'; end if;
  if v_sport = 'FOOTBALL' then
    if not exists (select 1 from public.football_players fp where fp.id = new.player_id) then raise exception 'Player does not belong to the football player catalog'; end if;
  elsif v_sport in ('BGMI','FREE_FIRE','CRICKET') then
    if not exists (select 1 from public.sport_players sp where sp.id = new.player_id and sp.sport = v_sport) then raise exception 'Player does not belong to the % player catalog', v_sport; end if;
  else
    raise exception 'Unsupported league sport: %', v_sport;
  end if;
  return new;
end;
$$;
revoke all on function public.validate_cross_sport_player_reference() from public;

drop trigger if exists trg_validate_league_player_pool_player on public.league_player_pool;
create trigger trg_validate_league_player_pool_player before insert or update of league_id, player_id on public.league_player_pool for each row execute function public.validate_cross_sport_player_reference();
drop trigger if exists trg_validate_auction_queue_player on public.auction_player_queue;
create trigger trg_validate_auction_queue_player before insert or update of league_id, player_id on public.auction_player_queue for each row execute function public.validate_cross_sport_player_reference();
drop trigger if exists trg_validate_auction_bid_player on public.auction_bids;
create trigger trg_validate_auction_bid_player before insert or update of league_id, player_id on public.auction_bids for each row execute function public.validate_cross_sport_player_reference();

create or replace function public.save_league_player_pool(p_league_id uuid, p_player_ids uuid[])
returns integer language plpgsql security definer set search_path = public as $$
declare v_league public.leagues%rowtype; v_count integer;
begin
  select * into v_league from public.leagues where id = p_league_id;
  if not found then raise exception 'League not found'; end if;
  if v_league.commissioner_id <> auth.uid() then raise exception 'Only the commissioner can configure the player pool'; end if;
  if v_league.status::text <> 'UPCOMING' then raise exception 'Player pool is locked after the auction starts'; end if;
  if coalesce(array_length(p_player_ids, 1), 0) = 0 then raise exception 'Select at least one player'; end if;
  delete from public.league_player_pool where league_id = p_league_id;
  if v_league.sport::text = 'FOOTBALL' then
    if v_league.football_competition_id is null then raise exception 'Select a football competition first'; end if;
    insert into public.league_player_pool (league_id, player_id, selected_by)
    select p_league_id, fp.id, auth.uid() from public.football_players fp join public.football_player_competitions fpc on fpc.player_id = fp.id
    where fpc.competition_id = v_league.football_competition_id and fp.in_current_squad = true and fp.id = any(p_player_ids) on conflict do nothing;
  elsif v_league.sport::text in ('BGMI','FREE_FIRE') then
    if v_league.esports_tournament_id is null then raise exception 'Select an esports tournament first'; end if;
    insert into public.league_player_pool (league_id, player_id, selected_by)
    select p_league_id, sp.id, auth.uid() from public.sport_players sp
    join public.esports_tournament_players etp on etp.player_id = sp.id and etp.tournament_id = v_league.esports_tournament_id and etp.is_current = true
    where sp.sport = v_league.sport::text and sp.availability = 'ACTIVE' and sp.id = any(p_player_ids) on conflict do nothing;
  else
    raise exception 'Saved player pool is not configured for this sport yet';
  end if;
  get diagnostics v_count = row_count;
  if v_count = 0 then raise exception 'No valid players were selected'; end if;
  update public.leagues set player_pool_configured = true, updated_at = now() where id = p_league_id;
  return v_count;
end;
$$;

create or replace function public.ensure_auction_player_queue(p_league_id uuid, p_session_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_count int; v_pool_count int;
begin
  if auth.uid() is null or not exists (select 1 from public.leagues l where l.id = p_league_id and l.commissioner_id = auth.uid()) then raise exception 'Only the league commissioner can initialize the auction queue'; end if;
  select count(*) into v_count from public.auction_player_queue where league_id = p_league_id;
  if v_count > 0 then return; end if;
  select count(*) into v_pool_count from public.league_player_pool where league_id = p_league_id;
  if v_pool_count = 0 then raise exception 'Player pool must be saved before starting the auction'; end if;
  insert into public.auction_player_queue (league_id, auction_session_id, player_id, queue_position, status)
  select p_league_id, p_session_id, lpp.player_id, row_number() over (order by random()), 'PENDING'
  from public.league_player_pool lpp where lpp.league_id = p_league_id
    and not exists (select 1 from public.squad_members sm where sm.league_id = p_league_id and sm.player_id = lpp.player_id)
    and not exists (select 1 from public.auction_player_results ar where ar.league_id = p_league_id and ar.player_id = lpp.player_id);
end;
$$;

create or replace function public.next_auction_player_from_pool(p_league_id uuid, p_current_player_id uuid default null)
returns uuid language sql security definer set search_path = public as $$
  select lpp.player_id from public.league_player_pool lpp where lpp.league_id = p_league_id
    and (p_current_player_id is null or lpp.player_id <> p_current_player_id)
    and not exists (select 1 from public.squad_members sm where sm.league_id = p_league_id and sm.player_id = lpp.player_id)
    and not exists (select 1 from public.auction_player_results apr where apr.league_id = p_league_id and apr.player_id = lpp.player_id)
  order by random() limit 1;
$$;

create or replace function public.get_upcoming_auction_players(p_league_id uuid, p_limit integer default 4)
returns table(player_id uuid, queue_position integer, player_name text, player_role text, photo_url text, club_name text)
language sql stable security definer set search_path = public as $$
  select q.player_id, q.queue_position, coalesce(fp.name, sp.name), coalesce(fp.position, sp.role), fp.photo_url, coalesce(ft.name, sp.real_team)
  from public.auction_player_queue q join public.leagues l on l.id = q.league_id
  left join public.football_players fp on l.sport::text = 'FOOTBALL' and fp.id = q.player_id
  left join public.football_teams ft on ft.id = fp.team_id
  left join public.sport_players sp on l.sport::text <> 'FOOTBALL' and sp.id = q.player_id and sp.sport = l.sport::text
  where public.is_league_participant(p_league_id) and q.league_id = p_league_id and q.status = 'PENDING'
  order by q.queue_position limit greatest(0, least(coalesce(p_limit,4), 20));
$$;
