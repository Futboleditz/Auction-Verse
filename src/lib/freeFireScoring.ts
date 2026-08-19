export interface FreeFireMatchStatsInput {
  is_active_player: boolean;
  kills: number;
  assists: number;
  damage: number;
  vending_recalls: number;
  recall_tower_recalls: number;
  revives: number;
  survival_minutes: number;
  placement: number; // 1 to 12
  is_mvp: boolean;
  is_igl: boolean;
}

export interface FreeFireScoreBreakdown {
  active_player: boolean;
  kill_points: number;
  assist_points: number;
  damage_points: number;
  kill_milestone_points: number;
  survival_points: number;
  placement_points: number;
  vending_recall_points: number;
  recall_tower_points: number;
  revive_points: number;
  mvp_points: number;
  base_match_points: number;
  igl_multiplier: number;
  final_match_points: number;
}

export interface FreeFireMatch {
  id: string;
  league_id: string;
  match_number: number;
  map_name: string;
  match_date: string;
  is_finalized: boolean;
  created_at: string;
}

export interface FreeFirePlayerStat extends FreeFireMatchStatsInput {
  id: string;
  match_id: string;
  league_id: string;
  player_id: string;
  breakdown: FreeFireScoreBreakdown;
  total_match_points: number;
  created_at: string;
}

export function getFreeFirePlacementPoints(placement: number): number {
  switch (placement) {
    case 1:
      return 120; // #1 / Booyah!
    case 2:
      return 100;
    case 3:
      return 90;
    case 4:
      return 80;
    case 5:
      return 70;
    case 6:
      return 60;
    case 7:
      return 50;
    case 8:
      return 40;
    case 9:
      return 20;
    case 10:
      return 0;
    case 11:
      return -10;
    case 12:
      return -20;
    default:
      return 0;
  }
}

export function calculateFreeFireScoreBreakdown(stats: FreeFireMatchStatsInput): FreeFireScoreBreakdown {
  const is_active = stats.is_active_player ?? true;
  const igl_multiplier = stats.is_igl ? 2.0 : 1.0;

  // Inactive players earn 0 fantasy points
  if (!is_active) {
    return {
      active_player: false,
      kill_points: 0,
      assist_points: 0,
      damage_points: 0,
      kill_milestone_points: 0,
      survival_points: 0,
      placement_points: 0,
      vending_recall_points: 0,
      recall_tower_points: 0,
      revive_points: 0,
      mvp_points: 0,
      base_match_points: 0,
      igl_multiplier,
      final_match_points: 0,
    };
  }

  // 1. KILLS (+20 per kill)
  const kill_points = (stats.kills || 0) * 20;

  // 2. ASSISTS (+15 per assist)
  const assist_points = (stats.assists || 0) * 15;

  // 3. DAMAGE (Proportional: +10 points per 1000 damage)
  // damage / 1000 * 10
  const damage_points = Math.round(((stats.damage || 0) / 1000) * 10 * 100) / 100;

  // 4. KILL MILESTONE BONUSES (Highest only: 3 = +20, 5 = +30, 8 = +45, 10 = +60)
  let kill_milestone_points = 0;
  if (stats.kills >= 10) {
    kill_milestone_points = 60;
  } else if (stats.kills >= 8) {
    kill_milestone_points = 45;
  } else if (stats.kills >= 5) {
    kill_milestone_points = 30;
  } else if (stats.kills >= 3) {
    kill_milestone_points = 20;
  }

  // 5. SURVIVAL (+1 per minute survived)
  const survival_points = (stats.survival_minutes || 0) * 1;

  // 6. PLACEMENT POINTS
  const placement_points = getFreeFirePlacementPoints(stats.placement);

  // 7. VENDING MACHINE RECALL (+3 per recall)
  const vending_recall_points = (stats.vending_recalls || 0) * 3;

  // 8. RECALL TOWER (+5 per recall)
  const recall_tower_points = (stats.recall_tower_recalls || 0) * 5;

  // 9. REVIVES (+10 per revive)
  const revive_points = (stats.revives || 0) * 10;

  // 10. MVP (+50 if player is MVP)
  const mvp_points = stats.is_mvp ? 50 : 0;

  // BASE MATCH POINTS
  const base_match_points =
    kill_points +
    assist_points +
    damage_points +
    kill_milestone_points +
    survival_points +
    placement_points +
    vending_recall_points +
    recall_tower_points +
    revive_points +
    mvp_points;

  // FINAL MATCH POINTS (applying IGL 2.0x multiplier if applicable)
  const final_match_points = Math.round(base_match_points * igl_multiplier * 100) / 100;

  return {
    active_player: true,
    kill_points,
    assist_points,
    damage_points,
    kill_milestone_points,
    survival_points,
    placement_points,
    vending_recall_points,
    recall_tower_points,
    revive_points,
    mvp_points,
    base_match_points,
    igl_multiplier,
    final_match_points,
  };
}
