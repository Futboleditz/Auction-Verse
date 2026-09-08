import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

interface AuctionRecentBiddingProps {
  leagueId: string;
}

type RecentBid = {
  id: string;
  player_id: string;
  team_id: string;
  bid_amount: number;
  bid_timestamp: string;
  player_name: string;
  team_name: string;
};

export const AuctionRecentBidding: React.FC<AuctionRecentBiddingProps> = ({ leagueId }) => {
  const [bids, setBids] = useState<RecentBid[]>([]);

  const loadBids = useCallback(async () => {
    if (!leagueId) return;

    const { data: bidRows, error } = await supabase
      .from('auction_bids')
      .select('id, player_id, team_id, bid_amount, bid_timestamp')
      .eq('league_id', leagueId)
      .order('bid_timestamp', { ascending: false })
      .limit(12);

    if (error || !bidRows) {
      if (error) console.warn('[AuctionRecentBidding] Failed to load bids:', error.message);
      setBids([]);
      return;
    }

    const playerIds = Array.from(new Set(bidRows.map((b: any) => b.player_id).filter(Boolean)));
    const teamIds = Array.from(new Set(bidRows.map((b: any) => b.team_id).filter(Boolean)));
    const playerMap: Record<string, string> = {};
    const teamMap: Record<string, string> = {};

    if (playerIds.length) {
      const { data: players } = await supabase.from('football_players').select('id, name').in('id', playerIds);
      (players || []).forEach((p: any) => { playerMap[p.id] = p.name; });
    }

    if (teamIds.length) {
      const { data: teams } = await supabase.from('teams').select('id, team_name').in('id', teamIds);
      (teams || []).forEach((t: any) => { teamMap[t.id] = t.team_name; });
    }

    setBids(bidRows.map((b: any) => ({
      ...b,
      player_name: playerMap[b.player_id] || 'Player',
      team_name: teamMap[b.team_id] || 'Team',
    })));
  }, [leagueId]);

  useEffect(() => {
    loadBids();
    const channel = supabase
      .channel(`auction-recent-bids-${leagueId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'auction_bids',
        filter: `league_id=eq.${leagueId}`,
      }, () => loadBids())
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [leagueId, loadBids]);

  return (
    <section className="mx-auto mt-4 max-w-[1480px] border border-[var(--border)] bg-[var(--primary-bg)] text-[var(--text-primary)]">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
        <div>
          <div className="text-xs font-semibold">Recent bidding</div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">Latest live bids across all teams</div>
        </div>
        <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{bids.length}</span>
      </div>

      {bids.length === 0 ? (
        <div className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">No bids recorded yet.</div>
      ) : (
        <div className="divide-y divide-[var(--border)]">
          {bids.map((bid) => (
            <div key={bid.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">{bid.player_name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                  <span>{bid.team_name}</span><span>•</span>
                  <span>{new Date(bid.bid_timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                </div>
              </div>
              <div className="text-sm font-semibold tabular-nums">{Number(bid.bid_amount).toFixed(1)} CR</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
