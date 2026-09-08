import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Shield,
  Users,
  Swords,
  Plus,
  CheckCircle2,
  Lock,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Zap,
  Target,
  Flame,
  Star,
  Award,
  Clock,
  Info,
  Medal,
  RefreshCw,
  Heart,
  Radio,
} from 'lucide-react';
import { League, Team } from '../types';
import { User } from '@supabase/supabase-js';
import { Profile } from '../lib/supabase';
import {
  FreeFireMatch,
  FreeFirePlayerStat,
  FreeFireScoreBreakdown,
  calculateFreeFireScoreBreakdown,
  getFreeFirePlacementPoints,
} from '../lib/freeFireScoring';
import {
  fetchFreeFireMatchesFromDb,
  createFreeFireMatchInDb,
  fetchFreeFirePlayerStatsFromDb,
  saveFreeFirePlayerStatInDb,
  finalizeFreeFireMatchInDb,
  fetchFreeFireStandingsFromDb,
  FreeFireTeamStanding,
  fetchTeamsWithManagersFromDb,
  fetchSquadMembersWithDetailsFromDb,
  updateSquadLeadershipRoleInDb,
  updateSquadActiveLineupInDb,
} from '../lib/db';

interface FreeFireFantasyViewProps {
  activeLeague: League;
  user: User | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
}

export const FreeFireFantasyView: React.FC<FreeFireFantasyViewProps> = ({
  activeLeague,
  user,
  profile,
  setCurrentTab,
}) => {
  const [activeTab, setActiveTab] = useState<'standings' | 'matches' | 'lineup' | 'commissioner'>('standings');
  const [standings, setStandings] = useState<FreeFireTeamStanding[]>([]);
  const [matches, setMatches] = useState<FreeFireMatch[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<FreeFireMatch | null>(null);
  const [matchStats, setMatchStats] = useState<FreeFirePlayerStat[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // My Team & Squad State
  const [myTeam, setMyTeam] = useState<Team | null>(null);
  const [mySquad, setMySquad] = useState<any[]>([]);
  const [iglPlayerId, setIglPlayerId] = useState<string | null>(null);
  const [activePlayerIds, setActivePlayerIds] = useState<Set<string>>(new Set());

  // Commissioner State
  const [newMatchNumber, setNewMatchNumber] = useState<number>(1);
  const [newMapName, setNewMapName] = useState<string>('Bermuda');
  const [allSquadMembers, setAllSquadMembers] = useState<any[]>([]);

  // Input stats state per match entry
  const [editingStats, setEditingStats] = useState<
    Record<
      string,
      {
        is_active_player: boolean;
        kills: number;
        assists: number;
        damage: number;
        vending_recalls: number;
        recall_tower_recalls: number;
        revives: number;
        survival_minutes: number;
        placement: number;
        is_mvp: boolean;
        is_igl: boolean;
      }
    >
  >({});

  const isCommissioner = activeLeague.commissioner_id === user?.id;

  useEffect(() => {
    loadAllData();
  }, [activeLeague.id]);

  const loadAllData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Standings
      const st = await fetchFreeFireStandingsFromDb(activeLeague.id);
      setStandings(st);

      // 2. Fetch Matches
      const mList = await fetchFreeFireMatchesFromDb(activeLeague.id);
      setMatches(mList);
      if (mList.length > 0) {
        setNewMatchNumber(mList.length + 1);
        if (!selectedMatch) {
          setSelectedMatch(mList[mList.length - 1]);
        }
      }

      // 3. Fetch My Team & Squad
      const teams = await fetchTeamsWithManagersFromDb(activeLeague.id);
      const userTeam = teams.find((t) => t.manager_id === user?.id);
      if (userTeam) {
        setMyTeam(userTeam);
        const squad = await fetchSquadMembersWithDetailsFromDb(userTeam.id);
        setMySquad(squad);

        // Find IGL
        const iglMember = squad.find((sm) => sm.leadership_role === 'IGL' || sm.multiplier === 2.0);
        if (iglMember) {
          setIglPlayerId(iglMember.player_id);
        }

        // Active lineup (default to all or active_lineup = true)
        const activeIds = new Set<string>();
        squad.forEach((sm) => {
          if (sm.is_active_lineup !== false) {
            activeIds.add(sm.player_id);
          }
        });
        setActivePlayerIds(activeIds);
      }

      // 4. If Commissioner, load all squad members for stats entry
      if (isCommissioner) {
        let allSquad: any[] = [];
        for (const tm of teams) {
          const sq = await fetchSquadMembersWithDetailsFromDb(tm.id);
          const mapped = sq.map((sm) => ({ ...sm, team_name: tm.team_name, team_id: tm.id }));
          allSquad = [...allSquad, ...mapped];
        }
        setAllSquadMembers(allSquad);
      }
    } catch (err) {
      console.error('Error loading Free Fire fantasy data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedMatch) {
      loadMatchStats(selectedMatch.id);
    }
  }, [selectedMatch?.id]);

  const loadMatchStats = async (matchId: string) => {
    const stats = await fetchFreeFirePlayerStatsFromDb(activeLeague.id, matchId);
    setMatchStats(stats);

    // Initialize editing stats for commissioner
    const initialMap: Record<string, any> = {};
    stats.forEach((st) => {
      initialMap[st.player_id] = {
        is_active_player: st.is_active_player ?? true,
        kills: st.kills || 0,
        assists: st.assists || 0,
        damage: st.damage || 0,
        vending_recalls: st.vending_recalls || 0,
        recall_tower_recalls: st.recall_tower_recalls || 0,
        revives: st.revives || 0,
        survival_minutes: st.survival_minutes || 0,
        placement: st.placement || 12,
        is_mvp: st.is_mvp || false,
        is_igl: st.is_igl || false,
      };
    });
    setEditingStats(initialMap);
  };

  const handleCreateMatch = async () => {
    if (!isCommissioner) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const match = await createFreeFireMatchInDb(activeLeague.id, newMatchNumber, newMapName);
      setSuccessMsg(`Free Fire Match #${match.match_number} (${match.map_name}) created successfully!`);
      const updatedMatches = await fetchFreeFireMatchesFromDb(activeLeague.id);
      setMatches(updatedMatches);
      setSelectedMatch(match);
      setNewMatchNumber(updatedMatches.length + 1);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create Free Fire match.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePlayerStat = async (playerId: string) => {
    if (!selectedMatch || !isCommissioner) return;
    if (selectedMatch.is_finalized) {
      setErrorMsg('This match is finalized and statistics cannot be edited.');
      return;
    }

    const st = editingStats[playerId] || {
      is_active_player: true,
      kills: 0,
      assists: 0,
      damage: 0,
      vending_recalls: 0,
      recall_tower_recalls: 0,
      revives: 0,
      survival_minutes: 0,
      placement: 12,
      is_mvp: false,
      is_igl: false,
    };

    // Validation
    if (
      st.kills < 0 ||
      st.assists < 0 ||
      st.damage < 0 ||
      st.vending_recalls < 0 ||
      st.recall_tower_recalls < 0 ||
      st.revives < 0 ||
      st.survival_minutes < 0
    ) {
      setErrorMsg('Statistics cannot be negative numbers.');
      return;
    }

    if (st.placement < 1 || st.placement > 12) {
      setErrorMsg('Free Fire match placement must be between #1 and #12.');
      return;
    }

    if (st.is_igl && !st.is_active_player) {
      setErrorMsg('An inactive/benched player cannot be designated as IGL.');
      return;
    }

    const breakdown = calculateFreeFireScoreBreakdown(st);

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await saveFreeFirePlayerStatInDb({
      match_id: selectedMatch.id,
      league_id: activeLeague.id,
      player_id: playerId,
      is_active_player: st.is_active_player,
      kills: st.kills,
      assists: st.assists,
      damage: st.damage,
      vending_recalls: st.vending_recalls,
      recall_tower_recalls: st.recall_tower_recalls,
      revives: st.revives,
      survival_minutes: st.survival_minutes,
      placement: st.placement,
      is_mvp: st.is_mvp,
      is_igl: st.is_igl,
      breakdown,
      total_match_points: breakdown.final_match_points,
    });

    setSaving(false);
    if (res.success) {
      setSuccessMsg('Player stats saved!');
      loadMatchStats(selectedMatch.id);
      const stNew = await fetchFreeFireStandingsFromDb(activeLeague.id);
      setStandings(stNew);
    } else {
      setErrorMsg(res.error || 'Failed to save stats.');
    }
  };

  const handleFinalizeMatch = async () => {
    if (!selectedMatch || !isCommissioner) return;

    // Validate all input stats before finalization
    for (const [pId, statObj] of Object.entries(editingStats)) {
      const st = statObj as {
        is_active_player: boolean;
        kills: number;
        assists: number;
        damage: number;
        vending_recalls: number;
        recall_tower_recalls: number;
        revives: number;
        survival_minutes: number;
        placement: number;
        is_mvp: boolean;
        is_igl: boolean;
      };
      if (
        st.kills < 0 ||
        st.assists < 0 ||
        st.damage < 0 ||
        st.vending_recalls < 0 ||
        st.recall_tower_recalls < 0 ||
        st.revives < 0 ||
        st.survival_minutes < 0
      ) {
        setErrorMsg('Cannot finalize: contains negative statistic values.');
        return;
      }
      if (st.placement < 1 || st.placement > 12) {
        setErrorMsg('Cannot finalize: placement must be between 1 and 12.');
        return;
      }
      if (st.is_igl && !st.is_active_player) {
        setErrorMsg('Cannot finalize: inactive/benched player is set as IGL.');
        return;
      }
    }

    if (
      !confirm(
        `Are you sure you want to finalize Free Fire Match #${selectedMatch.match_number}? Statistics will become immutable.`
      )
    ) {
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await finalizeFreeFireMatchInDb(selectedMatch.id, activeLeague.id);
    setSaving(false);

    if (res.success) {
      setSuccessMsg(`Match #${selectedMatch.match_number} finalized successfully!`);
      const updatedMatches = await fetchFreeFireMatchesFromDb(activeLeague.id);
      setMatches(updatedMatches);
      setSelectedMatch({ ...selectedMatch, is_finalized: true });
      const stNew = await fetchFreeFireStandingsFromDb(activeLeague.id);
      setStandings(stNew);
    } else {
      setErrorMsg(res.error || 'Failed to finalize match.');
    }
  };

  const handleToggleActivePlayer = async (playerId: string) => {
    if (!myTeam) return;

    const nextSet = new Set(activePlayerIds);
    if (nextSet.has(playerId)) {
      nextSet.delete(playerId);
    } else {
      if (nextSet.size >= 5) {
        setErrorMsg('Free Fire allows a maximum of 5 active players in the starting lineup.');
        return;
      }
      nextSet.add(playerId);
    }

    setActivePlayerIds(nextSet);

    // Save to DB
    const sm = mySquad.find((s) => s.player_id === playerId);
    if (sm) {
      const isActiveNow = nextSet.has(playerId);
      await updateSquadActiveLineupInDb(sm.id, isActiveNow);
      setSuccessMsg(isActiveNow ? 'Player added to active 5 starting lineup!' : 'Player moved to bench.');
    }
  };

  const handleSelectIgl = async (playerId: string) => {
    if (!myTeam) return;
    if (!activePlayerIds.has(playerId)) {
      setErrorMsg('Cannot set benched player as IGL. Player must belong to the Active 5.');
      return;
    }
    setIglPlayerId(playerId);

    // Reset previous IGL and set new IGL in squad_members
    for (const sm of mySquad) {
      if (sm.player_id === playerId) {
        await updateSquadLeadershipRoleInDb(sm.id, myTeam.id, 'IGL', 2.0);
      } else if (sm.leadership_role === 'IGL' || sm.multiplier === 2.0) {
        await updateSquadLeadershipRoleInDb(sm.id, myTeam.id, 'NONE', 1.0);
      }
    }

    setSuccessMsg('Designated IGL updated! Receives a 2.0x fantasy multiplier.');
    loadAllData();
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-none bg-gradient-to-br from-orange-950 via-[#03122f] to-amber-950 p-6 md:p-8 border border-orange-500/20 shadow-2xl">
        <div className="absolute -right-12 -bottom-12 w-64 h-64 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/30 text-orange-400 text-xs font-semibold tracking-normal normal-case">
              <Flame className="w-3.5 h-3.5" />
              <span>Free Fire Fantasy Engine</span>
            </div>
            <h1 className="text-white flex items-center gap-3 av-page-title">
              <span>{activeLeague.name}</span>
              <span className="text-orange-400 text-xl md:text-2xl font-semibold">| FF Arena</span>
            </h1>
            <p className="text-[#a8b4ca] max-w-xl text-[13px] leading-6">
              Track Booyah placement points, kills, damage, vending machine recalls, tower recalls, revives & IGL 2.0x multipliers in real-time.
            </p>
          </div>

          <div className="flex items-center gap-3 bg-[#03122f]/80 backdrop-blur-md p-4 rounded-none border border-[#17305e]">
            <Trophy className="w-8 h-8 text-orange-400" />
            <div>
              <p className="text-[#a8b4ca] normal-case font-semibold text-[13px] leading-6">Total Matches</p>
              <p className="font-bold text-white text-[13px] leading-6">{matches.length}</p>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 mt-6 pt-6 border-t border-[#17305e]/80">
          <button
            onClick={() => setActiveTab('standings')}
            className={`px-4 py-2 rounded-none text-sm font-bold flex items-center gap-2 transition-all ${
              activeTab === 'standings'
                ? 'bg-orange-500 text-[#06253c] shadow-lg shadow-orange-500/20'
                : 'bg-[#071a3a]/60 text-[#a8b4ca] hover:bg-[#071a3a] hover:text-white'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Leaderboard</span>
          </button>

          <button
            onClick={() => setActiveTab('matches')}
            className={`px-4 py-2 rounded-none text-sm font-bold flex items-center gap-2 transition-all ${
              activeTab === 'matches'
                ? 'bg-orange-500 text-[#06253c] shadow-lg shadow-orange-500/20'
                : 'bg-[#071a3a]/60 text-[#a8b4ca] hover:bg-[#071a3a] hover:text-white'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span>Match Results</span>
          </button>

          <button
            onClick={() => setActiveTab('lineup')}
            className={`px-4 py-2 rounded-none text-sm font-bold flex items-center gap-2 transition-all ${
              activeTab === 'lineup'
                ? 'bg-orange-500 text-[#06253c] shadow-lg shadow-orange-500/20'
                : 'bg-[#071a3a]/60 text-[#a8b4ca] hover:bg-[#071a3a] hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>My Active 5 Lineup</span>
          </button>

          {isCommissioner && (
            <button
              onClick={() => setActiveTab('commissioner')}
              className={`px-4 py-2 rounded-none text-sm font-bold flex items-center gap-2 transition-all ${
                activeTab === 'commissioner'
                  ? 'bg-[#29d39c] text-[#06253c] shadow-lg shadow-[#29d39c]/20'
                  : 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border border-amber-500/30'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Commissioner Controls</span>
            </button>
          )}
        </div>
      </div>

      {/* Success / Error Messages */}
      {successMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 p-4 rounded-none flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-emerald-300 font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 p-4 rounded-none flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-400 hover:text-rose-300 font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: STANDINGS */}
      {activeTab === 'standings' && (
        <div className="space-y-6">
          <div className="bg-[#03122f] border border-[#17305e] rounded-none overflow-hidden shadow-xl">
            <div className="p-5 border-b border-[#17305e] flex items-center justify-between bg-[#03122f]/50">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-orange-400" />
                <h3 className="text-white av-card-title">Free Fire Championship Leaderboard</h3>
              </div>
              <span className="text-xs text-[#a8b4ca] font-medium">{standings.length} Teams Registered</span>
            </div>

            {loading ? (
              <div className="p-12 text-center text-[#a8b4ca]">Loading standings...</div>
            ) : standings.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <Trophy className="w-12 h-12 text-[#8795b2] mx-auto" />
                <p className="text-[#a8b4ca] text-[13px] leading-6">No teams or stats recorded yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#071a3a]/50 text-[#a8b4ca] text-xs normal-case font-semibold border-b border-[#17305e]">
                      <th className="py-3 px-4">Rank</th>
                      <th className="py-3 px-4">Team Name</th>
                      <th className="py-3 px-4">Manager</th>
                      <th className="py-3 px-4 text-center">IGL</th>
                      <th className="py-3 px-4 text-right">Total Fantasy Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#17305e]/60 text-sm">
                    {standings.map((st, idx) => {
                      const isMe = st.manager_id === user?.id;
                      return (
                        <tr
                          key={st.team_id}
                          className={`transition ${isMe ? 'bg-orange-500/10 hover:bg-orange-500/15' : 'hover:bg-[#071a3a]/40'}`}
                        >
                          <td className="py-3.5 px-4 font-bold">
                            {idx === 0 ? (
                              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-500/20 text-amber-400 font-bold text-xs border border-amber-500/30">
                                1
                              </span>
                            ) : idx === 1 ? (
                              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-slate-300/20 text-[#a8b4ca] font-bold text-xs border border-[#17305e]/30">
                                2
                              </span>
                            ) : idx === 2 ? (
                              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-700/20 text-amber-600 font-bold text-xs border border-amber-700/30">
                                3
                              </span>
                            ) : (
                              <span className="text-[#a8b4ca] font-semibold pl-2">#{idx + 1}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-white flex items-center gap-2">
                            <span>{st.team_name}</span>
                            {isMe && (
                              <span className="text-[11px] bg-orange-500/20 text-orange-400 border border-orange-500/30 px-1.5 py-0.5 rounded-none font-bold normal-case">
                                YOU
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-[#a8b4ca]">{st.manager_username || 'Manager'}</td>
                          <td className="py-3.5 px-4 text-center">
                            {st.igl_name ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-semibold">
                                <Zap className="w-3 h-3" />
                                {st.igl_name}
                              </span>
                            ) : (
                              <span className="text-[#8795b2] text-xs">Not Set</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-orange-400 text-base">
                            {st.total_fantasy_points} pts
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Scoring Rules Quick Card */}
          <div className="bg-[#03122f] border border-[#17305e] rounded-none p-6 space-y-4">
            <div className="flex items-center gap-2 text-white font-bold text-base">
              <Info className="w-5 h-5 text-orange-400" />
              <h3>Free Fire Official Fantasy Scoring Rules</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs text-[#a8b4ca]">
              <div className="p-3 bg-[#071a3a]/40 rounded-none border border-[#17305e] space-y-1">
                <span className="font-bold text-orange-400">Kills & Assists</span>
                <p>Kills: +20 pts each</p>
                <p>Assists: +15 pts each</p>
              </div>
              <div className="p-3 bg-[#071a3a]/40 rounded-none border border-[#17305e] space-y-1">
                <span className="font-bold text-orange-400">Damage & Milestones</span>
                <p>Damage: +10 pts per 1,000 (Proportional)</p>
                <p>3 Kills: +20 | 5 Kills: +30 | 8 Kills: +45 | 10 Kills: +60</p>
              </div>
              <div className="p-3 bg-[#071a3a]/40 rounded-none border border-[#17305e] space-y-1">
                <span className="font-bold text-orange-400">Recalls & Revives</span>
                <p>Vending Machine Recall: +3 pts</p>
                <p>Recall Tower: +5 pts | Revives: +10 pts</p>
              </div>
              <div className="p-3 bg-[#071a3a]/40 rounded-none border border-[#17305e] space-y-1">
                <span className="font-bold text-orange-400">Placement & Survival</span>
                <p>#1 (Booyah!): +120 | #2: +100 | #3: +90 | #4: +80</p>
                <p>Survival Time: +1 pt per minute survived</p>
              </div>
              <div className="p-3 bg-[#071a3a]/40 rounded-none border border-[#17305e] space-y-1">
                <span className="font-bold text-orange-400">MVP & IGL Multipliers</span>
                <p>MVP Bonus: +50 pts</p>
                <p>Designated IGL: 2.0× Multiplier on Base Score</p>
              </div>
              <div className="p-3 bg-[#071a3a]/40 rounded-none border border-[#17305e] space-y-1">
                <span className="font-bold text-orange-400">Active Lineup</span>
                <p>5 Active Players per match. Inactive bench players receive 0 pts.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MATCH RESULTS */}
      {activeTab === 'matches' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Matches Sidebar */}
          <div className="space-y-4">
            <h3 className="text-white flex items-center gap-2 av-card-title">
              <Swords className="w-5 h-5 text-orange-400" />
              <span>Matches List</span>
            </h3>

            {matches.length === 0 ? (
              <div className="bg-[#03122f] border border-[#17305e] rounded-none p-6 text-center text-[#a8b4ca] text-sm">
                No matches created yet.
              </div>
            ) : (
              <div className="space-y-2">
                {matches.map((m) => {
                  const isSelected = selectedMatch?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setSelectedMatch(m)}
                      className={`w-full p-4 rounded-none text-left border transition-all cursor-pointer flex items-center justify-between ${
                        isSelected
                          ? 'bg-orange-500/10 border-orange-500/50 text-white shadow-lg'
                          : 'bg-[#03122f] border-[#17305e] text-[#a8b4ca] hover:border-[#17305e]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-orange-400">Match #{m.match_number}</span>
                          <span className="text-xs bg-[#071a3a] px-2 py-0.5 rounded-none text-[#a8b4ca] font-medium">
                            {m.map_name}
                          </span>
                        </div>
                        <p className="text-[#a8b4ca] text-[13px] leading-6">
                          {new Date(m.match_date).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {m.is_finalized ? (
                          <span className="text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-2 py-1 rounded-full font-semibold flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            Finalized
                          </span>
                        ) : (
                          <span className="text-xs bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-1 rounded-full font-semibold">
                            Live / Draft
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected Match Details & Player Stats */}
          <div className="lg:col-span-2 space-y-6">
            {selectedMatch ? (
              <div className="bg-[#03122f] border border-[#17305e] rounded-none p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#17305e] pb-4">
                  <div>
                    <h3 className="text-white flex items-center gap-2 av-card-title">
                      <span>Match #{selectedMatch.match_number} Scorecard</span>
                      <span className="text-xs bg-orange-500/20 text-orange-400 border border-orange-500/30 px-2 py-0.5 rounded-none">
                        {selectedMatch.map_name}
                      </span>
                    </h3>
                    <p className="text-[#a8b4ca] mt-1 text-[13px] leading-6">
                      {selectedMatch.is_finalized
                        ? 'Match statistics are finalized and verified.'
                        : 'Match statistics are currently being updated.'}
                    </p>
                  </div>

                  {isCommissioner && !selectedMatch.is_finalized && (
                    <button
                      onClick={handleFinalizeMatch}
                      disabled={saving}
                      className="bg-emerald-500 hover:bg-emerald-400 text-[#06253c] font-bold px-4 py-2 rounded-none text-xs transition flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Finalize Match</span>
                    </button>
                  )}
                </div>

                {matchStats.length === 0 ? (
                  <div className="text-center py-12 text-[#a8b4ca] text-sm">
                    No stats recorded for this match yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-[#071a3a]/50 text-[#a8b4ca] normal-case font-semibold border-b border-[#17305e]">
                          <th className="py-3 px-3">Player ID</th>
                          <th className="py-3 px-3 text-center">Active</th>
                          <th className="py-3 px-3 text-center">Kills</th>
                          <th className="py-3 px-3 text-center">Assists</th>
                          <th className="py-3 px-3 text-center">Damage</th>
                          <th className="py-3 px-3 text-center">Recalls</th>
                          <th className="py-3 px-3 text-center">Revives</th>
                          <th className="py-3 px-3 text-center">Place</th>
                          <th className="py-3 px-3 text-center">MVP/IGL</th>
                          <th className="py-3 px-3 text-right">Points</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#17305e]/60 text-[#a8b4ca]">
                        {matchStats.map((st) => (
                          <tr key={st.id} className="hover:bg-[#071a3a]/30 transition">
                            <td className="py-3 px-3 font-semibold text-white">
                              {st.player_id.substring(0, 8)}...
                            </td>
                            <td className="py-3 px-3 text-center">
                              {st.is_active_player ? (
                                <span className="text-emerald-400 font-bold">YES</span>
                              ) : (
                                <span className="text-[#8795b2]">NO</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-orange-400">{st.kills}</td>
                            <td className="py-3 px-3 text-center">{st.assists}</td>
                            <td className="py-3 px-3 text-center [font-family:var(--font-body)] tabular-nums">{st.damage}</td>
                            <td className="py-3 px-3 text-center">
                              V:{st.vending_recalls} T:{st.recall_tower_recalls}
                            </td>
                            <td className="py-3 px-3 text-center">{st.revives}</td>
                            <td className="py-3 px-3 text-center font-bold">#{st.placement}</td>
                            <td className="py-3 px-3 text-center">
                              <div className="flex items-center justify-center gap-1">
                                {st.is_mvp && (
                                  <span className="bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded-none text-[11px] font-bold">
                                    MVP
                                  </span>
                                )}
                                {st.is_igl && (
                                  <span className="bg-purple-500/20 text-purple-300 px-1.5 py-0.5 rounded-none text-[11px] font-bold">
                                    IGL (2x)
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-orange-400 text-sm">
                              {st.total_match_points} pts
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-[#03122f] border border-[#17305e] rounded-none p-12 text-center text-[#a8b4ca]">
                Select a match from the list to view detailed scorecards.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MY ACTIVE 5 LINEUP */}
      {activeTab === 'lineup' && (
        <div className="space-y-6">
          <div className="bg-[#03122f] border border-[#17305e] rounded-none p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#17305e] pb-4">
              <div>
                <h3 className="text-white flex items-center gap-2 av-card-title">
                  <Users className="w-5 h-5 text-orange-400" />
                  <span>Manage Free Fire Active Lineup</span>
                </h3>
                <p className="text-[#a8b4ca] mt-1 text-[13px] leading-6">
                  Select your Starting 5 active players & designate 1 IGL for the 2.0x multiplier.
                </p>
              </div>

              <div className="flex items-center gap-3 bg-[#071a3a]/80 px-4 py-2 rounded-none border border-orange-500/30 shadow-md">
                <span className="text-xs text-[#a8b4ca] font-semibold normal-case tracking-normal">
                  ACTIVE <span className="text-orange-400 font-bold text-sm">{activePlayerIds.size}</span> / REQUIRED <span className="text-white font-bold text-sm">5</span>
                </span>
              </div>
            </div>

            {!myTeam ? (
              <div className="text-center py-12 text-[#a8b4ca] text-sm">
                You do not own a team in this league yet.
              </div>
            ) : mySquad.length === 0 ? (
              <div className="text-center py-12 text-[#a8b4ca] text-sm">
                Your squad is currently empty. Acquire players in the auction first!
              </div>
            ) : (
              <div className="space-y-8">
                {/* ACTIVE PLAYERS SECTION */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-orange-400 normal-case tracking-normal">
                    <Zap className="w-4 h-4 text-orange-400" />
                    <span>Active Starting 5 ({mySquad.filter((sm) => activePlayerIds.has(sm.player_id)).length})</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {mySquad
                      .filter((sm) => activePlayerIds.has(sm.player_id))
                      .map((sm) => {
                        const pName = sm.master_players?.name || 'Player';
                        const role = sm.master_players?.role || 'Assaulter';
                        const isIgl = iglPlayerId === sm.player_id;

                        return (
                          <div
                            key={sm.id}
                            className="p-5 rounded-none border bg-[#071a3a]/90 border-orange-500/50 shadow-lg space-y-4"
                          >
                            <div className="flex items-start justify-between">
                              <div>
                                <h4 className="text-white av-card-title">{pName}</h4>
                                <p className="text-[#a8b4ca] text-[13px] leading-6">{role}</p>
                              </div>
                              {isIgl && (
                                <span className="bg-purple-500/20 text-purple-300 border border-purple-500/40 px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 shadow-sm">
                                  <Zap className="w-3.5 h-3.5 fill-purple-400 text-purple-400" />
                                  IGL (2x)
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 pt-2 border-t border-[#17305e]/50">
                              <button
                                onClick={() => handleToggleActivePlayer(sm.player_id)}
                                className="flex-1 py-2 px-3 rounded-none text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer bg-orange-500 text-[#06253c] hover:bg-orange-400 shadow-md shadow-orange-500/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                              >
                                Move to Bench
                              </button>

                              <button
                                onClick={() => handleSelectIgl(sm.player_id)}
                                disabled={isIgl}
                                className={`py-2 px-3 rounded-none text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                                  isIgl
                                    ? 'bg-purple-600 text-white shadow-md'
                                    : 'bg-[#071a3a]/80 text-purple-400 hover:bg-purple-500/20 border border-purple-500/30'
                                }`}
                              >
                                <Zap className="w-3 h-3" />
                                <span>{isIgl ? 'IGL Active' : 'Set IGL'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* BENCH PLAYERS SECTION */}
                <div className="space-y-3 pt-4 border-t border-[#17305e]">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#a8b4ca] normal-case tracking-normal">
                    <Users className="w-4 h-4 text-[#8795b2]" />
                    <span>Bench Players ({mySquad.filter((sm) => !activePlayerIds.has(sm.player_id)).length})</span>
                  </div>

                  {mySquad.filter((sm) => !activePlayerIds.has(sm.player_id)).length === 0 ? (
                    <p className="text-[#8795b2] normal-case text-[13px] leading-6">No players on the bench.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {mySquad
                        .filter((sm) => !activePlayerIds.has(sm.player_id))
                        .map((sm) => {
                          const pName = sm.master_players?.name || 'Player';
                          const role = sm.master_players?.role || 'Assaulter';

                          return (
                            <div
                              key={sm.id}
                              className="p-5 rounded-none border bg-[#03122f]/60 border-[#17305e] opacity-75 hover:opacity-100 transition space-y-4"
                            >
                              <div className="flex items-start justify-between">
                                <div>
                                  <h4 className="text-[#a8b4ca] av-card-title">{pName}</h4>
                                  <p className="text-[#8795b2] text-[13px] leading-6">{role}</p>
                                </div>
                                <span className="bg-[#071a3a] text-[#a8b4ca] border border-[#17305e] px-2 py-0.5 rounded-none text-[11px] font-bold normal-case">
                                  Bench
                                </span>
                              </div>

                              <div className="pt-2 border-t border-[#17305e]">
                                <button
                                  onClick={() => handleToggleActivePlayer(sm.player_id)}
                                  className="w-full py-2 px-3 rounded-none text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer bg-[#071a3a] text-[#f5f8ff] hover:bg-[#0a1f45] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                                >
                                  Make Active
                                </button>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: COMMISSIONER CONTROLS */}
      {activeTab === 'commissioner' && isCommissioner && (
        <div className="space-y-6">
          {/* Create Match Panel */}
          <div className="bg-[#03122f] border border-[#17305e] rounded-none p-6 space-y-4">
            <h3 className="text-white flex items-center gap-2 av-card-title">
              <Plus className="w-5 h-5 text-amber-400" />
              <span>Create New Free Fire Match</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#a8b4ca] mb-1">Match Number</label>
                <input
                  type="number"
                  value={newMatchNumber}
                  onChange={(e) => setNewMatchNumber(parseInt(e.target.value) || 1)}
                  className="w-full bg-[#071a3a] border border-[#17305e] rounded-none px-3 py-2 text-white text-sm focus:border-[#29d39c]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#a8b4ca] mb-1">Map Name</label>
                <select
                  value={newMapName}
                  onChange={(e) => setNewMapName(e.target.value)}
                  className="w-full bg-[#071a3a] border border-[#17305e] rounded-none px-3 py-2 text-white text-sm focus:border-[#29d39c]"
                >
                  <option value="Bermuda">Bermuda</option>
                  <option value="Purgatory">Purgatory</option>
                  <option value="Kalahari">Kalahari</option>
                  <option value="Alpine">Alpine</option>
                  <option value="NeXTterra">NeXTterra</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  onClick={handleCreateMatch}
                  disabled={saving}
                  className="w-full bg-[#29d39c] hover:bg-[#36dcaa] text-[#06253c] font-bold py-2 px-4 rounded-none text-sm transition shadow-lg shadow-[#29d39c]/20 flex items-center justify-center gap-2 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Match</span>
                </button>
              </div>
            </div>
          </div>

          {/* Stats Input Section */}
          {selectedMatch && (
            <div className="bg-[#03122f] border border-[#17305e] rounded-none p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-[#17305e] pb-4">
                <div>
                  <h3 className="text-white av-card-title">
                    Enter Player Stats for Match #{selectedMatch.match_number} ({selectedMatch.map_name})
                  </h3>
                  <p className="text-[#a8b4ca] text-[13px] leading-6">
                    {selectedMatch.is_finalized
                      ? 'Match is finalized. Statistics are read-only.'
                      : 'Input match stats below for each player and save.'}
                  </p>
                </div>
              </div>

              {allSquadMembers.length === 0 ? (
                <div className="text-center py-8 text-[#a8b4ca] text-sm">
                  No players found in any league team.
                </div>
              ) : (
                <div className="space-y-4">
                  {allSquadMembers.map((sm) => {
                    const pName = sm.master_players?.name || 'Player';
                    const cur = editingStats[sm.player_id] || {
                      is_active_player: true,
                      kills: 0,
                      assists: 0,
                      damage: 0,
                      vending_recalls: 0,
                      recall_tower_recalls: 0,
                      revives: 0,
                      survival_minutes: 0,
                      placement: 12,
                      is_mvp: false,
                      is_igl: false,
                    };

                    const updateCur = (field: string, val: any) => {
                      setEditingStats((prev) => ({
                        ...prev,
                        [sm.player_id]: {
                          ...cur,
                          [field]: val,
                        },
                      }));
                    };

                    return (
                      <div
                        key={sm.id}
                        className="bg-[#071a3a]/40 border border-[#17305e] rounded-none p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#17305e]/50 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white text-sm">{pName}</span>
                            <span className="text-xs text-[#a8b4ca]">({sm.team_name})</span>
                          </div>

                          {!selectedMatch.is_finalized && (
                            <button
                              onClick={() => handleSavePlayerStat(sm.player_id)}
                              disabled={saving}
                              className="bg-orange-500 hover:bg-orange-400 text-[#06253c] font-bold px-3 py-1.5 rounded-none text-xs transition cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                            >
                              Save Stats
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-11 gap-2 text-xs">
                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">Active</label>
                            <input
                              type="checkbox"
                              checked={cur.is_active_player}
                              onChange={(e) => updateCur('is_active_player', e.target.checked)}
                              disabled={selectedMatch.is_finalized}
                              className="accent-orange-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">Kills</label>
                            <input
                              type="number"
                              value={cur.kills}
                              onChange={(e) => updateCur('kills', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-white focus:border-[#29d39c]"
                            />
                          </div>

                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">Assists</label>
                            <input
                              type="number"
                              value={cur.assists}
                              onChange={(e) => updateCur('assists', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-white focus:border-[#29d39c]"
                            />
                          </div>

                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">Damage</label>
                            <input
                              type="number"
                              value={cur.damage}
                              onChange={(e) => updateCur('damage', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-white focus:border-[#29d39c]"
                            />
                          </div>

                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">Vending Rec</label>
                            <input
                              type="number"
                              value={cur.vending_recalls}
                              onChange={(e) => updateCur('vending_recalls', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-white focus:border-[#29d39c]"
                            />
                          </div>

                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">Tower Rec</label>
                            <input
                              type="number"
                              value={cur.recall_tower_recalls}
                              onChange={(e) => updateCur('recall_tower_recalls', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-white focus:border-[#29d39c]"
                            />
                          </div>

                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">Revives</label>
                            <input
                              type="number"
                              value={cur.revives}
                              onChange={(e) => updateCur('revives', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-white focus:border-[#29d39c]"
                            />
                          </div>

                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">Survival Mins</label>
                            <input
                              type="number"
                              value={cur.survival_minutes}
                              onChange={(e) => updateCur('survival_minutes', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-white focus:border-[#29d39c]"
                            />
                          </div>

                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">Placement</label>
                            <select
                              value={cur.placement}
                              onChange={(e) => updateCur('placement', parseInt(e.target.value) || 12)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-1 py-1 text-white focus:border-[#29d39c]"
                            >
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((p) => (
                                <option key={p} value={p}>
                                  #{p}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">MVP</label>
                            <input
                              type="checkbox"
                              checked={cur.is_mvp}
                              onChange={(e) => updateCur('is_mvp', e.target.checked)}
                              disabled={selectedMatch.is_finalized}
                              className="accent-amber-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[#a8b4ca] mb-0.5">IGL (2x)</label>
                            <input
                              type="checkbox"
                              checked={cur.is_igl}
                              onChange={(e) => updateCur('is_igl', e.target.checked)}
                              disabled={selectedMatch.is_finalized}
                              className="accent-purple-500"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
