create or replace function public.auction_commissioner_revert_purchase(p_league_id uuid, p_squad_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_commissioner uuid;
  v_member public.squad_members%rowtype;
  v_new_budget numeric;
  v_new_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select commissioner_id into v_commissioner
  from public.leagues
  where id = p_league_id;

  if v_commissioner is distinct from v_uid then
    raise exception 'Only the league commissioner can revert purchases';
  end if;

  select * into v_member
  from public.squad_members
  where id = p_squad_member_id
    and league_id = p_league_id
  for update;

  if not found then
    raise exception 'Purchased player not found';
  end if;

  perform 1
  from public.teams
  where id = v_member.team_id
    and league_id = p_league_id
  for update;

  if not found then
    raise exception 'Owning team not found';
  end if;

  delete from public.squad_members
  where id = v_member.id;

  update public.teams
  set remaining_budget = remaining_budget + coalesce(v_member.acquired_price, 0),
      updated_at = now()
  where id = v_member.team_id
  returning remaining_budget into v_new_budget;

  select count(*)::int into v_new_count
  from public.squad_members
  where team_id = v_member.team_id;

  update public.auction_player_results
  set status = 'UNSOLD',
      winning_team_id = null,
      sold_price = null,
      processed_at = now()
  where league_id = p_league_id
    and player_id = v_member.player_id
    and status = 'SOLD';

  return jsonb_build_object(
    'success', true,
    'team_id', v_member.team_id,
    'player_id', v_member.player_id,
    'refunded', coalesce(v_member.acquired_price, 0),
    'remaining_budget', v_new_budget,
    'players_count', v_new_count
  );
end;
$function$;
