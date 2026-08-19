export interface FootballMatchStatsInput {
  minutes_played: number;
  goals: number;
  assists: number;
  clean_sheet: boolean;
  saves: number;
  penalty_saves: number;
  penalty_misses: number;
  yellow_cards: number;
  red_cards: number;
  own_goals: number;
  defensive_actions: number;
  recoveries: number;
  // Custom stats for AuctionRoom Custom Football
  balls_faced?: number;
  shots_on_target?: number;
  shots_off_target?: number;
  big_chances_created?: number;
  key_passes?: number;
  successful_dribbles?: number;
  accurate_crosses?: number;
  accurate_long_balls?: number;
  hit_woodwork?: number;
  fouls_drawn?: number;
  accurate_passes?: number;
  passing_accuracy_percent?: number;
  possession_lost?: number;
  dispossessed?: number;
  ground_duels_won?: number;
  ground_duels_lost?: number;
  aerial_duels_won?: number;
  aerial_duels_lost?: number;
  offside?: number;
  big_chances_missed?: number;
  fouls_committed?: number;
  penalty_conceded?: number;
  balls_bowled?: number;
  conceded_goals?: number;
  catches?: number;
  direct_hit_run_outs?: number;
  shared_run_outs?: number;
  stumping?: number;
}

export interface FootballMatch {
  id: string;
  league_id: string;
  gameweek: number;
  opponent: string;
  match_date: string;
  is_finalized: boolean;
  created_at: string;
}

export interface FootballPlayerStat extends FootballMatchStatsInput {
  id: string;
  match_id: string;
  league_id: string;
  player_id: string;
  base_points: number;
  created_at: string;
}

export function calculateFootballBasePoints(role: string, stats: FootballMatchStatsInput): number {
  let pts = 0;
  const pos = (role || '').toUpperCase();
  const isGK = pos.includes('GOAL') || pos.includes('GK') || pos === 'KEEPER';
  const isDEF = pos.includes('DEF') || pos.includes('BACK') || pos === 'CB' || pos === 'LB' || pos === 'RB';
  const isMID = pos.includes('MID') || pos === 'CM' || pos === 'CAM' || pos === 'CDM' || pos === 'LM' || pos === 'RM';
  const isFWD = pos.includes('FWD') || pos.includes('ST') || pos.includes('ATT') || pos.includes('STRIKER') || pos === 'WING' || pos === 'FORWARD';

  // Appearance
  if (stats.minutes_played > 0) {
    pts += 1;
  }
  if (stats.minutes_played >= 60) {
    pts += 2;
  }

  // Goal
  if (isGK) {
    pts += (stats.goals || 0) * 10;
  } else if (isDEF) {
    pts += (stats.goals || 0) * 6;
  } else if (isMID) {
    pts += (stats.goals || 0) * 5;
  } else {
    // Forward / default
    pts += (stats.goals || 0) * 4;
  }

  // Assist
  pts += (stats.assists || 0) * 3;

  // Clean sheet
  if (stats.clean_sheet) {
    if (isGK || isDEF) pts += 4;
    else if (isMID) pts += 1;
  }

  // Saves (Every 3 saves = 1 point)
  if (isGK && stats.saves > 0) {
    pts += Math.floor(stats.saves / 3);
  }

  // Defensive actions (clearence/blocks/interceptions/tackles: every 10 = 1 point)
  if (!isGK && stats.defensive_actions > 0) {
    pts += Math.floor(stats.defensive_actions / 10);
  }

  // Recoveries (every 10 = 1 point)
  if (!isGK && stats.recoveries > 0) {
    pts += Math.floor(stats.recoveries / 10);
  }

  // Penalty save
  pts += (stats.penalty_saves || 0) * 5;

  // Penalty miss
  pts += (stats.penalty_misses || 0) * -2;

  // Cards
  pts += (stats.yellow_cards || 0) * -1;
  pts += (stats.red_cards || 0) * -3;

  // Own goal
  pts += (stats.own_goals || 0) * -2;

  return pts;
}

export function getFootballFantasyPoints(
  stats: FootballMatchStatsInput,
  role: string,
  ruleset: 'CLASSIC_FPL' | 'AUCTIONROOM_CUSTOM' = 'CLASSIC_FPL',
  captainType?: 'CAPTAIN' | 'VICE_CAPTAIN'
): number {
  let pts = 0;
  if (ruleset === 'CLASSIC_FPL') {
    pts = calculateFootballBasePoints(role, stats);
  } else {
    pts = calculateAuctionRoomCustomPoints(role, stats);
  }

  // Apply Multiplier (only once)
  if (captainType === 'CAPTAIN') return pts * 2;
  if (captainType === 'VICE_CAPTAIN') return pts * 1.5;
  return pts;
}

export function calculateAuctionRoomCustomPoints(role: string, stats: FootballMatchStatsInput): number {
  let pts = 0;
  const pos = (role || '').toUpperCase();
  const isGK = pos.includes('GOAL') || pos.includes('GK') || pos === 'KEEPER';
  const isDEF = pos.includes('DEF') || pos.includes('BACK') || pos === 'CB' || pos === 'LB' || pos === 'RB';
  const isMID = pos.includes('MID') || pos === 'CM' || pos === 'CAM' || pos === 'CDM' || pos === 'LM' || pos === 'RM';
  const isFWD = pos.includes('FWD') || pos.includes('ST') || pos.includes('ATT') || pos.includes('STRIKER') || pos === 'WING' || pos === 'FORWARD';

  // 1. Player Selection (Already in Starting XI)
  pts += 4;

  // 2. Goals
  if (isGK) pts += (stats.goals || 0) * 100;
  else if (isDEF) pts += (stats.goals || 0) * 60;
  else if (isMID) pts += (stats.goals || 0) * 55;
  else pts += (stats.goals || 0) * 50;

  // Brace / Hat-trick
  if (stats.goals >= 3) pts += 50;
  else if (stats.goals === 2) pts += 20;

  // Assist
  pts += (stats.assists || 0) * 30;

  // Appearance
  if (stats.minutes_played >= 60) pts += 15;
  else if (stats.minutes_played > 0) pts += 10;

  // Penalty win/miss
  pts += (stats.penalty_misses || 0) * -25;
  // Own goal
  pts += (stats.own_goals || 0) * -30;

  // Clean Sheet
  if (stats.minutes_played >= 60 && stats.clean_sheet) {
    if (isGK) pts += 40;
    else if (isDEF) pts += 35;
    else if (isMID) pts += 15;
  }

  // Goalkeeping events
  if (isGK || isDEF) pts += (stats.conceded_goals || 0) * -5;
  if (isGK) {
    pts += (stats.saves || 0) * 7;
    pts += (stats.penalty_saves || 0) * 50;
  }

  // Defensive
  pts += (stats.defensive_actions || 0) * 3; // Clearance

  // Discipline
  pts += (stats.yellow_cards || 0) * -10;
  pts += (stats.red_cards || 0) * -50;

  return pts;
}
