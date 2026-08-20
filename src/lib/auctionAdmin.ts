import { supabase } from './supabase';

export interface UpcomingAuctionPlayer {
  id: string;
  name: string;
  role: string;
  real_team: string;
  country_or_city: string | null;
  base_price: number;
  photo_url?: string | null;
  queue_position: number;
}

export async function fetchUpcomingAuctionPlayers(
  leagueId: string,
  auctionSessionId: string,
  limit = 4
): Promise<UpcomingAuctionPlayer[]> {
  if (!leagueId || !auctionSessionId) return [];

  const { data: queueRows, error: queueError } = await supabase
    .from('auction_player_queue')
    .select('player_id, queue_position')
    .eq('league_id', leagueId)
    .eq('auction_session_id', auctionSessionId)
    .eq('status', 'PENDING')
    .order('queue_position', { ascending: true })
    .limit(limit);

  if (queueError || !queueRows?.length) {
    if (queueError) console.error('[fetchUpcomingAuctionPlayers] queue error:', queueError);
    return [];
  }

  const playerIds = queueRows.map((row) => row.player_id);
  const { data: players, error: playersError } = await supabase
    .from('football_players')
    .select('id, name, position, team_id, photo_url, football_teams(name)')
    .in('id', playerIds);

  if (playersError || !players) {
    if (playersError) console.error('[fetchUpcomingAuctionPlayers] player error:', playersError);
    return [];
  }

  const playerMap = new Map(players.map((player: any) => [player.id, player]));

  return queueRows.flatMap((row) => {
    const player: any = playerMap.get(row.player_id);
    if (!player) return [];
    return [{
      id: player.id,
      name: player.name,
      role: player.position || 'Player',
      real_team: player.football_teams?.name || 'Club',
      country_or_city: null,
      base_price: 1,
      photo_url: player.photo_url || null,
      queue_position: row.queue_position,
    }];
  });
}

export async function updateAuctionTeamPurse(
  leagueId: string,
  teamId: string,
  remainingBudget: number
): Promise<{ success: boolean; remainingBudget?: number; error?: string }> {
  if (!Number.isFinite(remainingBudget) || remainingBudget < 0) {
    return { success: false, error: 'Purse cannot be negative.' };
  }

  const { data, error } = await supabase.rpc('auction_commissioner_set_purse', {
    p_league_id: leagueId,
    p_team_id: teamId,
    p_remaining_budget: remainingBudget,
  });

  if (error) return { success: false, error: error.message };
  return { success: true, remainingBudget: Number(data) };
}

export async function revertAuctionPurchaseToUnsold(
  leagueId: string,
  squadMemberId: string
): Promise<{ success: boolean; refunded?: number; error?: string }> {
  const { data, error } = await supabase.rpc('auction_commissioner_revert_purchase', {
    p_league_id: leagueId,
    p_squad_member_id: squadMemberId,
  });

  if (error) return { success: false, error: error.message };
  return {
    success: Boolean(data?.success ?? true),
    refunded: Number(data?.refunded || 0),
  };
}
