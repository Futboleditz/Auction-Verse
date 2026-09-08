create or replace function public.respond_trade_offer(p_trade_id uuid, p_action text)
returns public.trade_offers
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_trade public.trade_offers;
  v_from_manager uuid;
  v_to_manager uuid;
  v_offered_member uuid;
  v_requested_member uuid;
  v_from_count integer;
  v_to_count integer;
  v_trades_enabled boolean;
begin
  select * into v_trade from public.trade_offers where id = p_trade_id for update;
  if not found then raise exception 'Trade offer not found'; end if;
  if v_trade.status <> 'PENDING' then raise exception 'Trade offer is no longer pending'; end if;

  select coalesce(trades_enabled, true) into v_trades_enabled
  from public.leagues where id = v_trade.league_id;
  if not v_trades_enabled then raise exception 'Trades are disabled in this league'; end if;

  select manager_id into v_from_manager from public.teams where id = v_trade.from_team_id and league_id = v_trade.league_id;
  select manager_id into v_to_manager from public.teams where id = v_trade.to_team_id and league_id = v_trade.league_id;
  if v_from_manager is null or v_to_manager is null then raise exception 'Trade teams are invalid'; end if;

  if p_action = 'ACCEPT' then
    if auth.uid() is distinct from v_to_manager then raise exception 'Only the receiving manager can accept this trade'; end if;

    select count(*) into v_from_count from public.trade_offers
      where league_id = v_trade.league_id and status = 'ACCEPTED'
        and responded_at >= date_trunc('week', now())
        and (from_team_id = v_trade.from_team_id or to_team_id = v_trade.from_team_id);
    select count(*) into v_to_count from public.trade_offers
      where league_id = v_trade.league_id and status = 'ACCEPTED'
        and responded_at >= date_trunc('week', now())
        and (from_team_id = v_trade.to_team_id or to_team_id = v_trade.to_team_id);
    if v_from_count >= 3 or v_to_count >= 3 then
      raise exception 'Weekly trade limit reached: maximum 3 accepted trades per team';
    end if;

    select id into v_offered_member from public.squad_members
      where league_id = v_trade.league_id and team_id = v_trade.from_team_id and player_id = v_trade.offered_player_id for update;
    select id into v_requested_member from public.squad_members
      where league_id = v_trade.league_id and team_id = v_trade.to_team_id and player_id = v_trade.requested_player_id for update;
    if v_offered_member is null or v_requested_member is null then raise exception 'One or both players are no longer on the expected teams'; end if;

    update public.squad_members
      set team_id = v_trade.to_team_id, leadership_role = 'NONE', multiplier = 1
      where id = v_offered_member;
    update public.squad_members
      set team_id = v_trade.from_team_id, leadership_role = 'NONE', multiplier = 1
      where id = v_requested_member;
    update public.trade_offers set status = 'ACCEPTED', responded_at = now() where id = p_trade_id returning * into v_trade;
  elsif p_action = 'REJECT' then
    if auth.uid() is distinct from v_to_manager then raise exception 'Only the receiving manager can reject this trade'; end if;
    update public.trade_offers set status = 'REJECTED', responded_at = now() where id = p_trade_id returning * into v_trade;
  elsif p_action = 'CANCEL' then
    if auth.uid() is distinct from v_from_manager then raise exception 'Only the sending manager can cancel this trade'; end if;
    update public.trade_offers set status = 'CANCELLED', responded_at = now() where id = p_trade_id returning * into v_trade;
  else
    raise exception 'Invalid trade action';
  end if;
  return v_trade;
end;
$function$;
