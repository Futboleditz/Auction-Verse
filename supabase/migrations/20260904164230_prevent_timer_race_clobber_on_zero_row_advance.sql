create or replace function public.process_expired_live_auctions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_team public.teams%rowtype;
  v_insert_count integer;
  v_update_count integer;
  v_next_player uuid;
  v_processed integer := 0;
begin
  perform set_config('auctionverse.server_context','1',true);

  for r in
    select s.*, l.base_player_price, l.max_squad_size, l.status as league_status
    from public.auction_sessions s
    join public.leagues l on l.id = s.league_id
    where l.status = 'LIVE_AUCTION'
      and s.player_status in ('ON_BLOCK','UNSOLD')
      and coalesce(s.is_paused,false) = false
      and s.current_player_id is not null
      and s.timer_expires_at is not null
      and s.timer_expires_at <= now()
    order by s.timer_expires_at
    for update of s skip locked
  loop
    begin
      v_insert_count := 0;
      v_update_count := 0;
      v_next_player := null;

      if r.highest_bidder_team_id is not null then
        select * into v_team
        from public.teams
        where id = r.highest_bidder_team_id
          and league_id = r.league_id
        for update;

        if found
           and coalesce(v_team.remaining_budget,0) >= coalesce(r.current_bid,0)
           and coalesce(v_team.players_count,0) < r.max_squad_size then
          insert into public.squad_members (
            league_id, team_id, player_id, acquired_price, leadership_role, acquired_at
          )
          select r.league_id, r.highest_bidder_team_id, r.current_player_id,
                 r.current_bid, 'NONE', now()
          where not exists (
            select 1 from public.squad_members sm
            where sm.league_id = r.league_id
              and sm.player_id = r.current_player_id
          );

          get diagnostics v_insert_count = row_count;

          if v_insert_count > 0 then
            update public.teams
            set remaining_budget = greatest(0, remaining_budget - r.current_bid),
                players_count = players_count + 1,
                updated_at = now()
            where id = r.highest_bidder_team_id;
          end if;
        else
          raise warning 'Expired auction % had an invalid winning team/budget/squad state; advancing player without pausing', r.id;
        end if;
      end if;

      update public.auction_sessions
      set current_player_id = null,
          current_bid = coalesce(r.base_player_price,1),
          highest_bidder_team_id = null,
          player_status = 'ON_BLOCK',
          timer_seconds = 30,
          timer_expires_at = now() + interval '30 seconds',
          is_paused = false,
          updated_at = now()
      where id = r.id
        and current_player_id = r.current_player_id
        and timer_expires_at <= now()
      returning current_player_id into v_next_player;

      get diagnostics v_update_count = row_count;

      -- If another actor already advanced the auction, the guarded UPDATE
      -- affects zero rows. Do not treat that as "no next player" and do not
      -- overwrite the newer live session state.
      if v_update_count = 0 then
        continue;
      end if;

      if v_next_player is null then
        update public.auction_sessions
        set current_bid = 0,
            highest_bidder_team_id = null,
            player_status = 'UNSOLD',
            timer_expires_at = null,
            is_paused = false,
            updated_at = now()
        where id = r.id
          and current_player_id is null;
      end if;

      v_processed := v_processed + 1;
    exception when others then
      raise warning 'process_expired_live_auctions retrying session % after error: %', r.id, sqlerrm;
    end;
  end loop;

  perform set_config('auctionverse.server_context','0',true);
  return v_processed;
end;
$$;
