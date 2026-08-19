export interface BgmiMatchStatsInput {
  is_active_player: boolean;
  kills: number;
  assists: number;
  damage: number;
  revives: number;
  recalls: number;
  survival_minutes: number;
  placement: number; // 1 to 16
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
    case 1:
      return 150; // #1 / WWCD
    case 2:
      return 120;
    case 3:
      return 100;
    case 4:
      return 90;
    case 5:
      return 80;
    case 6:
      return 70;
    case 7:
      return 60;
    case 8:
      return 50;
    case 9:
      return 40;
    case 10:
    case 11:
      return 20;
    case 12:
    case 13:
      return 0;
    case 14:
    case 15:
      return -20;
    case 16:
      return -40;
    default:
      return 0;
  }
}

export function calculateBgmiScoreBreakdown(stats: BgmiMatchStatsInput): BgmiScoreBreakdown {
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
      revive_points: 0,
      recall_points: 0,
      survival_points: 0,
      placement_points: 0,
      base_match_points: 0,
      igl_multiplier,
      final_match_points: 0,
    };
  }

  // 1. KILLS (+50 per kill)
  const kill_points = (stats.kills || 0) * 50;

  // 2. ASSISTS (+30 per assist)
  const assist_points = (stats.assists || 0) * 30;

  // 3. DAMAGE (Proportional: +40 points per 1000 damage)
  const damage_points = Math.round(((stats.damage || 0) / 1000) * 40 * 10) / 10;

  // 4. KILL MILESTONE BONUSES (Highest only)
  let kill_milestone_points = 0;
  if (stats.kills >= 10) {
    kill_milestone_points = 150;
  } else if (stats.kills >= 8) {
    kill_milestone_points = 90;
  } else if (stats.kills >= 5) {
    kill_milestone_points = 60;
  } else if (stats.kills >= 3) {
    kill_milestone_points = 30;
  }

  // 5. REVIVE (+10 per revive)
  const revive_points = (stats.revives || 0) * 10;

  // 6. RECALL (+15 per recall)
  const recall_points = (stats.recalls || 0) * 15;

  // 7. SURVIVAL (+2 per minute survived)
  const survival_points = (stats.survival_minutes || 0) * 2;

  // 8. PLACEMENT POINTS
  const placement_points = getPlacementPoints(stats.placement);

  // BASE MATCH POINTS
  const base_match_points =
    kill_points +
    assist_points +
    damage_points +
    kill_milestone_points +
    revive_points +
    recall_points +
    survival_points +
    placement_points;

  // FINAL MATCH POINTS (applying IGL 2.0x multiplier if applicable)
  const final_match_points = Math.round(base_match_points * igl_multiplier * 10) / 10;

  return {
    active_player: true,
    kill_points,
    assist_points,
    damage_points,
    kill_milestone_points,
    revive_points,
    recall_points,
    survival_points,
    placement_points,
    base_match_points,
    igl_multiplier,
    final_match_points,
  };
}
