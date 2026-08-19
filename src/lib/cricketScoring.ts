export interface CricketMatchStatsInput {
  starting_xi: boolean;
  runs: number;
  balls_faced: number;
  fours: number; // Regular fours eligible for boundary bonus
  sixes: number; // Regular sixes eligible for boundary bonus
  overthrow_fours?: number; // Overthrow fours (runs added in 'runs', but NO boundary bonus)
  overthrow_sixes?: number; // Overthrow sixes (runs added in 'runs', but NO boundary bonus)
  dismissed: boolean;
  dismissal_type?: string;
  is_batter?: boolean;

  balls_bowled: number;
  runs_conceded: number;
  dot_balls: number;
  wickets: number; // Wickets excluding run outs
  lbw_bowled_wickets: number;
  maiden_5_ball_sets: number;

  catches: number;
  is_substitute_fielder: boolean;
  direct_hit_runouts: number;
  shared_runouts: number;
  stumpings: number;
}

export interface CricketScoreBreakdown {
  playing_xi_points: number;
  batting_run_points: number;
  boundary_points: number;
  batting_milestone_points: number;
  strike_rate_points: number;
  bowling_dot_ball_points: number;
  wicket_points: number;
  lbw_bowled_points: number;
  maiden_points: number;
  bowling_milestone_points: number;
  economy_rate_points: number;
  catch_points: number;
  catch_bonus_points: number;
  run_out_points: number;
  stumping_points: number;
  duck_points: number;
  total_match_points: number;
}

export interface CricketMatch {
  id: string;
  league_id: string;
  gameweek: number;
  opponent: string;
  match_date: string;
  is_finalized: boolean;
  created_at: string;
}

export interface CricketPlayerStat extends CricketMatchStatsInput {
  id: string;
  match_id: string;
  league_id: string;
  player_id: string;
  breakdown: CricketScoreBreakdown;
  total_match_points: number;
  created_at: string;
}

export function calculateCricketScoreBreakdown(stats: CricketMatchStatsInput): CricketScoreBreakdown {
  // 1. PLAYING XI
  const playing_xi_points = stats.starting_xi ? 4 : 0;

  // 2. BATTING
  const batting_run_points = stats.runs || 0;
  const boundary_points = ((stats.fours || 0) * 4) + ((stats.sixes || 0) * 6);

  // Batting Milestone (highest only)
  let batting_milestone_points = 0;
  if (stats.runs >= 100) {
    batting_milestone_points = 16;
  } else if (stats.runs >= 75) {
    batting_milestone_points = 12;
  } else if (stats.runs >= 50) {
    batting_milestone_points = 8;
  } else if (stats.runs >= 25) {
    batting_milestone_points = 4;
  }

  // Duck Penalty: Applies ONLY when player is dismissed for 0 and was a batter/batted
  let duck_points = 0;
  const isBatter = stats.is_batter ?? true;
  if (stats.dismissed && stats.runs === 0 && isBatter) {
    duck_points = -2;
  }

  // Strike Rate
  let strike_rate_points = 0;
  const srEligible = (stats.balls_faced >= 10) || (stats.runs >= 20);
  if (srEligible && stats.balls_faced > 0) {
    const sr = (stats.runs / stats.balls_faced) * 100;
    if (sr > 390) strike_rate_points = 28;
    else if (sr > 370) strike_rate_points = 26;
    else if (sr > 350) strike_rate_points = 24;
    else if (sr > 330) strike_rate_points = 22;
    else if (sr > 310) strike_rate_points = 20;
    else if (sr > 290) strike_rate_points = 18;
    else if (sr > 270) strike_rate_points = 16;
    else if (sr > 250) strike_rate_points = 14;
    else if (sr > 230) strike_rate_points = 12;
    else if (sr > 210) strike_rate_points = 10;
    else if (sr > 190) strike_rate_points = 8;
    else if (sr > 170) strike_rate_points = 6;
    else if (sr > 150) strike_rate_points = 4;
    else if (sr >= 130) strike_rate_points = 2;
    else if (sr >= 100) strike_rate_points = 0;
    else if (sr >= 70) strike_rate_points = -2;
    else if (sr >= 60) strike_rate_points = -4;
    else if (sr >= 50) strike_rate_points = -6;
    else strike_rate_points = -8;
  }

  // 3. BOWLING
  const bowling_dot_ball_points = (stats.dot_balls || 0) * 2;
  const wicket_points = (stats.wickets || 0) * 30; // Excluding run-outs
  const lbw_bowled_points = (stats.lbw_bowled_wickets || 0) * 8;
  const maiden_points = (stats.maiden_5_ball_sets || 0) * 12;

  // Bowling Milestone (highest only)
  let bowling_milestone_points = 0;
  if (stats.wickets >= 10) bowling_milestone_points = 36;
  else if (stats.wickets >= 9) bowling_milestone_points = 32;
  else if (stats.wickets >= 8) bowling_milestone_points = 28;
  else if (stats.wickets >= 7) bowling_milestone_points = 24;
  else if (stats.wickets >= 6) bowling_milestone_points = 20;
  else if (stats.wickets >= 5) bowling_milestone_points = 16;
  else if (stats.wickets >= 4) bowling_milestone_points = 12;
  else if (stats.wickets >= 3) bowling_milestone_points = 8;

  // Economy Rate
  let economy_rate_points = 0;
  if (stats.balls_bowled >= 10) {
    const econ = (stats.runs_conceded * 6) / stats.balls_bowled;
    if (econ < 2.0) economy_rate_points = 14;
    else if (econ < 3.0) economy_rate_points = 12;
    else if (econ < 4.0) economy_rate_points = 10;
    else if (econ < 5.0) economy_rate_points = 8;
    else if (econ < 6.0) economy_rate_points = 6;
    else if (econ < 7.0) economy_rate_points = 4;
    else if (econ < 8.0) economy_rate_points = 2;
    else if (econ < 10.0) economy_rate_points = 0;
    else if (econ < 11.0) economy_rate_points = -2;
    else if (econ < 12.0) economy_rate_points = -4;
    else if (econ < 13.0) economy_rate_points = -6;
    else if (econ < 14.0) economy_rate_points = -8;
    else if (econ < 15.0) economy_rate_points = -10;
    else if (econ < 16.0) economy_rate_points = -12;
    else if (econ < 17.0) economy_rate_points = -14;
    else if (econ < 18.0) economy_rate_points = -16;
    else if (econ < 19.0) economy_rate_points = -18;
    else if (econ < 20.0) economy_rate_points = -20;
    else economy_rate_points = -22;
  }

  // 4. FIELDING
  let catch_points = 0;
  let catch_bonus_points = 0;
  if (!stats.is_substitute_fielder) {
    catch_points = (stats.catches || 0) * 8;
    if ((stats.catches || 0) >= 3) {
      catch_bonus_points = 4; // Once per match
    }
  }

  const run_out_points = ((stats.direct_hit_runouts || 0) * 10) + ((stats.shared_runouts || 0) * 5);
  const stumping_points = (stats.stumpings || 0) * 12;

  const total_match_points =
    playing_xi_points +
    batting_run_points +
    boundary_points +
    batting_milestone_points +
    strike_rate_points +
    bowling_dot_ball_points +
    wicket_points +
    lbw_bowled_points +
    maiden_points +
    bowling_milestone_points +
    economy_rate_points +
    catch_points +
    catch_bonus_points +
    run_out_points +
    stumping_points +
    duck_points;

  return {
    playing_xi_points,
    batting_run_points,
    boundary_points,
    batting_milestone_points,
    strike_rate_points,
    bowling_dot_ball_points,
    wicket_points,
    lbw_bowled_points,
    maiden_points,
    bowling_milestone_points,
    economy_rate_points,
    catch_points,
    catch_bonus_points,
    run_out_points,
    stumping_points,
    duck_points,
    total_match_points,
  };
}
