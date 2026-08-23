create or replace function public.football_leadership_multiplier(p_role text)
returns double precision
language sql
immutable
set search_path=public
as $$
  select case upper(coalesce(p_role,'NONE'))
    when 'CAPTAIN' then 2.0
    when 'VICE_CAPTAIN' then 1.5
    else 1.0
  end
$$;

create or replace function public.football_scoring_regression_report()
returns jsonb
language sql
stable
set search_path=public
as $$
select jsonb_build_object(
  'classic_fpl', jsonb_build_object(
    'gk_90_clean_4_saves', public.calculate_football_points('CLASSIC_FPL','GK',90,0,0,true,4,0,0,0,0,0,0,0,0),
    'def_90_goal_clean', public.calculate_football_points('CLASSIC_FPL','DEF',90,1,0,true,0,0,0,0,0,0,0,0,0),
    'mid_90_goal_assist_clean', public.calculate_football_points('CLASSIC_FPL','MID',90,1,1,true,0,0,0,0,0,0,0,0,0),
    'fwd_90_goal_assist', public.calculate_football_points('CLASSIC_FPL','FWD',90,1,1,false,0,0,0,0,0,0,0,0,0)
  ),
  'leadership', jsonb_build_object(
    'captain', public.football_leadership_multiplier('CAPTAIN'),
    'vice_captain', public.football_leadership_multiplier('VICE_CAPTAIN'),
    'none', public.football_leadership_multiplier('NONE')
  ),
  'expected', jsonb_build_object(
    'gk_90_clean_4_saves',7,
    'def_90_goal_clean',12,
    'mid_90_goal_assist_clean',11,
    'fwd_90_goal_assist',9,
    'captain',2,
    'vice_captain',1.5
  ),
  'passed', (
    public.calculate_football_points('CLASSIC_FPL','GK',90,0,0,true,4,0,0,0,0,0,0,0,0)=7
    and public.calculate_football_points('CLASSIC_FPL','DEF',90,1,0,true,0,0,0,0,0,0,0,0,0)=12
    and public.calculate_football_points('CLASSIC_FPL','MID',90,1,1,true,0,0,0,0,0,0,0,0,0)=11
    and public.calculate_football_points('CLASSIC_FPL','FWD',90,1,1,false,0,0,0,0,0,0,0,0,0)=9
    and public.football_leadership_multiplier('CAPTAIN')=2
    and public.football_leadership_multiplier('VICE_CAPTAIN')=1.5
  )
)
$$;
