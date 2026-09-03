export type H2HStatus = 'PENDING' | 'LIVE' | 'COMPLETED' | 'BYE';
export type H2HResult = 'HOME_WIN' | 'AWAY_WIN' | 'DRAW' | 'BYE' | null;

export type H2HMatchup = {
  id?: string;
  league_id?: string;
  round: number;
  gameweek: number;
  home_team_id: string;
  away_team_id: string | null;
  home_fantasy_score: number;
  away_fantasy_score: number;
  winner_team_id: string | null;
  result: H2HResult;
  status: H2HStatus;
  is_bye: boolean;
  is_finalized: boolean;
  finalized_at?: string | null;
};

export type H2HStanding = {
  rank: number;
  teamId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  fantasyPointsFor: number;
  fantasyPointsAgainst: number;
  fantasyPointsDifference: number;
  h2hPoints: number;
};

export type RoundRobinFixture = {
  round: number;
  homeTeamId: string;
  awayTeamId: string | null;
  isBye: boolean;
};

/** Deterministic circle-method schedule used by tests and kept aligned with the SQL generator. */
export function generateRoundRobinSchedule(teamIds: string[], totalRounds?: number): RoundRobinFixture[] {
  const uniqueIds = Array.from(new Set(teamIds)).sort();
  if (uniqueIds.length < 2) return [];

  const rotation: Array<string | null> = uniqueIds.length % 2 === 0 ? [...uniqueIds] : [...uniqueIds, null];
  const cycleRounds = rotation.length - 1;
  const rounds = Math.max(totalRounds ?? cycleRounds, cycleRounds);
  const fixtures: RoundRobinFixture[] = [];

  for (let round = 1; round <= rounds; round += 1) {
    const roundInCycle = ((round - 1) % cycleRounds) + 1;
    const cycle = Math.floor((round - 1) / cycleRounds);
    const current = [...rotation];

    for (let turn = 1; turn < roundInCycle; turn += 1) {
      current.splice(1, 0, current.pop() ?? null);
    }

    for (let pair = 0; pair < current.length / 2; pair += 1) {
      const left = current[pair];
      const right = current[current.length - 1 - pair];
      if (left === null || right === null) {
        fixtures.push({ round, homeTeamId: left ?? right!, awayTeamId: null, isBye: true });
        continue;
      }

      const reverse = (roundInCycle + pair + 1 + cycle) % 2 !== 0;
      fixtures.push({
        round,
        homeTeamId: reverse ? right : left,
        awayTeamId: reverse ? left : right,
        isBye: false,
      });
    }
  }

  return fixtures;
}
export function calculateH2HStandings(teamIds: string[], matchups: H2HMatchup[]): H2HStanding[] {
  const rows = new Map<string, Omit<H2HStanding, 'rank'>>();
  teamIds.forEach((teamId) => rows.set(teamId, {
    teamId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    fantasyPointsFor: 0,
    fantasyPointsAgainst: 0,
    fantasyPointsDifference: 0,
    h2hPoints: 0,
  }));

  matchups.filter((matchup) => matchup.is_finalized && !matchup.is_bye && matchup.away_team_id).forEach((matchup) => {
    const home = rows.get(matchup.home_team_id);
    const away = rows.get(matchup.away_team_id!);
    if (!home || !away) return;

    home.played += 1;
    away.played += 1;
    home.fantasyPointsFor += matchup.home_fantasy_score;
    home.fantasyPointsAgainst += matchup.away_fantasy_score;
    away.fantasyPointsFor += matchup.away_fantasy_score;
    away.fantasyPointsAgainst += matchup.home_fantasy_score;

    if (matchup.result === 'DRAW') {
      home.drawn += 1;
      away.drawn += 1;
      home.h2hPoints += 1;
      away.h2hPoints += 1;
    } else if (matchup.winner_team_id === home.teamId) {
      home.won += 1;
      away.lost += 1;
      home.h2hPoints += 3;
    } else if (matchup.winner_team_id === away.teamId) {
      away.won += 1;
      home.lost += 1;
      away.h2hPoints += 3;
    }
  });

  return Array.from(rows.values())
    .map((row) => ({
      ...row,
      fantasyPointsFor: Math.round(row.fantasyPointsFor * 100) / 100,
      fantasyPointsAgainst: Math.round(row.fantasyPointsAgainst * 100) / 100,
      fantasyPointsDifference: Math.round((row.fantasyPointsFor - row.fantasyPointsAgainst) * 100) / 100,
    }))
    .sort((a, b) => b.h2hPoints - a.h2hPoints
      || b.fantasyPointsDifference - a.fantasyPointsDifference
      || b.fantasyPointsFor - a.fantasyPointsFor
      || a.teamId.localeCompare(b.teamId))
    .map((row, index) => ({ ...row, rank: index + 1 }));
}
