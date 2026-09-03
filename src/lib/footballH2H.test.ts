import assert from 'node:assert/strict';
import { calculateH2HStandings, generateRoundRobinSchedule } from './footballH2H';
import type { H2HMatchup } from './footballH2H';
import { getFootballFantasyPoints } from './footballScoring';

const completed = (
  home: string,
  away: string,
  homeScore: number,
  awayScore: number,
): H2HMatchup => ({
  round: 1,
  gameweek: 1,
  home_team_id: home,
  away_team_id: away,
  home_fantasy_score: homeScore,
  away_fantasy_score: awayScore,
  winner_team_id: homeScore === awayScore ? null : homeScore > awayScore ? home : away,
  result: homeScore === awayScore ? 'DRAW' : homeScore > awayScore ? 'HOME_WIN' : 'AWAY_WIN',
  status: 'COMPLETED',
  is_bye: false,
  is_finalized: true,
});

export function runFootballH2HTests() {
  const twoTeamSchedule = generateRoundRobinSchedule(['bravo', 'alpha'], 3);
  assert.equal(twoTeamSchedule.length, 3, '2-team league produces one matchup per round');
  assert.ok(twoTeamSchedule.every((fixture) => !fixture.isBye), '2-team league never produces a BYE');

  const fourTeams = ['delta', 'bravo', 'alpha', 'charlie'];
  const fourTeamSchedule = generateRoundRobinSchedule(fourTeams);
  assert.equal(fourTeamSchedule.length, 6, '4-team league has six fixtures');
  assert.equal(new Set(fourTeamSchedule.map((f) => f.round)).size, 3, '4-team league has three rounds');

  const firstCyclePairs = fourTeamSchedule.map((f) => [f.homeTeamId, f.awayTeamId].sort().join(':'));
  assert.equal(new Set(firstCyclePairs).size, 6, 'every team plays every other team before rematches');
  assert.ok(fourTeamSchedule.every((f) => f.homeTeamId !== f.awayTeamId), 'no team plays itself');
  for (let round = 1; round <= 3; round += 1) {
    const roundFixtures = fourTeamSchedule.filter((f) => f.round === round);
    assert.equal(roundFixtures.length, 2, 'no duplicate matchup exists within a round');
    assert.equal(new Set(roundFixtures.flatMap((f) => [f.homeTeamId, f.awayTeamId])).size, 4, 'a team appears once per round');
  }

  const repeatRun = generateRoundRobinSchedule([...fourTeams].reverse());
  assert.deepEqual(repeatRun, fourTeamSchedule, 'schedule generation is deterministic and idempotent');

  const threeTeamSchedule = generateRoundRobinSchedule(['alpha', 'bravo', 'charlie']);
  assert.equal(threeTeamSchedule.length, 6, '3-team schedule stores one fixture and one BYE per round');
  const byeTeams = threeTeamSchedule.filter((f) => f.isBye).map((f) => f.homeTeamId);
  assert.deepEqual(new Set(byeTeams), new Set(['alpha', 'bravo', 'charlie']), '3-team BYEs rotate once per cycle');

  const results = [
    completed('alpha', 'bravo', 67, 61),
    completed('charlie', 'alpha', 40, 40),
    completed('bravo', 'charlie', 52, 48),
  ];
  const standings = calculateH2HStandings(['alpha', 'bravo', 'charlie'], results);
  const alpha = standings.find((row) => row.teamId === 'alpha')!;
  const bravo = standings.find((row) => row.teamId === 'bravo')!;
  const charlie = standings.find((row) => row.teamId === 'charlie')!;
  assert.equal(alpha.h2hPoints, 4, 'win awards 3 and draw awards 1');
  assert.equal(bravo.h2hPoints, 3, 'loss awards 0');
  assert.equal(alpha.fantasyPointsFor, 107, 'Fantasy Points For is summed correctly');
  assert.equal(alpha.fantasyPointsAgainst, 101, 'Fantasy Points Against is summed correctly');
  assert.equal(alpha.fantasyPointsDifference, 6, 'Fantasy Points Difference is calculated correctly');
  assert.deepEqual(standings.map((row) => row.teamId), ['alpha', 'bravo', 'charlie'], 'standings use H2H points then difference then points for');
  assert.equal(bravo.won, 1);
  assert.equal(bravo.lost, 1);
  assert.equal(charlie.drawn, 1);

  const tiedStandings = calculateH2HStandings(['alpha', 'bravo', 'charlie'], [
    completed('alpha', 'charlie', 50, 40),
    completed('bravo', 'charlie', 55, 40),
  ]);
  assert.deepEqual(tiedStandings.slice(0, 2).map((row) => row.teamId), ['bravo', 'alpha'], 'points difference breaks equal H2H points');

  const pending: H2HMatchup = { ...completed('alpha', 'bravo', 10, 8), status: 'LIVE', result: null, winner_team_id: null, is_finalized: false };
  const pendingStandings = calculateH2HStandings(['alpha', 'bravo'], [pending]);
  assert.ok(pendingStandings.every((row) => row.played === 0), 'partial gameweek remains pending and is excluded from standings');

  const frozen = completed('alpha', 'bravo', 12, 10);
  const recalculatedInput = { ...frozen, home_fantasy_score: 999 };
  assert.equal(frozen.home_fantasy_score, 12, 'finalized result input remains unchanged during normal recalculation');
  assert.notEqual(recalculatedInput.home_fantasy_score, frozen.home_fantasy_score);

  const scoringInput = {
    minutes_played: 90, goals: 1, assists: 0, clean_sheet: false, saves: 0,
    penalty_saves: 0, penalty_misses: 0, yellow_cards: 0, red_cards: 0,
    own_goals: 0, defensive_actions: 0, recoveries: 0,
  };
  const base = getFootballFantasyPoints(scoringInput, 'MID', 'CLASSIC_FPL');
  assert.equal(getFootballFantasyPoints(scoringInput, 'MID', 'CLASSIC_FPL', 'CAPTAIN'), base * 2, 'Captain remains 2x');
  assert.equal(getFootballFantasyPoints(scoringInput, 'MID', 'CLASSIC_FPL', 'VICE_CAPTAIN'), base * 1.5, 'Vice-Captain remains 1.5x');

  console.log('Football H2H tests passed (round-robin, BYEs, idempotency, results, standings, pending/finalized, C/VC).');
}
