create or replace function public.enforce_leadership_change_policy_trigger()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_team public.teams%rowtype;
  v_league public.leagues%rowtype;
  v_used integer := 0;
  v_limit integer := 2147483647;
begin
  if new.leadership_role is not distinct from old.leadership_role then
    return new;
  end if;

  -- change_team_leadership_role() owns policy enforcement + event logging for
  -- atomic C/VC changes. Direct writes still go through the checks below.
  if coalesce(current_setting('auctionverse.leadership_rpc', true), '') = 'on' then
    return new;
  end if;

  select * into v_team from public.teams where id = new.team_id;
  if not found then return new; end if;
  select * into v_league from public.leagues where id = v_team.league_id;
  if not found or v_league.status <> 'SEASON_ACTIVE' then return new; end if;

  -- Clearing an old C/VC role is part of a replacement and does not consume
  -- another change when a client still performs the legacy two-step write.
  if new.leadership_role not in ('CAPTAIN','VICE_CAPTAIN') then
    return new;
  end if;

  if auth.uid() is not null and v_team.manager_id <> auth.uid() then
    raise exception 'You can only change C/VC for your own team';
  end if;

  if coalesce(v_league.leadership_change_policy, 'UNLIMITED') = 'ONCE_PER_WEEK' then
    v_limit := 1;
  elsif coalesce(v_league.leadership_change_policy, 'UNLIMITED') = 'LIMITED' then
    v_limit := greatest(1, coalesce(v_league.leadership_change_limit, 1));
  end if;

  if coalesce(v_league.leadership_change_policy, 'UNLIMITED') <> 'UNLIMITED' then
    select count(*) into v_used
    from public.leadership_change_events e
    where e.team_id = new.team_id
      and e.changed_at >= date_trunc('week', now());
    if v_used >= v_limit then
      raise exception 'C/VC change limit reached for this week';
    end if;
  end if;

  insert into public.leadership_change_events(league_id, team_id, squad_member_id, role, changed_by)
  values(v_team.league_id, new.team_id, new.id, new.leadership_role::text, coalesce(auth.uid(), v_team.manager_id));

  return new;
end;
$function$;

create or replace function public.change_team_leadership_role(
  p_squad_member_id uuid,
  p_team_id uuid,
  p_role text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_team public.teams%rowtype;
  v_league public.leagues%rowtype;
  v_member public.squad_members%rowtype;
  v_existing_holder uuid;
  v_used integer := 0;
  v_limit integer := 2147483647;
  v_policy text := 'UNLIMITED';
  v_is_season_active boolean := false;
  v_opposite_role text;
  v_requested_multiplier numeric := 1;
  v_opposite_multiplier numeric := 1;
begin
  if p_role not in ('NONE','CAPTAIN','VICE_CAPTAIN') then
    raise exception 'Invalid leadership role';
  end if;

  select * into v_team from public.teams where id = p_team_id for update;
  if not found then raise exception 'Team not found'; end if;
  if auth.uid() is null or v_team.manager_id <> auth.uid() then
    raise exception 'You can only change leadership for your own team';
  end if;

  select * into v_league from public.leagues where id = v_team.league_id;
  if not found then raise exception 'League not found'; end if;
  if v_league.status = 'COMPLETED' then
    raise exception 'C/VC changes are not available after the league is completed';
  end if;

  select * into v_member
  from public.squad_members
  where id = p_squad_member_id and team_id = p_team_id
  for update;
  if not found then raise exception 'Player is not in this team'; end if;

  if v_member.leadership_role::text = p_role then
    return jsonb_build_object('success', true, 'used', 0, 'remaining', null, 'message', 'No change needed');
  end if;

  v_is_season_active := v_league.status = 'SEASON_ACTIVE';
  v_policy := coalesce(v_league.leadership_change_policy, 'UNLIMITED');

  if v_is_season_active then
    if v_policy = 'ONCE_PER_WEEK' then
      v_limit := 1;
    elsif v_policy = 'LIMITED' then
      v_limit := greatest(1, coalesce(v_league.leadership_change_limit, 1));
    end if;

    if v_policy <> 'UNLIMITED' then
      select count(*) into v_used
      from public.leadership_change_events e
      where e.team_id = p_team_id
        and e.changed_at >= date_trunc('week', now());
      if v_used >= v_limit then
        raise exception 'C/VC change limit reached for this week';
      end if;
    end if;
  end if;

  -- Suppress only policy/event duplication for this transaction. The separate
  -- football kickoff guard remains active, so past/in-play fixtures cannot be
  -- retroactively affected.
  perform set_config('auctionverse.leadership_rpc', 'on', true);

  if p_role = 'NONE' then
    update public.squad_members
    set leadership_role = 'NONE', multiplier = 1
    where id = p_squad_member_id and team_id = p_team_id;
  else
    v_requested_multiplier := case when p_role = 'CAPTAIN' then 2 else 1.5 end;
    v_opposite_role := case when p_role = 'CAPTAIN' then 'VICE_CAPTAIN' else 'CAPTAIN' end;
    v_opposite_multiplier := case when v_opposite_role = 'CAPTAIN' then 2 else 1.5 end;

    select id into v_existing_holder
    from public.squad_members
    where team_id = p_team_id
      and leadership_role::text = p_role
      and id <> p_squad_member_id
    for update;

    if v_member.leadership_role::text = v_opposite_role and v_existing_holder is not null then
      -- Clicking C on the current VC (or VC on the current C) is an atomic swap.
      update public.squad_members
      set leadership_role = 'NONE', multiplier = 1
      where id in (p_squad_member_id, v_existing_holder);

      update public.squad_members
      set leadership_role = p_role::public.squad_role,
          multiplier = v_requested_multiplier
      where id = p_squad_member_id;

      update public.squad_members
      set leadership_role = v_opposite_role::public.squad_role,
          multiplier = v_opposite_multiplier
      where id = v_existing_holder;
    else
      if v_member.leadership_role::text in ('CAPTAIN','VICE_CAPTAIN')
         and v_member.leadership_role::text <> p_role then
        update public.squad_members
        set leadership_role = 'NONE', multiplier = 1
        where id = p_squad_member_id;
      end if;

      if v_existing_holder is not null then
        update public.squad_members
        set leadership_role = 'NONE', multiplier = 1
        where id = v_existing_holder;
      end if;

      update public.squad_members
      set leadership_role = p_role::public.squad_role,
          multiplier = v_requested_multiplier
      where id = p_squad_member_id;
    end if;
  end if;

  if v_is_season_active then
    insert into public.leadership_change_events(league_id, team_id, squad_member_id, role, changed_by)
    values(v_team.league_id, p_team_id, p_squad_member_id, p_role, auth.uid());
  end if;

  return jsonb_build_object(
    'success', true,
    'used', case when not v_is_season_active or v_policy = 'UNLIMITED' then null else v_used + 1 end,
    'remaining', case when not v_is_season_active or v_policy = 'UNLIMITED' then null else greatest(0, v_limit - v_used - 1) end,
    'policy', case when v_is_season_active then v_policy else 'INITIAL_SELECTION' end
  );
end;
$function$;
