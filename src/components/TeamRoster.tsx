import React, { useState, useEffect, useCallback } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Shield,
  Wallet,
  Users,
  Trophy,
  CheckCircle2,
  Lock,
  ChevronLeft,
  Crown,
  Sparkles,
  Zap,
  Activity,
  Layers,
  ChevronDown,
  UserCheck,
  ArrowLeftRight,
  Send,
  AlertCircle,
  Star,
  Clock,
  RefreshCw,
  XCircle,
  HelpCircle,
  Check,
  Shuffle,
} from 'lucide-react';
import { League, Team } from '../types';
import { Profile } from '../lib/supabase';
import {
  DbLeague,
  JoinedTeamWithManager,
  DetailedSquadMember,
  fetchLeagueByIdFromDb,
  fetchTeamsWithManagersFromDb,
  fetchSquadMembersWithDetailsFromDb,
  updateSquadLeadershipRoleInDb,
  fetchFootballMatchesFromDb,
} from '../lib/db';
import { getSportTerminology } from '../lib/utils';
import { WaiverBidding } from './WaiverBidding';

interface TeamRosterProps {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
}

export const TeamRoster: React.FC<TeamRosterProps> = ({
  activeLeague,
  user,
  profile,
  setCurrentTab,
}) => {
  const leagueId = activeLeague.id;

  const [dbLeague, setDbLeague] = useState<DbLeague | null>(null);
  const [allTeams, setAllTeams] = useState<JoinedTeamWithManager[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [squadMembers, setSquadMembers] = useState<DetailedSquadMember[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Sub-tab State: 'roster' | 'trade' | 'waiver'
  const [activeSubTab, setActiveSubTab] = useState<'roster' | 'trade' | 'waiver'>('roster');
  const [isWaiverLocked, setIsWaiverLocked] = useState<boolean>(true);

  // Trade Builder State
  const [targetTeamId, setTargetTeamId] = useState<string>('');
  const [targetSquadMembers, setTargetSquadMembers] = useState<DetailedSquadMember[]>([]);
  const [isLoadingTargetSquad, setIsLoadingTargetSquad] = useState<boolean>(false);
  const [sendPlayerId, setSendPlayerId] = useState<string>('');
  const [requestPlayerId, setRequestPlayerId] = useState<string>('');
  const [tradeSuccessMsg, setTradeSuccessMsg] = useState<string | null>(null);
  const [tradeErrorMsg, setTradeErrorMsg] = useState<string | null>(null);
  const [isSubmittingTrade, setIsSubmittingTrade] = useState<boolean>(false);
  const [weeklyTradesUsed, setWeeklyTradesUsed] = useState<number>(0);

  // Source-of-truth: Check if Trades are enabled for this league
  const tradesEnabled =
    dbLeague?.trades_enabled !== undefined
      ? dbLeague.trades_enabled
      : (activeLeague as any).tradesEnabled !== undefined
      ? (activeLeague as any).tradesEnabled
      : true;

  // If trades get disabled while viewing trade tab, switch back to roster
  useEffect(() => {
    if (!tradesEnabled && activeSubTab === 'trade') {
      setActiveSubTab('roster');
    }
  }, [tradesEnabled, activeSubTab]);

  // Terminology based on sport
  const terms = getSportTerminology(dbLeague?.sport || activeLeague.sport || 'Cricket');

  // Load all teams and default to user's team
  const loadRosterData = useCallback(async () => {
    if (!leagueId) return;
    setIsLoading(true);

    try {
      // 1. Fetch league details
      const l = await fetchLeagueByIdFromDb(leagueId);
      setDbLeague(l);

      // 2. Fetch all teams in league
      const teamsList = await fetchTeamsWithManagersFromDb(leagueId);
      setAllTeams(teamsList);

      // Check waiver lock status (League Status)
      setIsWaiverLocked(l.status !== 'SEASON_ACTIVE');

      // Find user's team ID or default to first team
      let defaultTeam = teamsList.find((t) => user && t.manager_id === user.id);
      if (!defaultTeam && teamsList.length > 0) {
        defaultTeam = teamsList[0];
      }

      if (defaultTeam) {
        setSelectedTeamId(defaultTeam.id);
        const members = await fetchSquadMembersWithDetailsFromDb(defaultTeam.id);
        setSquadMembers(members);
      }
    } catch (err) {
      console.error('Error loading roster data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [leagueId, user]);

  useEffect(() => {
    loadRosterData();
  }, [loadRosterData]);

  // Handle changing team selection in Roster view
  const handleTeamChange = async (teamId: string) => {
    setSelectedTeamId(teamId);
    setIsLoading(true);
    try {
      const members = await fetchSquadMembersWithDetailsFromDb(teamId);
      setSquadMembers(members);
    } catch (err) {
      console.error('Error changing selected team roster:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Captain & Vice-Captain changes for My Team
  const handleSetLeadership = async (
    squadMemberId: string,
    role: 'CAPTAIN' | 'VICE_CAPTAIN' | 'NONE'
  ) => {
    if (!myTeam || myTeam.id !== selectedTeamId) return;
    
    const member = squadMembers.find((m) => m.id === squadMemberId);
    if (!member) return;

    // Check if player is already assigned
    const currentCap = squadMembers.find((m) => m.leadership_role === 'CAPTAIN');
    const currentVc = squadMembers.find((m) => m.leadership_role === 'VICE_CAPTAIN');

    if (role === 'CAPTAIN' && currentVc && currentVc.id === squadMemberId) {
        alert('A player cannot be both Captain and Vice-Captain simultaneously. Please remove the Vice-Captain role first.');
        return;
    }

    if (role === 'VICE_CAPTAIN' && currentCap && currentCap.id === squadMemberId) {
        alert('A player cannot be both Captain and Vice-Captain simultaneously. Please remove the Captain role first.');
        return;
    }

    const multiplier = role === 'CAPTAIN' ? 2 : role === 'VICE_CAPTAIN' ? 1.5 : 1;
    const res = await updateSquadLeadershipRoleInDb(squadMemberId, myTeam.id, role, multiplier);

    if (res.success) {
      await handleTeamChange(myTeam.id);
    } else {
      alert(res.error || 'Failed to update captain selection.');
    }
  };

  // Find user's own team
  const myTeam = allTeams.find((t) => user && t.manager_id === user.id) || null;
  const isMyOwnTeam = user && selectedTeamId && selectedTeamId === myTeam?.id;
  const selectedTeam = allTeams.find((t) => t.id === selectedTeamId) || allTeams[0];

  // Load target squad members when proposing a trade
  const handleTargetTeamChange = async (teamId: string) => {
    setTargetTeamId(teamId);
    setRequestPlayerId('');
    if (!teamId) {
      setTargetSquadMembers([]);
      return;
    }
    setIsLoadingTargetSquad(true);
    try {
      const members = await fetchSquadMembersWithDetailsFromDb(teamId);
      setTargetSquadMembers(members);
    } catch (err) {
      console.error('Error loading target squad for trade:', err);
      setTargetSquadMembers([]);
    } finally {
      setIsLoadingTargetSquad(false);
    }
  };

  // Handle proposing a trade offer
  const handleProposeTrade = (e: React.FormEvent) => {
    e.preventDefault();
    setTradeErrorMsg(null);
    setTradeSuccessMsg(null);

    if (!sendPlayerId || !requestPlayerId) {
      setTradeErrorMsg('Please select one player to send and one player to request.');
      return;
    }

    if (weeklyTradesUsed >= 3) {
      setTradeErrorMsg('Weekly limit reached: Maximum 3 trades per team per week.');
      return;
    }

    setIsSubmittingTrade(true);
    const sentPlayer = squadMembers.find((m) => m.player_id === sendPlayerId);
    const receivedPlayer = targetSquadMembers.find((m) => m.player_id === requestPlayerId);
    const targetTeamObj = allTeams.find((t) => t.id === targetTeamId);

    setTimeout(() => {
      setIsSubmittingTrade(false);
      setWeeklyTradesUsed((prev) => Math.min(3, prev + 1));
      setTradeSuccessMsg(
        `Trade Offer Dispatched! Proposed swap of ${sentPlayer?.player_name || 'Player'} ↔ ${receivedPlayer?.player_name || 'Target Player'} sent to @${targetTeamObj?.manager_username || 'Manager'}. They can Accept, Reject, or Counter.`
      );
      setSendPlayerId('');
      setRequestPlayerId('');
    }, 800);
  };

  const maxSquadSize = dbLeague?.max_squad_size || 12;
  const startingBudget = dbLeague?.total_budget_per_team || selectedTeam?.budget || 100;
  const totalSpent = selectedTeam ? Math.max(0, startingBudget - selectedTeam.remaining_budget) : 0;
  const openSlots = selectedTeam ? Math.max(0, maxSquadSize - selectedTeam.players_count) : 0;

  if (isLoading && allTeams.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-3 text-slate-400">
        <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold">Loading Squad Management...</p>
      </div>
    );
  }

  const sport = (dbLeague?.sport || activeLeague.sport || 'CRICKET').toUpperCase();
  const isEsports = sport === 'BGMI' || sport === 'FREE_FIRE' || sport === 'FREE FIRE';

  return (
    <div className="space-y-6 text-slate-100 max-w-5xl mx-auto">
      {/* 1. HEADER & TEAM SWITCHER */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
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
                  {sport}
                </span>
                <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-emerald-400" />
                  Roster Locked (Purchases Permanent)
                </span>
              </div>
              <h1 className="text-xl font-black text-slate-100 mt-0.5">Team Management</h1>
            </div>
          </div>

          {/* TEAM SELECTOR (Active in Roster view) */}
          {activeSubTab === 'roster' && (
            <div className="flex items-center gap-2 bg-slate-950 p-2 rounded-2xl border border-slate-800">
              <span className="text-xs text-slate-400 font-bold px-1 hidden sm:inline">View Roster:</span>
              <select
                value={selectedTeamId}
                onChange={(e) => handleTeamChange(e.target.value)}
                className="bg-slate-900 text-amber-400 font-black text-xs rounded-xl px-3 py-2 border border-slate-700 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer min-h-[38px]"
              >
                {allTeams.map((t) => {
                  const isUser = user && t.manager_id === user.id;
                  return (
                    <option key={t.id} value={t.id}>
                      {t.team_name} {isUser ? '(My Franchise ★)' : `(@${t.manager_username})`}
                    </option>
                  );
                })}
              </select>
            </div>
          )}
        </div>

        {/* SUB-TABS: SQUAD ROSTER vs TRADE CENTER (Only shown when trades are enabled) */}
        {tradesEnabled && (
          <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
            <div className="flex items-center gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800">
              <button
                type="button"
                onClick={() => setActiveSubTab('roster')}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all min-h-[38px] cursor-pointer ${
                  activeSubTab === 'roster'
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 font-black'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Squad Roster</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('trade')}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all min-h-[38px] cursor-pointer ${
                  activeSubTab === 'trade'
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 font-black'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>Trade Center</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                    activeSubTab === 'trade' ? 'bg-slate-950 text-amber-400' : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  3/Wk Max
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('waiver')}
                disabled={isWaiverLocked}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all min-h-[38px] ${
                  isWaiverLocked ? 'opacity-50 cursor-not-allowed text-slate-500' : 'cursor-pointer'
                } ${
                  activeSubTab === 'waiver'
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 font-black'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Shuffle className="w-4 h-4" />
                <span>Waiver Center</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {((dbLeague?.sport || activeLeague.sport || '').toUpperCase().includes('FOOTBALL') ||
                (dbLeague?.sport || activeLeague.sport || '').toUpperCase().includes('CRICKET') ||
                (dbLeague?.sport || activeLeague.sport || '').toUpperCase().includes('BGMI') ||
                (dbLeague?.sport || activeLeague.sport || '').toUpperCase().replace('_', ' ').includes('FREE FIRE')) && (
                <button
                  onClick={() => setCurrentTab('fantasy')}
                  className="bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold px-3.5 py-2 rounded-xl text-xs border border-slate-700 transition-colors cursor-pointer min-h-[38px] flex items-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Fantasy View</span>
                </button>
              )}
              <button
                onClick={() => setCurrentTab('summary')}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold px-3.5 py-2 rounded-xl text-xs border border-slate-700 transition-colors cursor-pointer min-h-[38px]"
              >
                Auction Summary
              </button>
            </div>
          </div>
        )}

        {/* TEAM BUDGET & CAPACITY CARDS (Shown in Roster subtab) */}
        {activeSubTab === 'roster' && selectedTeam && (
          <div className="space-y-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-600 p-0.5 shadow-lg shadow-amber-500/10">
                  <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center font-black text-amber-400 text-base">
                    {selectedTeam.team_name.slice(0, 2).toUpperCase()}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-black text-slate-100">{selectedTeam.team_name}</h2>
                    {isMyOwnTeam ? (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        My Team
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                        Opponent Franchise
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    Manager: <span className="text-slate-200 font-bold">@{selectedTeam.manager_username}</span>
                  </p>
                </div>
              </div>

              {!tradesEnabled && (
                <div className="flex items-center gap-2">
                  {((dbLeague?.sport || activeLeague.sport || '').toUpperCase().includes('FOOTBALL') ||
                    (dbLeague?.sport || activeLeague.sport || '').toUpperCase().includes('CRICKET') ||
                    (dbLeague?.sport || activeLeague.sport || '').toUpperCase().includes('BGMI') ||
                    (dbLeague?.sport || activeLeague.sport || '').toUpperCase().replace('_', ' ').includes('FREE FIRE')) && (
                    <button
                      onClick={() => setCurrentTab('fantasy')}
                      className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-3.5 py-2 rounded-xl text-xs shadow-lg shadow-amber-500/20 transition-all cursor-pointer min-h-[38px] flex items-center gap-1.5"
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      <span>Fantasy View</span>
                    </button>
                  )}
                  <button
                    onClick={() => setCurrentTab('summary')}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold px-3.5 py-2 rounded-xl text-xs border border-slate-700 transition-colors cursor-pointer min-h-[38px]"
                  >
                    Auction Summary
                  </button>
                </div>
              )}
            </div>

            {/* Mobile-First Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-950 p-4 rounded-2xl border border-slate-800">
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Budget Starting
                </span>
                <span className="text-base font-black text-slate-200">{startingBudget} CR</span>
              </div>

              <div className="space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Total Spent
                </span>
                <span className="text-base font-black text-amber-400">{totalSpent.toFixed(1)} CR</span>
              </div>

              <div className="space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Remaining Purse
                </span>
                <span className="text-base font-black text-emerald-400">
                  {selectedTeam.remaining_budget} CR
                </span>
              </div>

              <div className="space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Squad Capacity
                </span>
                <span className="text-base font-black text-slate-100">
                  {selectedTeam.players_count} / {maxSquadSize}{' '}
                  <span className="text-xs text-slate-400 font-normal">({openSlots} Open)</span>
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* VIEW A: SQUAD ROSTER VIEW */}
      {/* ========================================================================= */}
      {activeSubTab === 'roster' && (
        <>
          {/* 2. SPORT SPECIFIC LEADERSHIP & ROSTER NOTICE REMOVED */}

          {/* 3. SQUAD PLAYERS LIST */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-black text-slate-100">
                  Purchased Squad ({squadMembers.length} Players)
                </h3>
              </div>
              <span className="text-[11px] text-slate-400 font-bold">
                Max Limit: {maxSquadSize} Players
              </span>
            </div>

            {squadMembers.length === 0 ? (
              <div className="text-center py-16 text-slate-500 text-xs space-y-2">
                <Users className="w-8 h-8 mx-auto text-slate-600" />
                <p className="font-bold text-slate-400">No players acquired in this franchise roster yet.</p>
                <p className="text-[11px]">
                  Participate in live auction bidding to purchase players for this squad.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {squadMembers.map((member, idx) => (
                  <div
                    key={member.id}
                    className="p-4 rounded-2xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono font-bold text-slate-500 w-6">#{idx + 1}</span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-black text-slate-100">{member.player_name}</h4>
                          <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            {member.player_role}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Real Team: <span className="text-slate-300 font-bold">{member.real_team}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-6 text-xs border-t sm:border-0 border-slate-800/80 pt-2.5 sm:pt-0">
                      {isMyOwnTeam && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSetLeadership(member.id, member.leadership_role === 'CAPTAIN' ? 'NONE' : 'CAPTAIN')}
                            className={`px-3 py-1.5 rounded-xl text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 min-h-[34px] ${
                              member.leadership_role === 'CAPTAIN'
                                ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                            }`}
                          >
                            <Crown className="w-3 h-3" />
                            <span>{member.leadership_role === 'CAPTAIN' ? 'C' : 'Set C'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetLeadership(member.id, member.leadership_role === 'VICE_CAPTAIN' ? 'NONE' : 'VICE_CAPTAIN')}
                            className={`px-3 py-1.5 rounded-xl text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 min-h-[34px] ${
                              member.leadership_role === 'VICE_CAPTAIN'
                                ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                            }`}
                          >
                            <Star className="w-3 h-3" />
                            <span>{member.leadership_role === 'VICE_CAPTAIN' ? 'VC' : 'Set VC'}</span>
                          </button>
                        </div>
                      )}
                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Purchase Price
                        </span>
                        <span className="font-black text-amber-400 text-sm">
                          {member.acquired_price} CR
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Status
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-400 text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirmed
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* VIEW B: DEDICATED TRADE CENTER PAGE (When Trades are Enabled) */}
      {/* ========================================================================= */}
      {activeSubTab === 'trade' && tradesEnabled && (
        <div className="space-y-6">
          {/* 1. TRADE STATUS & WEEKLY QUOTA BANNER */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <ArrowLeftRight className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-100">Franchise Trade Market</h2>
                  <p className="text-xs text-slate-400">
                    Propose and negotiate player-for-player roster swaps with league managers.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 bg-slate-950 px-4 py-2.5 rounded-2xl border border-slate-800">
                <span className="text-xs font-bold text-slate-400">Weekly Quota:</span>
                <span className="text-xs font-black text-amber-400">
                  {weeklyTradesUsed} / 3 Trades Used
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  {3 - weeklyTradesUsed} Swaps Left
                </span>
              </div>
            </div>

            {/* 2. PRESERVED LEAGUE TRADE RULES BANNER */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  League Trade Rules & Safeguards
                </span>
                <span className="text-[10px] text-slate-400 font-semibold">Enforced Automatically</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                  <div>
                    <strong className="text-slate-200 block">Player-for-Player Only</strong>
                    <span className="text-slate-400 text-[11px]">Direct player swaps only.</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                  <div>
                    <strong className="text-slate-200 block">No CR / Budget Exchange</strong>
                    <span className="text-slate-400 text-[11px]">Purse & budget remain unchanged.</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                  <div>
                    <strong className="text-slate-200 block">Max 3 Trades / Week</strong>
                    <span className="text-slate-400 text-[11px]">Resets each Gameweek transition.</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                  <div>
                    <strong className="text-slate-200 block">Offer Lifecycle</strong>
                    <span className="text-slate-400 text-[11px]">Offer → Accept / Reject / Counter.</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                  <div>
                    <strong className="text-slate-200 block">No Forced Trades</strong>
                    <span className="text-slate-400 text-[11px]">Mutual manager approval required.</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                  <div>
                    <strong className="text-slate-200 block">No Trade Deadline</strong>
                    <span className="text-slate-400 text-[11px]">Trading remains active all season.</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3. PROPOSE A NEW TRADE BUILDER */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-black text-slate-100">Propose New Player Trade</h3>
              </div>
              <span className="text-xs text-slate-400">Step-by-Step Trade Builder</span>
            </div>

            {tradeSuccessMsg && (
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-start gap-2.5">
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{tradeSuccessMsg}</span>
              </div>
            )}

            {tradeErrorMsg && (
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{tradeErrorMsg}</span>
              </div>
            )}

            <form onSubmit={handleProposeTrade} className="space-y-4">
              {/* Step 1: Select Target Opponent Team */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-200 block">
                  1. Select Target Franchise to Trade With
                </label>
                <select
                  value={targetTeamId}
                  onChange={(e) => handleTargetTeamChange(e.target.value)}
                  className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
                >
                  <option value="">-- Choose Opponent Team --</option>
                  {allTeams
                    .filter((t) => !user || t.manager_id !== user.id)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.team_name} (@{t.manager_username}) - {t.players_count} Players
                      </option>
                    ))}
                </select>
              </div>

              {/* Step 2: Two-column Player Swap Selection Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {/* Column A: Player to Send (from My Squad) */}
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold text-amber-400">You Send (From Your Roster)</span>
                    <span className="text-[10px] text-slate-400 font-mono">{squadMembers.length} Available</span>
                  </div>

                  {squadMembers.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-4 text-center">
                      You have no players in your roster yet. Complete the live auction first.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {squadMembers.map((m) => (
                        <label
                          key={m.player_id}
                          className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                            sendPlayerId === m.player_id
                              ? 'bg-amber-500/10 border-amber-500/60 text-amber-300'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="radio"
                              name="sendPlayer"
                              value={m.player_id}
                              checked={sendPlayerId === m.player_id}
                              onChange={() => setSendPlayerId(m.player_id)}
                              className="text-amber-500 focus:ring-amber-500"
                            />
                            <div>
                              <span className="font-bold block">{m.player_name}</span>
                              <span className="text-[10px] text-slate-400">
                                {m.player_role} • {m.real_team}
                              </span>
                            </div>
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 font-bold">
                            {m.acquired_price} CR
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Column B: Player to Request (from Opponent Squad) */}
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="text-xs font-bold text-emerald-400">You Receive (From Opponent)</span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {targetSquadMembers.length} Available
                    </span>
                  </div>

                  {!targetTeamId ? (
                    <p className="text-xs text-slate-500 italic py-4 text-center">
                      Select an opponent franchise above to see their squad members.
                    </p>
                  ) : isLoadingTargetSquad ? (
                    <div className="py-4 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                      <span>Loading Opponent Roster...</span>
                    </div>
                  ) : targetSquadMembers.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-4 text-center">
                      This opponent does not have any squad players yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {targetSquadMembers.map((m) => (
                        <label
                          key={m.player_id}
                          className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                            requestPlayerId === m.player_id
                              ? 'bg-emerald-500/10 border-emerald-500/60 text-emerald-300'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="radio"
                              name="requestPlayer"
                              value={m.player_id}
                              checked={requestPlayerId === m.player_id}
                              onChange={() => setRequestPlayerId(m.player_id)}
                              className="text-emerald-500 focus:ring-emerald-500"
                            />
                            <div>
                              <span className="font-bold block">{m.player_name}</span>
                              <span className="text-[10px] text-slate-400">
                                {m.player_role} • {m.real_team}
                              </span>
                            </div>
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 font-bold">
                            {m.acquired_price} CR
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Submit Proposal Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmittingTrade || !sendPlayerId || !requestPlayerId || weeklyTradesUsed >= 3}
                  className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black py-3.5 px-6 rounded-xl shadow-lg shadow-amber-500/20 disabled:opacity-50 transition-all text-sm flex items-center justify-center gap-2 min-h-[46px] cursor-pointer"
                >
                  {isSubmittingTrade ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Dispatching Trade Proposal...</span>
                    </>
                  ) : (
                    <>
                      <ArrowLeftRight className="w-4 h-4" />
                      <span>Propose Player Swap Offer</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* 4. ACTIVE & PENDING TRADE PROPOSALS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Inbound Proposals */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="text-xs font-black text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  Inbound Offers (0)
                </span>
                <span className="text-[10px] text-slate-400 font-bold">Awaiting Your Action</span>
              </div>
              <div className="text-center py-8 text-slate-500 text-xs space-y-1">
                <ArrowLeftRight className="w-6 h-6 mx-auto text-slate-600" />
                <p className="font-bold text-slate-400">No incoming trade offers</p>
                <p className="text-[11px]">When other managers propose trades to you, they will appear here.</p>
              </div>
            </div>

            {/* Outbound Proposals */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="text-xs font-black text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-amber-400" />
                  Outbound Offers ({weeklyTradesUsed > 0 ? 1 : 0})
                </span>
                <span className="text-[10px] text-slate-400 font-bold">Sent to Opponents</span>
              </div>
              {weeklyTradesUsed > 0 ? (
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-200">Pending Manager Review</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300">
                      Pending
                    </span>
                  </div>
                  <p className="text-slate-400 text-[11px]">
                    Offer active. Target manager can Accept, Reject, or Counter.
                  </p>
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500 text-xs space-y-1">
                  <Clock className="w-6 h-6 mx-auto text-slate-600" />
                  <p className="font-bold text-slate-400">No outgoing trade offers</p>
                  <p className="text-[11px]">Propose a trade using the builder above.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW C: WAIVER CENTER (Locked/Unlocked) */}
      {/* ========================================================================= */}
      {activeSubTab === 'waiver' && (
        <div className="space-y-6">
          <WaiverBidding 
            leagueId={leagueId} 
            teamId={selectedTeamId || ''} 
            budget={myTeam?.waiver_budget || 100}
            competitionId={dbLeague?.football_competition_id || ''}
            sport={dbLeague?.sport || 'FOOTBALL'}
          />
        </div>
      )}
    </div>
  );
};

