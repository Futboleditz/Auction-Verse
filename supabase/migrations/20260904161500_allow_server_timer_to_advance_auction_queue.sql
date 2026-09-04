create or replace function public.ensure_auction_player_queue(p_league_id uuid, p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
  v_pool_count int;
  v_server_context text := current_setting('auctionverse.server_context', true);
begin
  if coalesce(v_server_context,'0') <> '1' then
    if auth.uid() is null or not exists (
      select 1 from public.leagues l
      where l.id = p_league_id and l.commissioner_id = auth.uid()
    ) then
      raise exception 'Only the league commissioner can initialize the auction queue';
    end if;
  end if;

  select count(*) into v_count
  from public.auction_player_queue
  where league_id = p_league_id;
  if v_count > 0 then return; end if;

  select count(*) into v_pool_count
  from public.league_player_pool
  where league_id = p_league_id;
  if v_pool_count = 0 then
    raise exception 'Player pool must be saved before starting the auction';
  end if;

  insert into public.auction_player_queue (
    league_id, auction_session_id, player_id, queue_position, status
  )
  select p_league_id,
         p_session_id,
         lpp.player_id,
         row_number() over (order by random()),
         'PENDING'
  from public.league_player_pool lpp
  where lpp.league_id = p_league_id
    and not exists (
      select 1 from public.squad_members sm
      where sm.league_id = p_league_id and sm.player_id = lpp.player_id
    )
    and not exists (
      select 1 from public.auction_player_results ar
      where ar.league_id = p_league_id and ar.player_id = lpp.player_id
    );
end;
$$;