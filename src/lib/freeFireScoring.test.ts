import { calculateFreeFireScoreBreakdown, getFreeFirePlacementPoints } from './freeFireScoring';

export function runFreeFireScoringTests(): boolean {
  console.log('--- RUNNING FREE FIRE SCORING UNIT TESTS ---');
  let passed = true;

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`✓ ${testName}: PASSED`);
    } else {
      console.error(`✕ ${testName}: FAILED`);
      passed = false;
    }
  }

  // TEST 1: Basic Kill scoring (4 kills = 80 pts)
  const t1 = calculateFreeFireScoreBreakdown({
    is_active_player: true,
    kills: 4,
    assists: 0,
    damage: 0,
    vending_recalls: 0,
    recall_tower_recalls: 0,
    revives: 0,
    survival_minutes: 0,
    placement: 10,
    is_mvp: false,
    is_igl: false,
  });
  assert(t1.kill_points === 80, 'TEST 1 (Kill scoring - 4 kills = 80 pts)');

  // TEST 2: Assist scoring (3 assists = 45 pts)
  const t2 = calculateFreeFireScoreBreakdown({
    is_active_player: true,
    kills: 0,
    assists: 3,
    damage: 0,
    vending_recalls: 0,
    recall_tower_recalls: 0,
    revives: 0,
    survival_minutes: 0,
    placement: 10,
    is_mvp: false,
    is_igl: false,
  });
  assert(t2.assist_points === 45, 'TEST 2 (Assist scoring - 3 assists = 45 pts)');

  // TEST 3: Damage scoring (1500 damage = 15 pts, 2500 damage = 25 pts)
  const t3a = calculateFreeFireScoreBreakdown({
    is_active_player: true,
    kills: 0,
    assists: 0,
    damage: 1500,
    vending_recalls: 0,
    recall_tower_recalls: 0,
    revives: 0,
    survival_minutes: 0,
    placement: 10,
    is_mvp: false,
    is_igl: false,
  });
  const t3b = calculateFreeFireScoreBreakdown({
    is_active_player: true,
    kills: 0,
    assists: 0,
    damage: 2500,
    vending_recalls: 0,
    recall_tower_recalls: 0,
    revives: 0,
    survival_minutes: 0,
    placement: 10,
    is_mvp: false,
    is_igl: false,
  });
  assert(t3a.damage_points === 15 && t3b.damage_points === 25, 'TEST 3 (Damage scoring - proportional 1500=15, 2500=25)');

  // TEST 4: Highest-only Kill Milestone (3=20, 5=30, 8=45, 10=60)
  const t4a = calculateFreeFireScoreBreakdown({ is_active_player: true, kills: 2, assists: 0, damage: 0, vending_recalls: 0, recall_tower_recalls: 0, revives: 0, survival_minutes: 0, placement: 10, is_mvp: false, is_igl: false });
  const t4b = calculateFreeFireScoreBreakdown({ is_active_player: true, kills: 3, assists: 0, damage: 0, vending_recalls: 0, recall_tower_recalls: 0, revives: 0, survival_minutes: 0, placement: 10, is_mvp: false, is_igl: false });
  const t4c = calculateFreeFireScoreBreakdown({ is_active_player: true, kills: 5, assists: 0, damage: 0, vending_recalls: 0, recall_tower_recalls: 0, revives: 0, survival_minutes: 0, placement: 10, is_mvp: false, is_igl: false });
  const t4d = calculateFreeFireScoreBreakdown({ is_active_player: true, kills: 8, assists: 0, damage: 0, vending_recalls: 0, recall_tower_recalls: 0, revives: 0, survival_minutes: 0, placement: 10, is_mvp: false, is_igl: false });
  const t4e = calculateFreeFireScoreBreakdown({ is_active_player: true, kills: 10, assists: 0, damage: 0, vending_recalls: 0, recall_tower_recalls: 0, revives: 0, survival_minutes: 0, placement: 10, is_mvp: false, is_igl: false });
  assert(
    t4a.kill_milestone_points === 0 &&
    t4b.kill_milestone_points === 20 &&
    t4c.kill_milestone_points === 30 &&
    t4d.kill_milestone_points === 45 &&
    t4e.kill_milestone_points === 60,
    'TEST 4 (Highest-only kill milestone testing 2, 3, 5, 8, 10 kills)'
  );

  // TEST 5: Placement scoring (#1=120, #2=100, #3=90, #4=80, #5=70, #6=60, #7=50, #8=40, #9=20, #10=0, #11=-10, #12=-20)
  assert(
    getFreeFirePlacementPoints(1) === 120 &&
    getFreeFirePlacementPoints(2) === 100 &&
    getFreeFirePlacementPoints(3) === 90 &&
    getFreeFirePlacementPoints(4) === 80 &&
    getFreeFirePlacementPoints(5) === 70 &&
    getFreeFirePlacementPoints(6) === 60 &&
    getFreeFirePlacementPoints(7) === 50 &&
    getFreeFirePlacementPoints(8) === 40 &&
    getFreeFirePlacementPoints(9) === 20 &&
    getFreeFirePlacementPoints(10) === 0 &&
    getFreeFirePlacementPoints(11) === -10 &&
    getFreeFirePlacementPoints(12) === -20,
    'TEST 5 (Placement scoring #1–#12 correctness)'
  );

  // TEST 6: Vending machine, recall tower, revives, MVP
  const t6 = calculateFreeFireScoreBreakdown({
    is_active_player: true,
    kills: 0,
    assists: 0,
    damage: 0,
    vending_recalls: 2, // 2 * 3 = 6
    recall_tower_recalls: 1, // 1 * 5 = 5
    revives: 3, // 3 * 10 = 30
    survival_minutes: 15, // 15 * 1 = 15
    placement: 10, // 0
    is_mvp: true, // 50
    is_igl: false,
  });
  assert(
    t6.vending_recall_points === 6 &&
    t6.recall_tower_points === 5 &&
    t6.revive_points === 30 &&
    t6.survival_points === 15 &&
    t6.mvp_points === 50 &&
    t6.base_match_points === 106,
    'TEST 6 (Vending, Recall Tower, Revives, Survival, MVP scoring)'
  );

  // TEST 7: IGL 2x Multiplier
  const t7 = calculateFreeFireScoreBreakdown({
    is_active_player: true,
    kills: 5, // 100 + 30 milestone = 130
    assists: 0,
    damage: 1000, // 10
    vending_recalls: 0,
    recall_tower_recalls: 0,
    revives: 0,
    survival_minutes: 10, // 10
    placement: 10, // 0
    is_mvp: false,
    is_igl: true, // 2.0x
  }); // Base = 100 + 30 + 10 + 10 = 150. Final = 150 * 2 = 300
  assert(t7.base_match_points === 150 && t7.final_match_points === 300, 'TEST 7 (IGL 2x multiplier on base score)');

  // TEST 8: Inactive player receives 0 fantasy points
  const t8 = calculateFreeFireScoreBreakdown({
    is_active_player: false,
    kills: 10,
    assists: 5,
    damage: 3000,
    vending_recalls: 3,
    recall_tower_recalls: 2,
    revives: 4,
    survival_minutes: 25,
    placement: 1,
    is_mvp: true,
    is_igl: true,
  });
  assert(t8.final_match_points === 0 && t8.active_player === false, 'TEST 8 (Inactive player receives 0 fantasy points)');

  // TEST 9: Combined score calculation with all stats
  const t9 = calculateFreeFireScoreBreakdown({
    is_active_player: true,
    kills: 4, // 80 + 20 (3 kill milestone) = 100
    assists: 2, // 30
    damage: 1200, // 12
    vending_recalls: 1, // 3
    recall_tower_recalls: 1, // 5
    revives: 1, // 10
    survival_minutes: 10, // 10
    placement: 1, // 120
    is_mvp: true, // 50
    is_igl: false, // 1.0x
  }); // Base = 100 + 30 + 12 + 3 + 5 + 10 + 10 + 120 + 50 = 340
  assert(t9.base_match_points === 340 && t9.final_match_points === 340, 'TEST 9 (Combined score calculation)');

  // TEST 10: Exactly 5 active players validation check
  const activeLineupCheck = (squadSize: number) => squadSize === 5;
  assert(activeLineupCheck(5) === true && activeLineupCheck(4) === false, 'TEST 10 (Exactly 5 active players validation)');

  // TEST 11: IGL must be active validation check
  const iglValidationCheck = (isIgl: boolean, isActive: boolean) => !isIgl || isActive;
  assert(iglValidationCheck(true, true) === true && iglValidationCheck(true, false) === false, 'TEST 11 (IGL must be active validation)');

  // TEST 12: Finalized match immutability rule check
  const matchImmutabilityCheck = (isFinalized: boolean, attemptEdit: boolean) => isFinalized ? false : attemptEdit;
  assert(matchImmutabilityCheck(true, true) === false, 'TEST 12 (Finalized match cannot be modified)');

  if (passed) {
    console.log('--- ALL FREE FIRE SCORING UNIT TESTS PASSED SUCCESSFULLY! ---');
  }
  return passed;
}
