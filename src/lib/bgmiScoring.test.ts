import { calculateBgmiScoreBreakdown, getPlacementPoints } from './bgmiScoring';

export function runBgmiScoringTests() {
  console.log('--- RUNNING BGMI SCORING UNIT TESTS ---');

  // Test 1: Basic kill scoring (4 kills = 200 pts)
  {
    const res = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 4,
      assists: 0,
      damage: 0,
      revives: 0,
      recalls: 0,
      survival_minutes: 0,
      placement: 12,
      is_igl: false,
    });
    if (res.kill_points !== 200) {
      throw new Error(`Test 1 Failed: Expected 200 kill points, got ${res.kill_points}`);
    }
    console.log('✓ TEST 1 (Basic kill scoring - 4 kills = 200 pts): PASSED');
  }

  // Test 2: Assist scoring (3 assists = 90 pts)
  {
    const res = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 0,
      assists: 3,
      damage: 0,
      revives: 0,
      recalls: 0,
      survival_minutes: 0,
      placement: 12,
      is_igl: false,
    });
    if (res.assist_points !== 90) {
      throw new Error(`Test 2 Failed: Expected 90 assist points, got ${res.assist_points}`);
    }
    console.log('✓ TEST 2 (Assist scoring - 3 assists = 90 pts): PASSED');
  }

  // Test 3: Damage scoring (1500 damage = 60 pts)
  {
    const res = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 0,
      assists: 0,
      damage: 1500,
      revives: 0,
      recalls: 0,
      survival_minutes: 0,
      placement: 12,
      is_igl: false,
    });
    if (res.damage_points !== 60) {
      throw new Error(`Test 3 Failed: Expected 60 damage points, got ${res.damage_points}`);
    }
    console.log('✓ TEST 3 (Damage scoring - 1500 damage = 60 pts): PASSED');
  }

  // Test 4: Highest-only kill milestone (5 kills = 250 kill pts + 60 milestone pts, not 30+60)
  {
    const res = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 5,
      assists: 0,
      damage: 0,
      revives: 0,
      recalls: 0,
      survival_minutes: 0,
      placement: 12,
      is_igl: false,
    });
    if (res.kill_milestone_points !== 60) {
      throw new Error(`Test 4 Failed: Expected 60 milestone pts for 5 kills, got ${res.kill_milestone_points}`);
    }
    console.log('✓ TEST 4 (Highest-only kill milestone - 5 kills = 60 pts): PASSED');
  }

  // Test 5: Placement scoring (#1 WWCD = 150 pts, #16 = -40 pts)
  {
    const wwcd = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 0,
      assists: 0,
      damage: 0,
      revives: 0,
      recalls: 0,
      survival_minutes: 0,
      placement: 1,
      is_igl: false,
    });
    const bottom = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 0,
      assists: 0,
      damage: 0,
      revives: 0,
      recalls: 0,
      survival_minutes: 0,
      placement: 16,
      is_igl: false,
    });
    if (wwcd.placement_points !== 150 || bottom.placement_points !== -40) {
      throw new Error(`Test 5 Failed: Placement pts incorrect. WWCD: ${wwcd.placement_points}, #16: ${bottom.placement_points}`);
    }
    console.log('✓ TEST 5 (Placement scoring #1=150, #16=-40): PASSED');
  }

  // Test 6: Revive/Recall scoring (2 revives = 20 pts, 1 recall = 15 pts)
  {
    const res = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 0,
      assists: 0,
      damage: 0,
      revives: 2,
      recalls: 1,
      survival_minutes: 0,
      placement: 12,
      is_igl: false,
    });
    if (res.revive_points !== 20 || res.recall_points !== 15) {
      throw new Error(`Test 6 Failed: Revive/Recall pts incorrect. Revive: ${res.revive_points}, Recall: ${res.recall_points}`);
    }
    console.log('✓ TEST 6 (Revive/Recall scoring - 2 revives=20, 1 recall=15): PASSED');
  }

  // Test 7: Survival scoring (20 mins = 40 pts)
  {
    const res = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 0,
      assists: 0,
      damage: 0,
      revives: 0,
      recalls: 0,
      survival_minutes: 20,
      placement: 12,
      is_igl: false,
    });
    if (res.survival_points !== 40) {
      throw new Error(`Test 7 Failed: Expected 40 survival pts, got ${res.survival_points}`);
    }
    console.log('✓ TEST 7 (Survival scoring - 20 mins = 40 pts): PASSED');
  }

  // Test 8: IGL 2x multiplier (Base 100 * 2.0 = 200 pts)
  {
    const res = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 2, // 100 pts
      assists: 0,
      damage: 0,
      revives: 0,
      recalls: 0,
      survival_minutes: 0,
      placement: 12, // 0 pts
      is_igl: true,
    });
    if (res.base_match_points !== 100 || res.final_match_points !== 200) {
      throw new Error(`Test 8 Failed: IGL multiplier expected base 100 -> final 200, got base ${res.base_match_points}, final ${res.final_match_points}`);
    }
    console.log('✓ TEST 8 (IGL 2x multiplier): PASSED');
  }

  // Test 9: Inactive player receives 0 fantasy points
  {
    const res = calculateBgmiScoreBreakdown({
      is_active_player: false,
      kills: 10,
      assists: 5,
      damage: 3000,
      revives: 2,
      recalls: 1,
      survival_minutes: 25,
      placement: 1,
      is_igl: true,
    });
    if (res.final_match_points !== 0 || res.active_player !== false) {
      throw new Error(`Test 9 Failed: Inactive player should receive 0 pts, got ${res.final_match_points}`);
    }
    console.log('✓ TEST 9 (Inactive player receives 0 fantasy points): PASSED');
  }

  // Test 10: Combined player score calculation
  {
    // Active, 3 kills (150 pts + 30 milestone = 180), 2 assists (60), 1000 damage (40), 1 revive (10), 15 mins survival (30), #3 placement (100) -> Base: 420, Non-IGL -> 420
    const res = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 3,
      assists: 2,
      damage: 1000,
      revives: 1,
      recalls: 0,
      survival_minutes: 15,
      placement: 3,
      is_igl: false,
    });
    const expectedBase = 150 + 30 + 60 + 40 + 10 + 30 + 100; // 420
    if (res.base_match_points !== expectedBase || res.final_match_points !== expectedBase) {
      throw new Error(`Test 10 Failed: Expected ${expectedBase}, got base ${res.base_match_points}, final ${res.final_match_points}`);
    }
    console.log('✓ TEST 10 (Combined player score): PASSED');
  }

  // Test 11: 8 and 10 kill milestone correctness
  {
    const m8 = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 8,
      assists: 0,
      damage: 0,
      revives: 0,
      recalls: 0,
      survival_minutes: 0,
      placement: 12,
      is_igl: false,
    });
    const m10 = calculateBgmiScoreBreakdown({
      is_active_player: true,
      kills: 10,
      assists: 0,
      damage: 0,
      revives: 0,
      recalls: 0,
      survival_minutes: 0,
      placement: 12,
      is_igl: false,
    });
    if (m8.kill_milestone_points !== 90 || m10.kill_milestone_points !== 150) {
      throw new Error(`Test 11 Failed: Milestones incorrect. 8 kills=${m8.kill_milestone_points} (exp 90), 10 kills=${m10.kill_milestone_points} (exp 150)`);
    }
    console.log('✓ TEST 11 (8/10 kill milestone correctness): PASSED');
  }

  // Test 12: #1-#16 placement correctness table
  {
    const expectedPlacements: Record<number, number> = {
      1: 150,
      2: 120,
      3: 100,
      4: 90,
      5: 80,
      6: 70,
      7: 60,
      8: 50,
      9: 40,
      10: 20,
      11: 20,
      12: 0,
      13: 0,
      14: -20,
      15: -20,
      16: -40,
    };
    for (let p = 1; p <= 16; p++) {
      const pts = getPlacementPoints(p);
      if (pts !== expectedPlacements[p]) {
        throw new Error(`Test 12 Failed: Placement #${p} expected ${expectedPlacements[p]}, got ${pts}`);
      }
    }
    console.log('✓ TEST 12 (#1–#16 placement correctness): PASSED');
  }

  console.log('--- ALL 12 BGMI SCORING UNIT TESTS PASSED SUCCESSFULLY! ---');
}
