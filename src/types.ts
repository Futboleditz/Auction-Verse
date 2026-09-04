export type SportType = 'Football' | 'Cricket' | 'BGMI' | 'Free Fire' | 'Basketball';

export type PlayerRole = 
  | 'Batsman' | 'Bowler' | 'All-Rounder' | 'Wicket-Keeper'
  | 'Forward' | 'Midfielder' | 'Defender' | 'Goalkeeper'
  | 'Guard' | 'Center'
  | 'Entry Fragger' | 'Sniper' | 'IGL' | 'Support';

export interface Player {
  id: string;
  name: string;
  role: PlayerRole;
  sport: SportType;
  realTeam: string;
  countryOrCity?: string;
  basePrice: number;
  currentBid: number;
  highestBidderTeamId: string | null;
  status: 'UNSOLD' | 'ON_BLOCK' | 'SOLD';
  soldToTeamId?: string;
  soldAmount?: number;
  fantasyPoints: number;
  image?: string;
  stats: {
    matches: number;
    runsOrGoals?: number;
    wicketsOrAssists?: number;
    averageOrRating: number;
  };
}

export interface Team {
  id: string;
  leagueId: string;
  managerName: string;
  teamName: string;
  avatar: string;
  budget: number;
  remainingBudget: number;
  playersCount: number;
  maxPlayers: number;
  playerIds: string[];
  isReady?: boolean;
}

export interface League {
  id: string;
  name: string;
  sport: SportType;
  inviteCode: string;
  status: 'UPCOMING' | 'LIVE_AUCTION' | 'SEASON_ACTIVE' | 'COMPLETED';
  mode?: 'AUCTION' | 'DRAFT';
  auctionMode?: 'LIVE' | 'MANUAL';
  commissionerId?: string;
  totalBudgetPerTeam: number;
  basePlayerPrice?: number;
  maxSquadSize: number;
  minBidIncrement: number;
  teamsCount: number;
  maxTeams: number;
  reauctionEnabled?: boolean;
  scoringRosterType?: 'TOP_11' | 'ALL_PLAYERS';
  footballScoringRuleset?: 'CLASSIC_FPL' | 'AUCTIONROOM_CUSTOM';
  leadershipChangePolicy?: 'UNLIMITED' | 'ONCE_PER_WEEK' | 'LIMITED';
  leadershipChangeLimit?: number;
  tradesEnabled?: boolean;
  waiversEnabled?: boolean;
  esportsActiveCount?: number;
  defaultWaiverBudget?: number;
  weeklyWaiverLimit?: number;
  waiverLockHours?: number;
  footballCompetitionId?: string | null;
  esportsTournamentId?: string | null;
  initialPlayerPoolIds?: string[];
  createdAt: string;
}

export interface BidRecord {
  id: string;
  playerId: string;
  teamId: string;
  teamName: string;
  amount: number;
  timestamp: string;
}

export interface AuctionSession {
  leagueId: string;
  currentPlayerId: string | null;
  currentBid: number;
  highestBidderTeamId: string | null;
  timerSeconds: number;
  isPaused: boolean;
  bidHistory: BidRecord[];
}
