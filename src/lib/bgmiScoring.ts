export interface BgmiMatchStatsInput {
  is_active_player: boolean;
  kills: number;
  assists: number;
  damage: number;
  revives: number;
  recalls: number;
  survival_minutes: number;
  placement: number; // 1 to 12 for the current Auction Verse BGMI rules
  is_mvp?: boolean;
  is_igl: boolean;
}

export interface BgmiScoreBreakdown {
  active_player: boolean;
  kill_points: number;
  assist_points: number;
  damage_points: number;
  kill_milestone_points: number;
  revive_points: number;
  recall_points: number;
  survival_points: number;
  placement_points: number;
  mvp_points: number;
  base_match_points: number;
  igl_multiplier: number;
  final_match_points: number;
}

export interface BgmiMatch {
  id: string;
  league_id: string;
  match_number: number;
  map_name: string;
  match_date: string;
  is_finalized: boolean;
  created_at: string;
}

export interface BgmiPlayerStat extends BgmiMatchStatsInput {
  id: string;
  match_id: string;
  league_id: string;
  player_id: string;
  breakdown: BgmiScoreBreakdown;
  total_match_points: number;
  created_at: string;
}

export function getPlacementPoints(placement: number): number {
  switch (placement) {
    case 1: return 120;
    case 2: return 100;
    case 3: return 90;
    case 4: return 80;
    case 5: return 70;
    case 6: return 60;
    case 7: return 50;
    case 8: return 40;
    case 9: return 20;
    case 10: return 0;
    case 11: return -10;
    case 12: return -20;
    default: return 0;
  }
}

export function calculateBgmiScoreBreakdown(stats: BgmiMatchStatsInput): BgmiScoreBreakdown {
  const isActive = stats.is_active_player ?? true;
  const iglMultiplier = stats.is_igl ? 2 : 1;

  if (!isActive) {
    return {
      active_player: false,
      kill_points: 0,
      assist_points: 0,
      damage_points: 0,
      kill_milestone_points: 0,
      revive_points: 0,
      recall_points: 0,
      survival_points: 0,
      placement_points: 0,
      mvp_points: 0,
      base_match_points: 0,
      igl_multiplier: iglMultiplier,
      final_match_points: 0,
    };
  }

  // Auction Verse BGMI rules.
  const killPoints = Math.max(0, stats.kills || 0) * 20;
  const assistPoints = Math.max(0, stats.assists || 0) * 15;

  // Damage is awarded only for completed blocks of 1000 damage.
  const damagePoints = Math.floor(Math.max(0, stats.damage || 0) / 1000) * 10;

  // Milestone bonuses are highest-threshold-only. A separate 10-kill bonus has
  // not been locked, so 10+ kills currently retain the verified 8-kill bonus.
  let killMilestonePoints = 0;
  if (stats.kills >= 8) killMilestonePoints = 90;
  else if (stats.kills >= 5) killMilestonePoints = 60;
  else if (stats.kills >= 3) killMilestonePoints = 30;

  // Revive and recall scoring were removed from the current BGMI ruleset.
  const revivePoints = 0;
  const recallPoints = 0;

  const survivalPoints = Math.max(0, stats.survival_minutes || 0);
  const placementPoints = getPlacementPoints(stats.placement);
  const mvpPoints = stats.is_mvp ? 50 : 0;

  const baseMatchPoints =
    killPoints +
    assistPoints +
    damagePoints +
    killMilestonePoints +
    survivalPoints +
    placementPoints +
    mvpPoints;

  const finalMatchPoints = baseMatchPoints * iglMultiplier;

  return {
    active_player: true,
    kill_points: killPoints,
    assist_points: assistPoints,
    damage_points: damagePoints,
    kill_milestone_points: killMilestonePoints,
    revive_points: revivePoints,
    recall_points: recallPoints,
    survival_points: survivalPoints,
    placement_points: placementPoints,
    mvp_points: mvpPoints,
    base_match_points: baseMatchPoints,
    igl_multiplier: iglMultiplier,
    final_match_points: finalMatchPoints,
  };
}
