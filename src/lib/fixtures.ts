import { League } from '../types';
import { supabase } from './supabase';

export type FixtureStatus = 'Upcoming' | 'Live' | 'Completed';

export interface UpcomingFixture {
  id: string;
  homeTeam: string;
  awayTeam: string;
  startsAt: string;
  competitionName: string;
  status: FixtureStatus;
}

type FootballMatchRow = {
  id: string;
  home_team_id: string | null;
  away_team_id: string | null;
  match_date: string;
  status: string | null;
};

type CricketMatchRow = {
  id: string;
  opponent: string | null;
  match_date: string;
  is_finalized: boolean | null;
};

const footballStatus = (status: string | null): FixtureStatus => {
  const value = String(status ?? '').toLowerCase();
  if (value.includes('live') || value.includes('progress') || value === '1h' || value === '2h' || value === 'ht') return 'Live';
  if (['finished', 'completed', 'ft', 'aet', 'pen'].some((item) => value.includes(item))) return 'Completed';
  return 'Upcoming';
};

const splitCricketOpponent = (opponent: string | null, fallbackHome: string) => {
  const label = String(opponent ?? '').trim();
  const teams = label.split(/\s+(?:vs?\.?|@)\s+/i).map((team) => team.trim()).filter(Boolean);

  if (teams.length >= 2) {
    return { homeTeam: teams[0], awayTeam: teams[1] };
  }

  return {
    homeTeam: fallbackHome,
    awayTeam: label || 'Opponent TBA',
  };
};

async function fetchFootballFixtures(league: League): Promise<UpcomingFixture[]> {
  if (!league.footballCompetitionId) return [];

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('football_matches')
    .select('id, home_team_id, away_team_id, match_date, status')
    .eq('competition_id', league.footballCompetitionId)
    .gte('match_date', now)
    .order('match_date', { ascending: true })
    .limit(12);

  if (error || !data) {
    console.warn('Unable to fetch football fixtures:', error?.message);
    return [];
  }

  const rows = data as FootballMatchRow[];
  const teamIds = Array.from(new Set(rows.flatMap((row) => [row.home_team_id, row.away_team_id]).filter((id): id is string => Boolean(id))));
  const teamNames = new Map<string, string>();

  if (teamIds.length > 0) {
    const { data: teams, error: teamsError } = await supabase
      .from('football_teams')
      .select('id, name')
      .in('id', teamIds);

    if (!teamsError) teams?.forEach((team) => teamNames.set(team.id, team.name));
  }

  const { data: competition } = await supabase
    .from('football_competitions')
    .select('name')
    .eq('id', league.footballCompetitionId)
    .maybeSingle();

  return rows.map((row) => ({
    id: row.id,
    homeTeam: (row.home_team_id && teamNames.get(row.home_team_id)) || 'Home TBA',
    awayTeam: (row.away_team_id && teamNames.get(row.away_team_id)) || 'Away TBA',
    startsAt: row.match_date,
    competitionName: competition?.name || league.name,
    status: footballStatus(row.status),
  }));
}

async function fetchCricketFixtures(league: League): Promise<UpcomingFixture[]> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('cricket_matches')
    .select('id, opponent, match_date, is_finalized')
    .eq('league_id', league.id)
    .gte('match_date', now)
    .eq('is_finalized', false)
    .order('match_date', { ascending: true })
    .limit(12);

  if (error || !data) {
    console.warn('Unable to fetch cricket fixtures:', error?.message);
    return [];
  }

  return (data as CricketMatchRow[]).map((row) => {
    const teams = splitCricketOpponent(row.opponent, league.name);
    return {
      id: row.id,
      homeTeam: teams.homeTeam,
      awayTeam: teams.awayTeam,
      startsAt: row.match_date,
      competitionName: league.name,
      status: row.is_finalized ? 'Completed' : 'Upcoming',
    };
  });
}

/** Returns upcoming fixtures for the selected Football or Cricket league without hardcoding a competition name. */
export async function fetchUpcomingFixtures(league: League): Promise<UpcomingFixture[]> {
  if (league.sport === 'Football') return fetchFootballFixtures(league);
  if (league.sport === 'Cricket') return fetchCricketFixtures(league);
  return [];
}
