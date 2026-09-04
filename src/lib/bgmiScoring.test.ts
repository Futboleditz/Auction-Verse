import { calculateBgmiScoreBreakdown, getPlacementPoints } from './bgmiScoring';

export function runBgmiScoringTests() {
  console.log('--- RUNNING BGMI SCORING UNIT TESTS ---');

  const base = {
    is_active_player: true,
    kills: 0,
    assists: 0,
    damage: 0,
    revives: 0,
    recalls: 0,
    survival_minutes: 0,
    placement: 10,
    is_mvp: false,
    is_igl: false,
  };

  const kills = calculateBgmiScoreBreakdown({ ...base, kills: 4 });
  if (kills.kill_points !== 80 || kills.kill_milestone_points !== 30) throw new Error('4-kill scoring regression');

  const assists = calculateBgmiScoreBreakdown({ ...base, assists: 3 });
  if (assists.assist_points !== 45) throw new Error('assist scoring regression');

  const damage = calculateBgmiScoreBreakdown({ ...base, damage: 2450 });
  if (damage.damage_points !== 20) throw new Error('damage must use completed 1000-damage blocks');

  const milestone5 = calculateBgmiScoreBreakdown({ ...base, kills: 5 });
  const milestone8 = calculateBgmiScoreBreakdown({ ...base, kills: 8 });
  const milestone10 = calculateBgmiScoreBreakdown({ ...base, kills: 10 });
  if (milestone5.kill_milestone_points !== 60 || milestone8.kill_milestone_points !== 90 || milestone10.kill_milestone_points !== 90) {
    throw new Error('kill milestone regression');
  }

  const expectedPlacements: Record<number, number> = {
    1: 120, 2: 100, 3: 90, 4: 80, 5: 70, 6: 60,
    7: 50, 8: 40, 9: 20, 10: 0, 11: -10, 12: -20,
  };
  Object.entries(expectedPlacements).forEach(([placement, expected]) => {
    const actual = getPlacementPoints(Number(placement));
    if (actual !== expected) throw new Error(`placement ${placement}: expected ${expected}, got ${actual}`);
  });

  const removed = calculateBgmiScoreBreakdown({ ...base, revives: 5, recalls: 5 });
  if (removed.revive_points !== 0 || removed.recall_points !== 0) throw new Error('removed revive/recall scoring returned points');

  const survival = calculateBgmiScoreBreakdown({ ...base, survival_minutes: 18 });
  if (survival.survival_points !== 18) throw new Error('survival scoring regression');

  const mvp = calculateBgmiScoreBreakdown({ ...base, is_mvp: true });
  if (mvp.mvp_points !== 50) throw new Error('MVP scoring regression');

  const knownExample = calculateBgmiScoreBreakdown({
    ...base,
    kills: 4,
    assists: 1,
    damage: 2450,
    survival_minutes: 18,
    placement: 3,
  });
  if (knownExample.base_match_points !== 253 || knownExample.final_match_points !== 253) {
    throw new Error(`known BGMI example expected 253, got ${knownExample.final_match_points}`);
  }

  const igl = calculateBgmiScoreBreakdown({
    ...base,
    kills: 4,
    assists: 1,
    damage: 2450,
    survival_minutes: 18,
    placement: 3,
    is_igl: true,
  });
  if (igl.final_match_points !== 506) throw new Error(`IGL example expected 506, got ${igl.final_match_points}`);

  const inactive = calculateBgmiScoreBreakdown({ ...base, is_active_player: false, kills: 10, placement: 1, is_mvp: true, is_igl: true });
  if (inactive.final_match_points !== 0) throw new Error('inactive player must receive zero');

  console.log('--- ALL BGMI SCORING UNIT TESTS PASSED ---');
}
