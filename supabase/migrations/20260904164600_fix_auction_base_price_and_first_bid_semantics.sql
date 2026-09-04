create or replace function public.normalize_auction_opening_bid()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.current_player_id is not null and new.highest_bidder_team_id is null then
      new.current_bid := 0;
    end if;
    return new;
  end if;

  if new.current_player_id is distinct from old.current_player_id
     and new.current_player_id is not null
     and new.highest_bidder_team_id is null then
    new.current_bid := 0;
  end if;

  return new;
end;
$$;

drop trigger if exists zzz_normalize_auction_opening_bid on public.auction_sessions;
create trigger zzz_normalize_auction_opening_bid
before insert or update of current_player_id on public.auction_sessions
for each row execute function public.normalize_auction_opening_bid();

create or replace function public.validate_and_apply_auction_bid()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.auction_sessions%rowtype;
  v_league public.leagues%rowtype;
  v_team public.teams%rowtype;
  v_min_bid numeric;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  select * into v_session from public.auction_sessions
  where id = new.auction_session_id for update;
  if not found then raise exception 'Auction session not found'; end if;

  select * into v_league from public.leagues where id = v_session.league_id;
  if not found or v_league.status::text <> 'LIVE_AUCTION' then raise exception 'Auction is not live'; end if;

  if new.league_id is distinct from v_session.league_id then raise exception 'Bid league does not match auction session'; end if;
  if v_session.current_player_id is null or new.player_id is distinct from v_session.current_player_id then raise exception 'Bid is not for the current player'; end if;
  if coalesce(v_session.is_paused,false) then raise exception 'Auction is paused'; end if;
  if v_session.timer_expires_at is not null and now() > v_session.timer_expires_at then raise exception 'Auction timer has expired'; end if;

  select * into v_team from public.teams where id = new.team_id and league_id = new.league_id;
  if not found or v_team.manager_id is distinct from auth.uid() then raise exception 'You can only bid for your own team'; end if;
  if v_team.players_count >= v_league.max_squad_size then raise exception 'Maximum squad size reached'; end if;
  if new.bid_amount is null or new.bid_amount <= 0 then raise exception 'Bid amount must be greater than zero'; end if;
  if v_team.remaining_budget < new.bid_amount then raise exception 'Insufficient team budget'; end if;

  if v_session.highest_bidder_team_id is null then
    v_min_bid := greatest(coalesce(v_league.base_player_price,0),0);
  else
    v_min_bid := v_session.current_bid + greatest(coalesce(v_league.min_bid_increment,0),0);
  end if;

  if new.bid_amount < v_min_bid then raise exception 'Bid must be at least %', v_min_bid; end if;

  new.bid_timestamp := now();
  perform set_config('auctionverse.validated_bid_update','1',true);
  update public.auction_sessions
  set current_bid = new.bid_amount,
      highest_bidder_team_id = new.team_id,
      timer_expires_at = now() + interval '30 seconds',
      timer_seconds = 30,
      player_status = 'ON_BLOCK',
      updated_at = now()
  where id = v_session.id;
  perform set_config('auctionverse.validated_bid_update','0',true);

  return new;
end;
$$;
