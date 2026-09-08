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
} from 'lucide-react';
import { League, Team } from '../types';
import { User } from '@supabase/supabase-js';
import { Profile } from '../lib/supabase';
import {
  BgmiMatch,
  BgmiPlayerStat,
  BgmiScoreBreakdown,
  calculateBgmiScoreBreakdown,
  getPlacementPoints,
} from '../lib/bgmiScoring';
import {
  fetchBgmiMatchesFromDb,
  createBgmiMatchInDb,
  fetchBgmiPlayerStatsFromDb,
  saveBgmiPlayerStatInDb,
  finalizeBgmiMatchInDb,
  fetchBgmiStandingsFromDb,
  BgmiTeamStanding,
  fetchTeamsWithManagersFromDb,
  fetchSquadMembersWithDetailsFromDb,
  updateSquadLeadershipRoleInDb,
  updateSquadActiveLineupInDb,
} from '../lib/db';

interface BgmiFantasyViewProps {
  activeLeague: League;
  user: User | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
}

export const BgmiFantasyView: React.FC<BgmiFantasyViewProps> = ({
  activeLeague,
  user,
  profile,
  setCurrentTab,
}) => {
  const [activeTab, setActiveTab] = useState<'standings' | 'matches' | 'lineup' | 'commissioner'>('standings');
  const [standings, setStandings] = useState<BgmiTeamStanding[]>([]);
  const [matches, setMatches] = useState<BgmiMatch[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<BgmiMatch | null>(null);
  const [matchStats, setMatchStats] = useState<BgmiPlayerStat[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // My Team & Squad State
  const [myTeam, setMyTeam] = useState<Team | null>(null);
  const [mySquad, setMySquad] = useState<any[]>([]);
  const [selectedIglId, setSelectedIglId] = useState<string | null>(null);
  const [activePlayerIds, setActivePlayerIds] = useState<string[]>([]);

  // Commissioner Match Creation Form
  const [newMatchNumber, setNewMatchNumber] = useState<number>(1);
  const [newMapName, setNewMapName] = useState<string>('Erangel');

  // Commissioner Stat Entry Form State
  const [allLeagueSquad, setAllLeagueSquad] = useState<any[]>([]);
  const [editingStats, setEditingStats] = useState<Record<string, {
    is_active_player: boolean;
    kills: number;
    assists: number;
    damage: number;
    revives: number;
    recalls: number;
    survival_minutes: number;
    placement: number;
    is_igl: boolean;
  }>>({});

  // Expanded breakdown view
  const [expandedStatId, setExpandedStatId] = useState<string | null>(null);

  const isCommissioner = activeLeague.created_by === user?.id;

  // Load BGMI Fantasy Data
  useEffect(() => {
    loadData();
  }, [activeLeague.id]);

  const loadData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Standings
      const st = await fetchBgmiStandingsFromDb(activeLeague.id);
      setStandings(st);

      // 2. Fetch Matches
      const mt = await fetchBgmiMatchesFromDb(activeLeague.id);
      setMatches(mt);
      if (mt.length > 0 && !selectedMatch) {
        setSelectedMatch(mt[mt.length - 1]);
      }
      setNewMatchNumber(mt.length + 1);

      // 3. Fetch user's team & squad
      const teams = await fetchTeamsWithManagersFromDb(activeLeague.id);
      const userTeam = teams.find((t) => t.manager_id === user?.id);
      if (userTeam) {
        setMyTeam(userTeam);
        const squad = await fetchSquadMembersWithDetailsFromDb(userTeam.id);
        setMySquad(squad);

        // Find IGL
        const iglPlayer = squad.find((sm) => sm.leadership_role === 'IGL' || sm.multiplier === 2.0);
        if (iglPlayer) setSelectedIglId(iglPlayer.player_id);

        // Find active players (default max 5)
        const activeIds = squad
          .filter((sm) => sm.is_active_lineup !== false)
          .map((sm) => sm.player_id);
        
        // If not explicit, take first 5
        setActivePlayerIds(activeIds.length > 0 ? activeIds.slice(0, 5) : squad.slice(0, 5).map((sm) => sm.player_id));
      }

      // 4. Fetch all squad members for Commissioner match-entry
      if (isCommissioner) {
        let allSquad: any[] = [];
        for (const tm of teams) {
          const sq = await fetchSquadMembersWithDetailsFromDb(tm.id);
          const mapped = sq.map((sm) => ({ ...sm, team_name: tm.team_name, team_id: tm.id }));
          allSquad = [...allSquad, ...mapped];
        }
        setAllLeagueSquad(allSquad);
      }
    } catch (err) {
      console.error('Error loading BGMI fantasy data:', err);
      setErrorMsg('Failed to load BGMI fantasy data.');
    } finally {
      setLoading(false);
    }
  };

  // Load Match Stats when selected match changes
  useEffect(() => {
    if (selectedMatch) {
      loadMatchStats(selectedMatch.id);
    }
  }, [selectedMatch?.id]);

  const loadMatchStats = async (matchId: string) => {
    try {
      const stats = await fetchBgmiPlayerStatsFromDb(activeLeague.id, matchId);
      setMatchStats(stats);

      // Populate editing form for commissioner
      const initialForm: Record<string, any> = {};
      allLeagueSquad.forEach((sm) => {
        const existing = stats.find((s) => s.player_id === sm.player_id);
        if (existing) {
          initialForm[sm.player_id] = {
            is_active_player: existing.is_active_player,
            kills: existing.kills,
            assists: existing.assists,
            damage: existing.damage,
            revives: existing.revives,
            recalls: existing.recalls,
            survival_minutes: existing.survival_minutes,
            placement: existing.placement,
            is_igl: existing.is_igl,
          };
        } else {
          initialForm[sm.player_id] = {
            is_active_player: sm.is_active_lineup !== false,
            kills: 0,
            assists: 0,
            damage: 0,
            revives: 0,
            recalls: 0,
            survival_minutes: 0,
            placement: 12,
            is_igl: sm.leadership_role === 'IGL',
          };
        }
      });
      setEditingStats(initialForm);
    } catch (err) {
      console.error('Error loading match stats:', err);
    }
  };

  // Toggle active player for user's team
  const toggleActivePlayer = (playerId: string) => {
    if (activePlayerIds.includes(playerId)) {
      setActivePlayerIds(activePlayerIds.filter((id) => id !== playerId));
    } else {
      if (activePlayerIds.length >= 5) {
        setErrorMsg('Only 5 active players can be selected for a match lineup.');
        setTimeout(() => setErrorMsg(null), 3000);
        return;
      }
      setActivePlayerIds([...activePlayerIds, playerId]);
    }
  };

  // Save Lineup & IGL Selection
  const handleSaveLineup = async () => {
    if (!myTeam) return;
    if (activePlayerIds.length !== 5 && mySquad.length >= 5) {
      setErrorMsg(`Please select exactly 5 active players (currently ${activePlayerIds.length} selected).`);
      setTimeout(() => setErrorMsg(null), 3000);
      return;
    }

    setSaving(true);
    try {
      for (const sm of mySquad) {
        const isActive = activePlayerIds.includes(sm.player_id);
        const isIgl = sm.player_id === selectedIglId;
        
        // Update active status
        await updateSquadActiveLineupInDb(sm.id, isActive);

        // Update leadership role
        const role = isIgl ? 'IGL' : 'NONE';
        const mult = isIgl ? 2.0 : 1.0;
        await updateSquadLeadershipRoleInDb(sm.id, myTeam.id, role, mult);
      }

      setSuccessMsg('Active 5 Lineup & IGL updated successfully!');
      setTimeout(() => setSuccessMsg(null), 3000);
      await loadData();
    } catch (err) {
      console.error('Error saving lineup:', err);
      setErrorMsg('Failed to update lineup.');
    } finally {
      setSaving(false);
    }
  };

  // Commissioner: Create Match
  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const match = await createBgmiMatchInDb(activeLeague.id, newMatchNumber, newMapName);
      setSuccessMsg(`BGMI Match #${match.match_number} (${match.map_name}) created!`);
      setTimeout(() => setSuccessMsg(null), 3000);
      await loadData();
      setSelectedMatch(match);
    } catch (err) {
      console.error('Error creating match:', err);
      setErrorMsg('Failed to create match.');
    } finally {
      setSaving(false);
    }
  };

  // Commissioner: Handle Input Change for a player
  const handleStatInputChange = (playerId: string, field: string, value: any) => {
    setEditingStats((prev) => ({
      ...prev,
      [playerId]: {
        ...prev[playerId],
        [field]: value,
      },
    }));
  };

  // Commissioner: Save Match Stats
  const handleSaveMatchStats = async () => {
    if (!selectedMatch) return;
    if (selectedMatch.is_finalized) {
      setErrorMsg('This match is finalized and locked against edits.');
      return;
    }

    setSaving(true);
    try {
      for (const sm of allLeagueSquad) {
        const input = editingStats[sm.player_id];
        if (!input) continue;

        const breakdown = calculateBgmiScoreBreakdown(input);

        await saveBgmiPlayerStatInDb({
          match_id: selectedMatch.id,
          league_id: activeLeague.id,
          player_id: sm.player_id,
          is_active_player: input.is_active_player,
          kills: input.kills || 0,
          assists: input.assists || 0,
          damage: input.damage || 0,
          revives: input.revives || 0,
          recalls: input.recalls || 0,
          survival_minutes: input.survival_minutes || 0,
          placement: input.placement || 12,
          is_igl: input.is_igl || false,
          breakdown,
          total_match_points: breakdown.final_match_points,
        });
      }

      setSuccessMsg('Match player stats saved successfully!');
      setTimeout(() => setSuccessMsg(null), 3000);
      await loadData();
      if (selectedMatch) await loadMatchStats(selectedMatch.id);
    } catch (err) {
      console.error('Error saving match stats:', err);
      setErrorMsg('Failed to save match stats.');
    } finally {
      setSaving(false);
    }
  };

  // Commissioner: Finalize Match
  const handleFinalizeMatch = async () => {
    if (!selectedMatch) return;
    if (!confirm('Are you sure you want to finalize and LOCK this match? Once finalized, scores are locked permanently.')) {
      return;
    }

    setSaving(true);
    try {
      await handleSaveMatchStats();
      await finalizeBgmiMatchInDb(selectedMatch.id, activeLeague.id);
      setSuccessMsg(`Match #${selectedMatch.match_number} Finalized and Locked! Standings updated.`);
      setTimeout(() => setSuccessMsg(null), 3000);
      await loadData();
    } catch (err) {
      console.error('Error finalizing match:', err);
      setErrorMsg('Failed to finalize match.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-[#a8b4ca]">
        <Crosshair className="w-10 h-10 animate-spin text-amber-500 mb-4" />
        <p className="font-bold text-[13px] leading-6">Loading BGMI Fantasy Engine...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* HEADER BANNER */}
      <div className="relative overflow-hidden rounded-none bg-gradient-to-r from-amber-950/80 via-[#03122f] to-amber-900/60 p-6 sm:p-8 border border-amber-500/20 shadow-xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="bg-amber-500/20 border border-amber-500/30 text-amber-400 font-bold text-[11px] tracking-normal normal-case px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Crosshair className="w-3 h-3" /> BGMI FANTASY LEAGUE
              </span>
              <span className="text-[#a8b4ca] text-xs">• {activeLeague.name}</span>
            </div>
            <h1 className="text-white av-page-title">
              BGMI Battle Royale Scoring Hub
            </h1>
            <p className="text-[#a8b4ca] mt-1 max-w-2xl text-[13px] leading-6">
              Select your Active 5 Lineup, designate your 2.0x IGL, track kills, assists, placement rank, and survival points in real time!
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setCurrentTab('roster')}
              className="bg-[#071a3a] hover:bg-[#0a1f45] text-[#f5f8ff] border border-[#17305e] font-bold px-4 py-2.5 rounded-none text-xs flex items-center gap-2 transition-all cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
            >
              <Users className="w-4 h-4 text-amber-400" />
              <span>View Full Roster</span>
            </button>
          </div>
        </div>
      </div>

      {/* MESSAGES */}
      {successMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 px-4 py-3 rounded-none text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 px-4 py-3 rounded-none text-xs font-bold flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TABS NAVIGATION */}
      <div className="flex items-center gap-2 border-b border-[#17305e] pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('standings')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-none text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'standings'
              ? 'bg-[#29d39c] text-[#06253c] shadow-lg shadow-[#29d39c]/20'
              : 'text-[#a8b4ca] hover:text-[#f5f8ff] hover:bg-[#071a3a]/60'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>League Standings</span>
        </button>

        <button
          onClick={() => setActiveTab('matches')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-none text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'matches'
              ? 'bg-[#29d39c] text-[#06253c] shadow-lg shadow-[#29d39c]/20'
              : 'text-[#a8b4ca] hover:text-[#f5f8ff] hover:bg-[#071a3a]/60'
          }`}
        >
          <Swords className="w-4 h-4" />
          <span>Match Results & Breakdown</span>
        </button>

        <button
          onClick={() => setActiveTab('lineup')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-none text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'lineup'
              ? 'bg-[#29d39c] text-[#06253c] shadow-lg shadow-[#29d39c]/20'
              : 'text-[#a8b4ca] hover:text-[#f5f8ff] hover:bg-[#071a3a]/60'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>My Active 5 & IGL</span>
        </button>

        {isCommissioner && (
          <button
            onClick={() => setActiveTab('commissioner')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-none text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'commissioner'
                ? 'bg-[#29d39c] text-[#06253c] shadow-lg shadow-[#29d39c]/20'
                : 'text-amber-400/80 hover:text-amber-300 hover:bg-[#071a3a]/60'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Commissioner Control Panel</span>
          </button>
        )}
      </div>

      {/* TAB 1: STANDINGS */}
      {activeTab === 'standings' && (
        <div className="bg-[#03122f] border border-[#17305e] rounded-none overflow-hidden shadow-xl">
          <div className="p-5 border-b border-[#17305e] flex items-center justify-between">
            <div>
              <h3 className="text-[#f5f8ff] flex items-center gap-2 av-card-title">
                <Trophy className="w-5 h-5 text-amber-400" />
                <span>BGMI League Standings</span>
              </h3>
              <p className="text-[#a8b4ca] mt-0.5 text-[13px] leading-6">
                Calculated from all finalized BGMI match results
              </p>
            </div>
            <span className="text-xs bg-[#071a3a] text-[#a8b4ca] px-3 py-1 rounded-full font-semibold border border-[#17305e]">
              {standings.length} Teams
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[#a8b4ca]">
              <thead className="bg-[#03122f]/80 text-[#a8b4ca] font-bold normal-case text-[11px] tracking-normal border-b border-[#17305e]">
                <tr>
                  <th className="px-5 py-3.5 w-16">Rank</th>
                  <th className="px-5 py-3.5">Team & Manager</th>
                  <th className="px-5 py-3.5">Designated IGL (2.0x)</th>
                  <th className="px-5 py-3.5 text-center">Squad Size</th>
                  <th className="px-5 py-3.5 text-right">Total Fantasy Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {standings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-[#8795b2] font-medium">
                      No teams or match data recorded yet.
                    </td>
                  </tr>
                ) : (
                  standings.map((st, idx) => {
                    const isMyTeam = st.manager_id === user?.id;
                    return (
                      <tr
                        key={st.team_id}
                        className={`hover:bg-[#071a3a]/40 transition-colors ${
                          isMyTeam ? 'bg-amber-500/10 font-bold' : ''
                        }`}
                      >
                        <td className="px-5 py-4">
                          <span
                            className={`w-7 h-7 rounded-none flex items-center justify-center font-bold text-xs ${
                              idx === 0
                                ? 'bg-[#29d39c] text-[#06253c] shadow-md shadow-[#29d39c]/20'
                                : idx === 1
                                ? 'bg-slate-300 text-[#06253c]'
                                : idx === 2
                                ? 'bg-amber-700 text-[#f5f8ff]'
                                : 'bg-[#071a3a] text-[#a8b4ca]'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex flex-col">
                            <span className="font-bold text-[#f5f8ff] text-sm flex items-center gap-1.5">
                              {st.team_name}
                              {isMyTeam && (
                                <span className="bg-amber-500/20 text-amber-400 text-[11px] px-2 py-0.5 rounded-full font-bold">
                                  YOU
                                </span>
                              )}
                            </span>
                            <span className="text-[#a8b4ca] text-[11px]">@{st.manager_username}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          {st.igl_name ? (
                            <span className="bg-amber-500/10 border border-amber-500/20 text-amber-400 px-2.5 py-1 rounded-none text-xs font-bold inline-flex items-center gap-1">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                              {st.igl_name}
                            </span>
                          ) : (
                            <span className="text-[#8795b2] normal-case">None</span>
                          )}
                        </td>
                        <td className="px-5 py-4 text-center font-bold text-[#a8b4ca]">
                          {st.players_count} / 8
                        </td>
                        <td className="px-5 py-4 text-right">
                          <span className="text-base font-bold text-amber-400">
                            {st.total_fantasy_points} pts
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: MATCH RESULTS & AUDIT BREAKDOWN */}
      {activeTab === 'matches' && (
        <div className="space-y-6">
          {/* Match Selector */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            {matches.length === 0 ? (
              <div className="bg-[#03122f] border border-[#17305e] text-[#a8b4ca] px-4 py-3 rounded-none text-xs font-semibold">
                No BGMI matches created yet.
              </div>
            ) : (
              matches.map((m) => {
                const isSelected = selectedMatch?.id === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setSelectedMatch(m)}
                    className={`px-4 py-3 rounded-none border text-left transition-all cursor-pointer whitespace-nowrap min-w-[150px] ${
                      isSelected
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-300 shadow-lg shadow-amber-500/10'
                        : 'bg-[#03122f] border-[#17305e] text-[#a8b4ca] hover:bg-[#071a3a]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs">Match #{m.match_number}</span>
                      {m.is_finalized ? (
                        <Lock className="w-3 h-3 text-amber-400" />
                      ) : (
                        <span className="bg-[#071a3a] text-[#a8b4ca] text-[11px] px-1.5 py-0.5 rounded-none">
                          Draft
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#a8b4ca] mt-1 flex items-center gap-1">
                      <Crosshair className="w-3 h-3 text-[#8795b2]" />
                      <span>{m.map_name}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Selected Match Details & Player Performance Table */}
          {selectedMatch && (
            <div className="bg-[#03122f] border border-[#17305e] rounded-none overflow-hidden shadow-xl">
              <div className="p-5 border-b border-[#17305e] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-[#f5f8ff] av-card-title">
                      Match #{selectedMatch.match_number} - {selectedMatch.map_name}
                    </h3>
                    {selectedMatch.is_finalized ? (
                      <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[11px] px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                        <Lock className="w-3 h-3" /> FINALIZED & LOCKED
                      </span>
                    ) : (
                      <span className="bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[11px] px-2.5 py-0.5 rounded-full font-bold">
                        DRAFT MODE
                      </span>
                    )}
                  </div>
                  <p className="text-[#a8b4ca] mt-1 text-[13px] leading-6">
                    Click any player row to view full itemized fantasy points breakdown
                  </p>
                </div>
              </div>

              {/* Player Stats List */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-[#a8b4ca]">
                  <thead className="bg-[#03122f]/80 text-[#a8b4ca] font-bold normal-case text-[11px] tracking-normal border-b border-[#17305e]">
                    <tr>
                      <th className="px-5 py-3.5">Player</th>
                      <th className="px-5 py-3.5 text-center">Status</th>
                      <th className="px-5 py-3.5 text-center">Kills</th>
                      <th className="px-5 py-3.5 text-center">Assists</th>
                      <th className="px-5 py-3.5 text-center">Damage</th>
                      <th className="px-5 py-3.5 text-center">Survival</th>
                      <th className="px-5 py-3.5 text-center">Placement</th>
                      <th className="px-5 py-3.5 text-right">Fantasy Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {matchStats.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-5 py-10 text-center text-[#8795b2]">
                          No stats entered for this match yet.
                        </td>
                      </tr>
                    ) : (
                      matchStats.map((st) => {
                        const playerInfo = allLeagueSquad.find((s) => s.player_id === st.player_id);
                        const isExpanded = expandedStatId === st.id;
                        const bd: BgmiScoreBreakdown = st.breakdown || calculateBgmiScoreBreakdown(st);

                        return (
                          <React.Fragment key={st.id}>
                            <tr
                              onClick={() => setExpandedStatId(isExpanded ? null : st.id)}
                              className="hover:bg-[#071a3a]/50 cursor-pointer transition-colors"
                            >
                              <td className="px-5 py-4">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-[#f5f8ff] text-sm">
                                    {playerInfo?.master_players?.name || 'Player'}
                                  </span>
                                  {st.is_igl && (
                                    <span className="bg-amber-500/20 text-amber-400 text-[11px] px-2 py-0.5 rounded-none font-bold flex items-center gap-0.5 border border-amber-500/30">
                                      <Star className="w-2.5 h-2.5 fill-amber-400" /> IGL (2x)
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-[#a8b4ca]">
                                  {playerInfo?.team_name || 'Team'}
                                </span>
                              </td>
                              <td className="px-5 py-4 text-center">
                                {st.is_active_player ? (
                                  <span className="bg-emerald-500/20 text-emerald-400 text-[11px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/30">
                                    Active 5
                                  </span>
                                ) : (
                                  <span className="bg-[#071a3a] text-[#8795b2] text-[11px] font-bold px-2 py-0.5 rounded-full">
                                    Bench (0 pts)
                                  </span>
                                )}
                              </td>
                              <td className="px-5 py-4 text-center font-bold text-amber-400">
                                {st.kills}
                              </td>
                              <td className="px-5 py-4 text-center font-semibold text-[#a8b4ca]">
                                {st.assists}
                              </td>
                              <td className="px-5 py-4 text-center font-semibold text-[#a8b4ca]">
                                {st.damage}
                              </td>
                              <td className="px-5 py-4 text-center font-semibold text-[#a8b4ca]">
                                {st.survival_minutes}m
                              </td>
                              <td className="px-5 py-4 text-center">
                                <span
                                  className={`font-bold px-2 py-0.5 rounded-none text-[11px] ${
                                    st.placement === 1
                                      ? 'bg-[#29d39c] text-[#06253c] font-bold'
                                      : st.placement <= 3
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                      : 'bg-[#071a3a] text-[#a8b4ca]'
                                  }`}
                                >
                                  #{st.placement}
                                </span>
                              </td>
                              <td className="px-5 py-4 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <span className="text-sm font-bold text-amber-400">
                                    {st.total_match_points} pts
                                  </span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-4 h-4 text-[#a8b4ca]" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4 text-[#a8b4ca]" />
                                  )}
                                </div>
                              </td>
                            </tr>

                            {/* Itemized Audit Breakdown Row */}
                            {isExpanded && (
                              <tr className="bg-[#03122f]/90 border-t border-[#17305e]">
                                <td colSpan={8} className="p-5">
                                  <div className="space-y-3">
                                    <h4 className="normal-case text-amber-400 flex items-center gap-1.5 av-card-title">
                                      <Info className="w-3.5 h-3.5" /> Itemized Fantasy Points Breakdown Audit
                                    </h4>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">Active Status</span>
                                        <span className="font-bold text-[#f5f8ff]">
                                          {bd.active_player ? 'Active (Eligible)' : 'Inactive (0 pts)'}
                                        </span>
                                      </div>

                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">Kill Points (+50/kill)</span>
                                        <span className="font-bold text-amber-400">
                                          +{bd.kill_points} pts ({st.kills} kills)
                                        </span>
                                      </div>

                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">Assist Points (+30/ast)</span>
                                        <span className="font-bold text-amber-400">
                                          +{bd.assist_points} pts ({st.assists} assists)
                                        </span>
                                      </div>

                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">Damage Points (+40/1000)</span>
                                        <span className="font-bold text-amber-400">
                                          +{bd.damage_points} pts ({st.damage} dmg)
                                        </span>
                                      </div>

                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">Kill Milestone Bonus</span>
                                        <span className="font-bold text-amber-400">
                                          +{bd.kill_milestone_points} pts (Highest milestone)
                                        </span>
                                      </div>

                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">Revive Points (+10/rev)</span>
                                        <span className="font-bold text-amber-400">
                                          +{bd.revive_points} pts ({st.revives} rev)
                                        </span>
                                      </div>

                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">Recall Points (+15/rec)</span>
                                        <span className="font-bold text-amber-400">
                                          +{bd.recall_points} pts ({st.recalls} rec)
                                        </span>
                                      </div>

                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">Survival Points (+2/min)</span>
                                        <span className="font-bold text-amber-400">
                                          +{bd.survival_points} pts ({st.survival_minutes} mins)
                                        </span>
                                      </div>

                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">Placement Points</span>
                                        <span className={`font-bold ${bd.placement_points < 0 ? 'text-rose-400' : 'text-amber-400'}`}>
                                          {bd.placement_points >= 0 ? `+${bd.placement_points}` : bd.placement_points} pts (#{st.placement})
                                        </span>
                                      </div>

                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">Base Match Score</span>
                                        <span className="font-bold text-[#f5f8ff]">
                                          {bd.base_match_points} pts
                                        </span>
                                      </div>

                                      <div className="bg-[#03122f] p-2.5 rounded-none border border-[#17305e]">
                                        <span className="text-[#a8b4ca] block text-[11px]">IGL Multiplier</span>
                                        <span className="font-bold text-amber-400">
                                          {bd.igl_multiplier}x
                                        </span>
                                      </div>

                                      <div className="bg-amber-500/10 p-2.5 rounded-none border border-amber-500/30">
                                        <span className="text-amber-400/80 block text-[11px] font-bold">Final Total Score</span>
                                        <span className="font-bold text-amber-400 text-sm">
                                          {bd.final_match_points} pts
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MY ACTIVE 5 LINEUP & IGL SELECTION */}
      {activeTab === 'lineup' && (
        <div className="bg-[#03122f] border border-[#17305e] rounded-none p-6 shadow-xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#17305e] pb-5">
            <div>
              <h3 className="text-[#f5f8ff] flex items-center gap-2 av-card-title">
                <Users className="w-5 h-5 text-amber-400" />
                <span>Lineup Management: Active 5 & Designated IGL</span>
              </h3>
              <p className="text-[#a8b4ca] mt-1 text-[13px] leading-6">
                Only your 5 selected active players earn match points. Designate 1 player as your In-Game Leader (IGL) for a 2.0x score multiplier!
              </p>
            </div>

            <button
              onClick={handleSaveLineup}
              disabled={saving}
              className="bg-[#29d39c] hover:bg-[#36dcaa] text-[#06253c] font-bold px-5 py-2.5 rounded-none text-xs shadow-lg shadow-[#29d39c]/20 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Lineup & IGL'}</span>
            </button>
          </div>

          {!myTeam ? (
            <div className="text-center py-12 text-[#8795b2]">
              You are not a manager of a team in this league.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Summary Stats Header */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#03122f]/80 border border-[#17305e] p-4 rounded-none">
                  <span className="text-[#a8b4ca] text-xs block font-medium">Active Lineup</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xl font-bold text-amber-400">
                      {activePlayerIds.length} / 5
                    </span>
                    <span className="text-xs text-[#8795b2]">Selected</span>
                  </div>
                </div>

                <div className="bg-[#03122f]/80 border border-[#17305e] p-4 rounded-none">
                  <span className="text-[#a8b4ca] text-xs block font-medium">Designated IGL (2.0x)</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-bold text-[#f5f8ff]">
                      {mySquad.find((sm) => sm.player_id === selectedIglId)?.master_players?.name || 'None Selected'}
                    </span>
                  </div>
                </div>

                <div className="bg-[#03122f]/80 border border-[#17305e] p-4 rounded-none">
                  <span className="text-[#a8b4ca] text-xs block font-medium">Total Squad Roster</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xl font-bold text-[#a8b4ca]">
                      {mySquad.length} / 8
                    </span>
                    <span className="text-xs text-[#8795b2]">Players</span>
                  </div>
                </div>
              </div>

              {/* Roster Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {mySquad.map((sm) => {
                  const isActive = activePlayerIds.includes(sm.player_id);
                  const isIgl = selectedIglId === sm.player_id;

                  return (
                    <div
                      key={sm.id}
                      className={`p-4 rounded-none border transition-all ${
                        isActive
                          ? 'bg-[#03122f]/90 border-amber-500/40 shadow-lg'
                          : 'bg-[#03122f]/40 border-[#17305e]/80 opacity-70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-[#f5f8ff] av-card-title">
                              {sm.master_players?.name || 'Player'}
                            </h4>
                            {isIgl && (
                              <span className="bg-[#29d39c] text-[#06253c] text-[11px] font-bold px-2 py-0.5 rounded-none shadow flex items-center gap-0.5">
                                <Star className="w-2.5 h-2.5 fill-slate-950" /> IGL (2.0x)
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#a8b4ca] mt-1 flex items-center gap-2">
                            <span>Role: {sm.master_players?.role}</span>
                            <span>•</span>
                            <span>{sm.master_players?.real_team}</span>
                          </div>
                        </div>

                        {/* Controls */}
                        <div className="flex flex-col items-end gap-2">
                          <button
                            onClick={() => toggleActivePlayer(sm.player_id)}
                            className={`px-3 py-1.5 rounded-none text-xs font-bold cursor-pointer transition-all ${
                              isActive
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-[#071a3a] text-[#a8b4ca] hover:text-[#f5f8ff]'
                            }`}
                          >
                            {isActive ? 'Active 5' : 'Bench'}
                          </button>

                          <button
                            onClick={() => setSelectedIglId(isIgl ? null : sm.player_id)}
                            className={`px-2.5 py-1 rounded-none text-[11px] font-bold cursor-pointer transition-all flex items-center gap-1 ${
                              isIgl
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : 'text-[#a8b4ca] hover:text-amber-400'
                            }`}
                          >
                            <Star className={`w-3 h-3 ${isIgl ? 'fill-amber-300' : ''}`} />
                            <span>{isIgl ? 'Assigned IGL' : 'Make IGL'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COMMISSIONER MATCH-ENTRY CONTROL PANEL */}
      {activeTab === 'commissioner' && isCommissioner && (
        <div className="space-y-6">
          {/* Create Match Panel */}
          <div className="bg-[#03122f] border border-[#17305e] rounded-none p-6 shadow-xl">
            <h3 className="text-[#f5f8ff] flex items-center gap-2 mb-4 av-card-title">
              <Plus className="w-5 h-5 text-amber-400" />
              <span>Create New BGMI Match</span>
            </h3>

            <form onSubmit={handleCreateMatch} className="flex flex-wrap items-end gap-4">
              <div className="w-32">
                <label className="block text-xs font-bold text-[#a8b4ca] mb-1">Match #</label>
                <input
                  type="number"
                  min={1}
                  value={newMatchNumber}
                  onChange={(e) => setNewMatchNumber(parseInt(e.target.value) || 1)}
                  className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-3.5 py-2 text-xs font-bold text-[#f5f8ff] focus:border-[#29d39c]"
                  required
                />
              </div>

              <div className="w-48">
                <label className="block text-xs font-bold text-[#a8b4ca] mb-1">Map Name</label>
                <select
                  value={newMapName}
                  onChange={(e) => setNewMapName(e.target.value)}
                  className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-3.5 py-2 text-xs font-bold text-[#f5f8ff] focus:border-[#29d39c]"
                >
                  <option value="Erangel">Erangel</option>
                  <option value="Miramar">Miramar</option>
                  <option value="Sanhok">Sanhok</option>
                  <option value="Vikendi">Vikendi</option>
                  <option value="Nusa">Nusa</option>
                  <option value="Karakin">Karakin</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="bg-[#29d39c] hover:bg-[#36dcaa] text-[#06253c] font-bold px-5 py-2 rounded-none text-xs transition-all cursor-pointer shadow-lg shadow-[#29d39c]/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
              >
                Create Match
              </button>
            </form>
          </div>

          {/* Commissioner Match Stats Entry Interface */}
          {selectedMatch && (
            <div className="bg-[#03122f] border border-[#17305e] rounded-none p-6 shadow-xl space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#17305e] pb-5">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-[#f5f8ff] av-card-title">
                      Enter Stats for Match #{selectedMatch.match_number} ({selectedMatch.map_name})
                    </h3>
                    {selectedMatch.is_finalized && (
                      <span className="bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[11px] px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                        <Lock className="w-3 h-3" /> LOCKED (FINALIZED)
                      </span>
                    )}
                  </div>
                  <p className="text-[#a8b4ca] mt-1 text-[13px] leading-6">
                    Enter match performance stats for players. Fantasy breakdown is calculated automatically.
                  </p>
                </div>

                {!selectedMatch.is_finalized && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSaveMatchStats}
                      disabled={saving}
                      className="bg-[#071a3a] hover:bg-[#0a1f45] text-[#f5f8ff] border border-[#17305e] font-bold px-4 py-2.5 rounded-none text-xs transition-all cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                    >
                      Save Draft
                    </button>
                    <button
                      onClick={handleFinalizeMatch}
                      disabled={saving}
                      className="bg-[#29d39c] hover:bg-[#36dcaa] text-[#06253c] font-bold px-5 py-2.5 rounded-none text-xs transition-all cursor-pointer shadow-lg shadow-[#29d39c]/20 flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Finalize & Lock Match</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Stat Entry Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-[#a8b4ca]">
                  <thead className="bg-[#03122f]/80 text-[#a8b4ca] font-bold normal-case text-[11px] tracking-normal border-b border-[#17305e]">
                    <tr>
                      <th className="px-4 py-3">Player & Team</th>
                      <th className="px-3 py-3 text-center">Active 5</th>
                      <th className="px-3 py-3 text-center">IGL (2x)</th>
                      <th className="px-3 py-3 text-center w-20">Kills (+50)</th>
                      <th className="px-3 py-3 text-center w-20">Assists (+30)</th>
                      <th className="px-3 py-3 text-center w-24">Damage (+40/1k)</th>
                      <th className="px-3 py-3 text-center w-20">Revives (+10)</th>
                      <th className="px-3 py-3 text-center w-20">Recalls (+15)</th>
                      <th className="px-3 py-3 text-center w-20">Survival (m)</th>
                      <th className="px-3 py-3 text-center w-24">Placement (#)</th>
                      <th className="px-4 py-3 text-right">Preview Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {allLeagueSquad.map((sm) => {
                      const currentForm = editingStats[sm.player_id] || {
                        is_active_player: true,
                        kills: 0,
                        assists: 0,
                        damage: 0,
                        revives: 0,
                        recalls: 0,
                        survival_minutes: 0,
                        placement: 12,
                        is_igl: false,
                      };

                      const previewBreakdown = calculateBgmiScoreBreakdown(currentForm);

                      return (
                        <tr key={sm.player_id} className="hover:bg-[#071a3a]/40">
                          <td className="px-4 py-3">
                            <span className="font-bold text-[#f5f8ff] block">
                              {sm.master_players?.name}
                            </span>
                            <span className="text-[11px] text-[#a8b4ca]">{sm.team_name}</span>
                          </td>

                          <td className="px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={currentForm.is_active_player}
                              onChange={(e) => handleStatInputChange(sm.player_id, 'is_active_player', e.target.checked)}
                              disabled={selectedMatch.is_finalized}
                              className="rounded-none border-[#17305e] text-amber-500 focus:ring-amber-500 cursor-pointer focus:border-[#29d39c]"
                            />
                          </td>

                          <td className="px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={currentForm.is_igl}
                              onChange={(e) => handleStatInputChange(sm.player_id, 'is_igl', e.target.checked)}
                              disabled={selectedMatch.is_finalized}
                              className="rounded-none border-[#17305e] text-amber-500 focus:ring-amber-500 cursor-pointer focus:border-[#29d39c]"
                            />
                          </td>

                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              value={currentForm.kills}
                              onChange={(e) => handleStatInputChange(sm.player_id, 'kills', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-center font-bold text-amber-400 focus:border-[#29d39c]"
                            />
                          </td>

                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              value={currentForm.assists}
                              onChange={(e) => handleStatInputChange(sm.player_id, 'assists', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-center font-semibold text-[#f5f8ff] focus:border-[#29d39c]"
                            />
                          </td>

                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              value={currentForm.damage}
                              onChange={(e) => handleStatInputChange(sm.player_id, 'damage', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-center font-semibold text-[#f5f8ff] focus:border-[#29d39c]"
                            />
                          </td>

                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              value={currentForm.revives}
                              onChange={(e) => handleStatInputChange(sm.player_id, 'revives', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-center font-semibold text-[#f5f8ff] focus:border-[#29d39c]"
                            />
                          </td>

                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              value={currentForm.recalls}
                              onChange={(e) => handleStatInputChange(sm.player_id, 'recalls', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-center font-semibold text-[#f5f8ff] focus:border-[#29d39c]"
                            />
                          </td>

                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              value={currentForm.survival_minutes}
                              onChange={(e) => handleStatInputChange(sm.player_id, 'survival_minutes', parseInt(e.target.value) || 0)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-center font-semibold text-[#f5f8ff] focus:border-[#29d39c]"
                            />
                          </td>

                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={1}
                              max={16}
                              value={currentForm.placement}
                              onChange={(e) => handleStatInputChange(sm.player_id, 'placement', parseInt(e.target.value) || 12)}
                              disabled={selectedMatch.is_finalized}
                              className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2 py-1 text-center font-bold text-amber-400 focus:border-[#29d39c]"
                            />
                          </td>

                          <td className="px-4 py-3 text-right">
                            <span className="font-bold text-amber-400 text-sm">
                              {previewBreakdown.final_match_points} pts
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
