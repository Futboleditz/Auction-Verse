import React, { useState, useEffect, useCallback } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Trophy,
  Users,
  Wallet,
  DollarSign,
  TrendingUp,
  CheckCircle2,
  Crown,
  ChevronLeft,
  ArrowUpDown,
  ListFilter,
  Sparkles,
  Shield,
  Activity,
  Layers,
} from 'lucide-react';
import { League } from '../types';
import { Profile } from '../lib/supabase';
import {
  DbLeague,
  AuctionSummaryStats,
  fetchAuctionSummaryDataFromDb,
  fetchLeagueByIdFromDb,
} from '../lib/db';

interface AuctionSummaryProps {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
}

export const AuctionSummary: React.FC<AuctionSummaryProps> = ({
  activeLeague,
  user,
  profile,
  setCurrentTab,
}) => {
  const leagueId = activeLeague.id;
  const [dbLeague, setDbLeague] = useState<DbLeague | null>(null);
  const [summaryStats, setSummaryStats] = useState<AuctionSummaryStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [sortBy, setSortBy] = useState<'NEWEST' | 'HIGHEST_PRICE' | 'LOWEST_PRICE'>('NEWEST');

  const loadSummary = useCallback(async () => {
    if (!leagueId) return;
    setIsLoading(true);
    try {
      const l = await fetchLeagueByIdFromDb(leagueId);
      setDbLeague(l);

      const stats = await fetchAuctionSummaryDataFromDb(leagueId);
      setSummaryStats(stats);
    } catch (err) {
      console.error('Failed to load auction summary:', err);
    } finally {
      setIsLoading(false);
    }
  }, [leagueId]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // Sorted transaction list
  const sortedTransactions = React.useMemo(() => {
    if (!summaryStats?.transactions) return [];
    const list = [...summaryStats.transactions];
    if (sortBy === 'HIGHEST_PRICE') {
      return list.sort((a, b) => b.acquired_price - a.acquired_price);
    }
    if (sortBy === 'LOWEST_PRICE') {
      return list.sort((a, b) => a.acquired_price - b.acquired_price);
    }
    // Default NEWEST
    return list.sort((a, b) => new Date(b.acquired_at).getTime() - new Date(a.acquired_at).getTime());
  }, [summaryStats?.transactions, sortBy]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-3 text-slate-400">
        <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold">Loading Auction Summary & Transactions...</p>
      </div>
    );
  }

  const isSeasonActive = dbLeague?.status === 'SEASON_ACTIVE' || dbLeague?.status === 'COMPLETED';

  return (
    <div className="space-y-6 text-slate-100">
      {/* HEADER */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setCurrentTab('lobby')}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition-colors cursor-pointer border border-slate-700 shrink-0"
            title="Back to Lobby"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                {dbLeague?.sport || 'SPORTS'}
              </span>
              <span
                className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded flex items-center gap-1 ${
                  isSeasonActive
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                {isSeasonActive ? 'SEASON ACTIVE' : 'AUCTION SUMMARY'}
              </span>
            </div>
            <h1 className="text-xl font-black text-slate-100 mt-1">
              {dbLeague?.name || activeLeague.name} — Auction Recap
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentTab('roster')}
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-4 py-2.5 rounded-xl text-xs shadow-lg transition-all cursor-pointer flex items-center gap-1.5 min-h-[40px]"
          >
            <Users className="w-4 h-4" />
            <span>View My Roster</span>
          </button>
        </div>
      </div>

      {/* STATS OVERVIEW GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Players Sold
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-emerald-400">{summaryStats?.totalSold || 0}</span>
            <span className="text-xs text-slate-500">Acquired</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Players Unsold
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-slate-300">{summaryStats?.totalUnsold || 0}</span>
            <span className="text-xs text-slate-500">Remaining</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Total CR Spent
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-black text-amber-400">
              {summaryStats?.totalCrSpent.toFixed(1) || 0} CR
            </span>
            <span className="text-xs text-slate-500">League Total</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1 col-span-2 lg:col-span-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block flex items-center gap-1">
            <Crown className="w-3 h-3 text-amber-400" />
            Most Expensive Player
          </span>
          {summaryStats?.highestPurchase ? (
            <div>
              <span className="text-sm font-black text-slate-100 truncate block">
                {summaryStats.highestPurchase.playerName}
              </span>
              <span className="text-[11px] text-amber-300 font-bold">
                {summaryStats.highestPurchase.price} CR ({summaryStats.highestPurchase.teamName})
              </span>
            </div>
          ) : (
            <span className="text-xs text-slate-500 italic">None yet</span>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1 col-span-2 lg:col-span-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Largest Squad Size
          </span>
          {summaryStats?.teamWithMostPlayers ? (
            <div>
              <span className="text-sm font-black text-slate-100 truncate block">
                {summaryStats.teamWithMostPlayers.teamName}
              </span>
              <span className="text-[11px] text-emerald-400 font-bold">
                {summaryStats.teamWithMostPlayers.count} Players
              </span>
            </div>
          ) : (
            <span className="text-xs text-slate-500 italic">None yet</span>
          )}
        </div>
      </div>

      {/* TEAM RECAP SUMMARY CARDS */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 shadow-xl">
        <h3 className="text-sm font-black text-slate-100 flex items-center gap-2">
          <Shield className="w-4 h-4 text-amber-400" />
          Franchise Squad Standings
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(summaryStats?.teamsSummary || []).map((t) => {
            const startingBudget = dbLeague?.total_budget_per_team || t.budget || 100;
            const spent = Math.max(0, startingBudget - t.remaining_budget);
            const maxSquad = dbLeague?.max_squad_size || 12;

            return (
              <div
                key={t.id}
                className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
                  <div>
                    <h4 className="text-sm font-black text-slate-100">{t.team_name}</h4>
                    <p className="text-[11px] text-slate-400">
                      Manager: <span className="text-slate-300 font-bold">@{t.manager_username}</span>
                    </p>
                  </div>
                  <span className="text-[10px] font-black px-2 py-1 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                    {t.players_count} / {maxSquad} Players
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-slate-900 p-2 rounded-xl border border-slate-800">
                    <span className="text-[9px] text-slate-400 uppercase font-bold block">Start</span>
                    <span className="font-extrabold text-slate-200">{startingBudget} CR</span>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-xl border border-slate-800">
                    <span className="text-[9px] text-slate-400 uppercase font-bold block">Spent</span>
                    <span className="font-extrabold text-amber-400">{spent.toFixed(1)} CR</span>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-xl border border-slate-800">
                    <span className="text-[9px] text-slate-400 uppercase font-bold block">Purse Left</span>
                    <span className="font-extrabold text-emerald-400">{t.remaining_budget} CR</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* TRANSACTION LOG */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-black text-slate-100">Auction Transactions History</h3>
            <span className="text-xs text-slate-400 font-bold">({sortedTransactions.length} Sales)</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-semibold flex items-center gap-1">
              <ListFilter className="w-3.5 h-3.5" />
              Sort:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-slate-950 text-slate-200 text-xs font-bold rounded-xl px-3 py-1.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
            >
              <option value="NEWEST">Newest First</option>
              <option value="HIGHEST_PRICE">Most Expensive</option>
              <option value="LOWEST_PRICE">Least Expensive</option>
            </select>
          </div>
        </div>

        {sortedTransactions.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-xs">
            No completed sales transactions logged in this league yet.
          </div>
        ) : (
          <div className="space-y-2">
            {sortedTransactions.map((item, idx) => (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:border-slate-700 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono font-bold text-slate-500 w-6">#{idx + 1}</span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-slate-100">{item.player_name}</h4>
                      <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                        {item.player_role}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{item.real_team}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-6 border-t sm:border-0 border-slate-800/60 pt-2 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <span className="text-[10px] text-slate-500 block">Acquired By</span>
                    <span className="font-bold text-slate-200">{item.team_name}</span>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 block">Final Price</span>
                    <span className="font-black text-amber-400 text-sm">{item.acquired_price} CR</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
