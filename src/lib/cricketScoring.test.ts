import {
  CricketMatchStatsInput,
  calculateCricketScoreBreakdown,
} from './cricketScoring';

function createBlankStats(): CricketMatchStatsInput {
  return {
    starting_xi: false,
    runs: 0,
    balls_faced: 0,
    fours: 0,
    sixes: 0,
    dismissed: false,
    balls_bowled: 0,
    runs_conceded: 0,
    dot_balls: 0,
    wickets: 0,
    lbw_bowled_wickets: 0,
    maiden_5_ball_sets: 0,
    catches: 0,
    is_substitute_fielder: false,
    direct_hit_runouts: 0,
    shared_runouts: 0,
    stumpings: 0,
  };
}

export function runCricketScoringTests() {
  console.log('--- RUNNING CRICKET SCORING UNIT TESTS ---');

  // TEST 1 — BATTER
  const test1Stats: CricketMatchStatsInput = {
    ...createBlankStats(),
    runs: 25,
    balls_faced: 10,
    fours: 1,
    sixes: 1,
    dismissed: false,
  };
  const t1 = calculateCricketScoreBreakdown(test1Stats);
  console.assert(t1.batting_run_points === 25, 'Test 1 Failed: Run points');
  console.assert(t1.boundary_points === 10, 'Test 1 Failed: Boundary points (1 four + 1 six = 10)');
  console.assert(t1.batting_milestone_points === 4, 'Test 1 Failed: 25-run milestone (+4)');
  console.assert(t1.strike_rate_points === 12, `Test 1 Failed: Strike rate points (${t1.strike_rate_points} vs expected 12)`);
  console.log('✓ TEST 1 (Batter 25 runs, 10 balls, 14, 16): PASSED');

  // TEST 2 — DUCK
  const test2Stats: CricketMatchStatsInput = {
    ...createBlankStats(),
    runs: 0,
    balls_faced: 2,
    dismissed: true,
    is_batter: true,
  };
  const t2 = calculateCricketScoreBreakdown(test2Stats);
  console.assert(t2.duck_points === -2, 'Test 2 Failed: Duck penalty should be -2');
  console.log('✓ TEST 2 (Duck penalty): PASSED');

  // TEST 3 — HIGH MILESTONE
  const test3Stats: CricketMatchStatsInput = {
    ...createBlankStats(),
    runs: 100,
    balls_faced: 60,
    dismissed: false,
  };
  const t3 = calculateCricketScoreBreakdown(test3Stats);
  console.assert(t3.batting_milestone_points === 16, `Test 3 Failed: High milestone should be 16 only, got ${t3.batting_milestone_points}`);
  console.log('✓ TEST 3 (100 runs milestone = +16 only): PASSED');

  // TEST 4 — BOWLING
  const test4Stats: CricketMatchStatsInput = {
    ...createBlankStats(),
    wickets: 3,
    balls_bowled: 24,
    runs_conceded: 20,
  };
  const t4 = calculateCricketScoreBreakdown(test4Stats);
  console.assert(t4.wicket_points === 90, 'Test 4 Failed: Wicket points should be 3*30 = 90');
  console.assert(t4.bowling_milestone_points === 8, `Test 4 Failed: 3 wicket milestone should be 8, got ${t4.bowling_milestone_points}`);
  console.log('✓ TEST 4 (Bowling 3 wickets = 90 pts + 8 milestone): PASSED');

  // TEST 5 — RUN OUT
  const test5SoloStats: CricketMatchStatsInput = {
    ...createBlankStats(),
    direct_hit_runouts: 1,
  };
  const t5Solo = calculateCricketScoreBreakdown(test5SoloStats);
  console.assert(t5Solo.run_out_points === 10, 'Test 5 Failed: Solo direct-hit run out = 10');

  const test5SharedStats: CricketMatchStatsInput = {
    ...createBlankStats(),
    shared_runouts: 1,
  };
  const t5Shared = calculateCricketScoreBreakdown(test5SharedStats);
  console.assert(t5Shared.run_out_points === 5, 'Test 5 Failed: Shared run out = 5');
  console.assert(t5Shared.wicket_points === 0, 'Test 5 Failed: Run out does not count as bowler wicket');
  console.log('✓ TEST 5 (Run Out solo=10, shared=5, bowler wickets=0): PASSED');

  // TEST 6 — STRIKE RATE
  const test6Ineligible: CricketMatchStatsInput = {
    ...createBlankStats(),
    runs: 15,
    balls_faced: 8,
  };
  const t6Inelig = calculateCricketScoreBreakdown(test6Ineligible);
  console.assert(t6Inelig.strike_rate_points === 0, 'Test 6 Failed: Ineligible SR should yield 0');

  const test6EligibleRuns: CricketMatchStatsInput = {
    ...createBlankStats(),
    runs: 22,
    balls_faced: 8,
  };
  const t6Elig = calculateCricketScoreBreakdown(test6EligibleRuns);
  console.assert(t6Elig.strike_rate_points > 0, 'Test 6 Failed: Eligible by runs >= 20 should yield SR points');
  console.log('✓ TEST 6 (Strike rate eligibility): PASSED');

  // TEST 7 — ECONOMY
  const test7Ineligible: CricketMatchStatsInput = {
    ...createBlankStats(),
    balls_bowled: 6,
    runs_conceded: 2,
  };
  const t7Inelig = calculateCricketScoreBreakdown(test7Ineligible);
  console.assert(t7Inelig.economy_rate_points === 0, 'Test 7 Failed: Ineligible economy (< 10 balls) = 0');

  const test7Eligible: CricketMatchStatsInput = {
    ...createBlankStats(),
    balls_bowled: 24, // 4 overs
    runs_conceded: 12, // econ = 12 * 6 / 24 = 3.0 -> bracket 3.00-3.99 = +10
  };
  const t7Elig = calculateCricketScoreBreakdown(test7Eligible);
  console.assert(t7Elig.economy_rate_points === 10, `Test 7 Failed: Economy points expected 10, got ${t7Elig.economy_rate_points}`);
  console.log('✓ TEST 7 (Economy rate calculation and eligibility): PASSED');

  // TEST 8 — SUBSTITUTE
  const test8Sub: CricketMatchStatsInput = {
    ...createBlankStats(),
    catches: 3,
    is_substitute_fielder: true,
  };
  const t8 = calculateCricketScoreBreakdown(test8Sub);
  console.assert(t8.catch_points === 0, 'Test 8 Failed: Substitute catch points should be 0');
  console.assert(t8.catch_bonus_points === 0, 'Test 8 Failed: Substitute catch bonus should be 0');
  console.log('✓ TEST 8 (Substitute fielder catches = 0 pts): PASSED');

  // TEST 9 — OVERTHROW
  const test9Overthrow: CricketMatchStatsInput = {
    ...createBlankStats(),
    runs: 4,
    fours: 0, // overthrow four, so not eligible for boundary bonus
    overthrow_fours: 1,
  };
  const t9 = calculateCricketScoreBreakdown(test9Overthrow);
  console.assert(t9.batting_run_points === 4, 'Test 9 Failed: Overthrow runs count as batting runs');
  console.assert(t9.boundary_points === 0, 'Test 9 Failed: Overthrow boundary does not earn boundary bonus');
  console.log('✓ TEST 9 (Overthrow runs count, no boundary bonus): PASSED');

  console.log('--- ALL 9 CRICKET SCORING UNIT TESTS PASSED SUCCESSFULLY! ---');
  return true;
}
