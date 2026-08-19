import { FootballMatchStatsInput } from "../footballScoring";

/**
 * Normalizes raw API-Football response into FootballMatchStatsInput.
 * 
 * Provider Limitations:
 * - recoveries: Unsupported by API-Football. Set to 0 per requirements.
 */
export function mapToMatchStatsInput(playerStats: any): FootballMatchStatsInput {
  const stats = playerStats.statistics[0];
  
  if (!stats) {
    return {
      minutes_played: 0,
      goals: 0,
      assists: 0,
      clean_sheet: false,
      saves: 0,
      penalty_saves: 0,
      penalty_misses: 0,
      yellow_cards: 0,
      red_cards: 0,
      own_goals: 0,
      defensive_actions: 0,
      recoveries: 0,
      conceded_goals: 0
    };
  }

  const minutes = stats.games.minutes || 0;
  const conceded = stats.goals.conceded || 0;

  // Defensive Actions derived from component stats as required by scoring engine
  const tackles = stats.tackles.total || 0;
  const interceptions = stats.tackles.interceptions || 0;
  const blocks = stats.tackles.blocks || 0;
  const clearances = stats.tackles.clearances || 0;
  
  const defensiveActions = tackles + interceptions + blocks + clearances;

  return {
    minutes_played: minutes,
    goals: stats.goals.total || 0,
    assists: stats.goals.assists || 0,
    clean_sheet: minutes >= 60 && conceded === 0,
    saves: stats.goals.saves || 0,
    penalty_saves: stats.penalty.saved || 0,
    penalty_misses: stats.penalty.missed || 0,
    yellow_cards: stats.cards.yellow || 0,
    red_cards: stats.cards.red || 0,
    own_goals: stats.goals.owngoals || 0,
    defensive_actions: defensiveActions,
    // recoveries = 0 is a provider limitation of API-Football (ballRecovery unsupported), 
    // not a claim that the player actually had zero recoveries.
    recoveries: 0,
    conceded_goals: conceded
  };
}
