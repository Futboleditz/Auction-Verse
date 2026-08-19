import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Trophy,
  Shield,
  Crown,
  Star,
  Users,
  Activity,
  CheckCircle2,
  Lock,
  Plus,
  Save,
  ChevronLeft,
  AlertCircle,
  Clock,
  Sparkles,
  Zap,
  Edit3,
  ListFilter,
  Check,
  RefreshCw,
  Flame,
} from 'lucide-react';
import { League } from '../types';
import { Profile, supabase } from '../lib/supabase';
import {
  DbLeague,
  JoinedTeamWithManager,
  DetailedSquadMember,
  fetchLeagueByIdFromDb,
  fetchTeamsWithManagersFromDb,
  fetchSquadMembersWithDetailsFromDb,
  fetchMasterPlayersFromDb,
  DbMasterPlayer,
  updateSquadLeadershipRoleInDb,
  fetchFootballMatchesFromDb,
  createFootballMatchInDb,
  fetchFootballPlayerStatsFromDb,
  saveFootballPlayerStatInDb,
  finalizeFootballMatchInDb,
  fetchFootballStandingsFromDb,
  FootballTeamStanding,
} from '../lib/db';
import {
  FootballMatch,
  FootballPlayerStat,
  FootballMatchStatsInput,
  calculateFootballBasePoints,
} from '../lib/footballScoring';

interface FootballFantasyViewProps {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
}

export const FootballFantasyView: React.FC<FootballFantasyViewProps> = ({
  activeLeague,
  user,
  profile,
  setCurrentTab,
}) => {
  const leagueId = activeLeague.id;

  const [dbLeague, setDbLeague] = useState<DbLeague | null>(null);
  const [allTeams, setAllTeams] = useState<JoinedTeamWithManager[]>([]);
  const [myTeam, setMyTeam] = useState<JoinedTeamWithManager | null>(null);
  const [squadMembers, setSquadMembers] = useState<DetailedSquadMember[]>([]);
  const [masterPlayers, setMasterPlayers] = useState<DbMasterPlayer[]>([]);
  const [standings, setStandings] = useState<FootballTeamStanding[]>([]);
  const [matches, setMatches] = useState<FootballMatch[]>([]);
  const [playerStats, setPlayerStats] = useState<FootballPlayerStat[]>([]);

  const [activeSubTab, setActiveSubTab] = useState<
    'MY_POINTS' | 'STANDINGS' | 'RESULTS' | 'COMMISSIONER'
  >('MY_POINTS');

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Commissioner state for match entry
  const [selectedMatchId, setSelectedMatchId] = useState<string>('');
  const [showCreateMatchModal, setShowCreateMatchModal] = useState<boolean>(false);
  const [newGameweek, setNewGameweek] = useState<number>(1);
  const [newOpponent, setNewOpponent] = useState<string>('');

  // Selected player stat entry form state
  const [selectedPlayerIdForStat, setSelectedPlayerIdForStat] = useState<string>('');
  const [statInput, setStatInput] = useState<FootballMatchStatsInput>({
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
  });
  const [isSavingStat, setIsSavingStat] = useState<boolean>(false);

  const isCommissioner = dbLeague && user && dbLeague.commissioner_id === user.id;

  // Load all Football Fantasy data
  const loadData = useCallback(async () => {
    if (!leagueId) return;
    setIsLoading(true);

    try {
      // 1. Fetch League
      const l = await fetchLeagueByIdFromDb(leagueId);
      setDbLeague(l);

      // 2. Fetch Teams & My Team
      const teamsList = await fetchTeamsWithManagersFromDb(leagueId);
      setAllTeams(teamsList);

      const userT = teamsList.find((t) => user && t.manager_id === user.id);
      setMyTeam(userT || null);

      if (userT) {
        const squad = await fetchSquadMembersWithDetailsFromDb(userT.id);
        setSquadMembers(squad);
      }

      // 3. Fetch Master Football Players
      const competitionId = 'footballCompetitionId' in activeLeague 
        ? (activeLeague as League).footballCompetitionId 
        : (activeLeague as DbLeague).football_competition_id;
      const mpList = await fetchMasterPlayersFromDb('FOOTBALL', competitionId || undefined);
      setMasterPlayers(mpList);

      // 4. Fetch Matches & Player Stats
      const mList = await fetchFootballMatchesFromDb(leagueId);
      setMatches(mList);
      if (mList.length > 0 && !selectedMatchId) {
        setSelectedMatchId(mList[0].id);
      }
      setNewGameweek(mList.length + 1);

      const stats = await fetchFootballPlayerStatsFromDb(leagueId);
      setPlayerStats(stats);

      // 5. Fetch Standings
      const st = await fetchFootballStandingsFromDb(leagueId);
      setStandings(st);
    } catch (err) {
      console.error('Error loading football fantasy data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [leagueId, user, selectedMatchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Realtime updates subscription
  useEffect(() => {
    if (!leagueId) return;

    const channel = supabase
      .channel(`football_fantasy_${leagueId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'football_matches' },
        (payload) => {
          if (payload.new && (payload.new as any).league_id === leagueId) loadData();
          else if (payload.old && (payload.old as any).league_id === leagueId) loadData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'football_player_stats' },
        (payload) => {
          if (payload.new && (payload.new as any).league_id === leagueId) loadData();
          else if (payload.old && (payload.old as any).league_id === leagueId) loadData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'squad_members' },
        (payload) => {
          if (payload.new && (payload.new as any).league_id === leagueId) loadData();
          else if (payload.old && (payload.old as any).league_id === leagueId) loadData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [leagueId, loadData]);

  // Handle Captain & Vice-Captain changes for My Team
  const handleSetLeadership = async (
    squadMemberId: string,
    role: 'CAPTAIN' | 'VICE_CAPTAIN' | 'NONE'
  ) => {
    if (!myTeam) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const member = squadMembers.find((m) => m.id === squadMemberId);
    if (!member) return;

    // Check if player is already assigned
    const currentCap = squadMembers.find((m) => m.leadership_role === 'CAPTAIN');
    const currentVc = squadMembers.find((m) => m.leadership_role === 'VICE_CAPTAIN');

    if (role === 'CAPTAIN' && currentVc && currentVc.id === squadMemberId) {
      setErrorMsg('A player cannot be both Captain and Vice-Captain simultaneously.');
      return;
    }

    if (role === 'VICE_CAPTAIN' && currentCap && currentCap.id === squadMemberId) {
      setErrorMsg('A player cannot be both Captain and Vice-Captain simultaneously.');
      return;
    }

    const multiplier = role === 'CAPTAIN' ? 2 : role === 'VICE_CAPTAIN' ? 1.5 : 1;
    const res = await updateSquadLeadershipRoleInDb(squadMemberId, myTeam.id, role, multiplier);

    if (res.success) {
      setSuccessMsg(
        role === 'NONE'
          ? 'Leadership role reset.'
          : `${member.player_name} set as ${role === 'CAPTAIN' ? 'CAPTAIN (2x Multiplier)' : 'VICE-CAPTAIN (1.5x Multiplier)'}!`
      );
      await loadData();
    } else {
      setErrorMsg(res.error || 'Failed to update captain selection.');
    }
  };

  // Create new match (Commissioner)
  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leagueId) return;
    try {
      const match = await createFootballMatchInDb(leagueId, newGameweek, newOpponent);
      setShowCreateMatchModal(false);
      setNewOpponent('');
      setSelectedMatchId(match.id);
      setSuccessMsg(`Created Gameweek ${match.gameweek} match fixture successfully!`);
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create match fixture.');
    }
  };

  // Selected match object
  const selectedMatch = useMemo(() => {
    return matches.find((m) => m.id === selectedMatchId) || null;
  }, [matches, selectedMatchId]);

  // When selected match or player stat changes, load current values if exist
  const handlePlayerSelectForStat = (pId: string) => {
    setSelectedPlayerIdForStat(pId);
    if (!pId) return;

    const existingStat = playerStats.find(
      (s) => s.match_id === selectedMatchId && s.player_id === pId
    );

    if (existingStat) {
      setStatInput({
        minutes_played: existingStat.minutes_played || 0,
        goals: existingStat.goals || 0,
        assists: existingStat.assists || 0,
        clean_sheet: !!existingStat.clean_sheet,
        saves: existingStat.saves || 0,
        penalty_saves: existingStat.penalty_saves || 0,
        penalty_misses: existingStat.penalty_misses || 0,
        yellow_cards: existingStat.yellow_cards || 0,
        red_cards: existingStat.red_cards || 0,
        own_goals: existingStat.own_goals || 0,
        defensive_actions: existingStat.defensive_actions || 0,
        recoveries: existingStat.recoveries || 0,
      });
    } else {
      setStatInput({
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
      });
    }
  };

  const selectedMasterPlayer = useMemo(() => {
    return masterPlayers.find((p) => p.id === selectedPlayerIdForStat) || null;
  }, [masterPlayers, selectedPlayerIdForStat]);

  // Calculated live preview base points
  const liveBasePoints = useMemo(() => {
    if (!selectedMasterPlayer) return 0;
    return calculateFootballBasePoints(selectedMasterPlayer.role, statInput);
  }, [selectedMasterPlayer, statInput]);

  // Save Player Performance (Commissioner)
  const handleSaveStat = async () => {
    if (!selectedMatchId || !selectedPlayerIdForStat || !leagueId) return;
    setIsSavingStat(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const basePts = liveBasePoints;

    const payload = {
      match_id: selectedMatchId,
      league_id: leagueId,
      player_id: selectedPlayerIdForStat,
      ...statInput,
      base_points: basePts,
    };

    const res = await saveFootballPlayerStatInDb(payload);
    setIsSavingStat(false);

    if (res.success) {
      setSuccessMsg(
        `Saved match performance for ${selectedMasterPlayer?.name} (${basePts} Base Points)!`
      );
      await loadData();
    } else {
      setErrorMsg(res.error || 'Failed to save player match stat.');
    }
  };

  // Finalize Match (Commissioner)
  const handleFinalizeMatch = async () => {
    if (!selectedMatchId || !leagueId) return;
    setIsSavingStat(true);
    const res = await finalizeFootballMatchInDb(selectedMatchId, leagueId);
    setIsSavingStat(false);

    if (res.success) {
      setSuccessMsg(`Match GW ${selectedMatch?.gameweek} finalized and fantasy points locked!`);
      await loadData();
    } else {
      setErrorMsg(res.error || 'Failed to finalize match.');
    }
  };

  // Calculate my team's breakdown across all matches
  const myPlayerBreakdown = useMemo(() => {
    return squadMembers.map((sm) => {
      const statsList = playerStats.filter((st) => st.player_id === sm.player_id);
      const basePointsTotal = statsList.reduce((sum, st) => sum + (st.base_points || 0), 0);
      const role = sm.leadership_role || 'NONE';
      const multiplier = role === 'CAPTAIN' ? 2 : role === 'VICE_CAPTAIN' ? 1.5 : 1;
      const fantasyPointsTotal = Math.round(basePointsTotal * multiplier * 10) / 10;

      return {
        ...sm,
        basePointsTotal,
        multiplier,
        fantasyPointsTotal,
        matchCount: statsList.length,
      };
    });
  }, [squadMembers, playerStats]);

  const myTeamTotalPoints = useMemo(() => {
    return myPlayerBreakdown.reduce((sum, p) => sum + p.fantasyPointsTotal, 0);
  }, [myPlayerBreakdown]);

  const myRank = useMemo(() => {
    if (!myTeam) return '-';
    const idx = standings.findIndex((s) => s.team_id === myTeam.id);
    return idx >= 0 ? idx + 1 : '-';
  }, [standings, myTeam]);

  const myCaptain = squadMembers.find((m) => m.leadership_role === 'CAPTAIN');
  const myViceCaptain = squadMembers.find((m) => m.leadership_role === 'VICE_CAPTAIN');

  if (isLoading && standings.length === 0 && matches.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-3 text-slate-400">
        <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold">Loading Football Fantasy Scoring Engine...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-slate-100 max-w-5xl mx-auto">
      {/* 1. HEADER */}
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
                  FOOTBALL FANTASY
                </span>
                <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                  <Activity className="w-3 h-3 text-emerald-400" />
                  FPL-Style Points Engine
                </span>
              </div>
              <h1 className="text-xl font-black text-slate-100 mt-0.5">
                {dbLeague?.name || activeLeague.name} — Fantasy Hub
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => loadData()}
              className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition-colors cursor-pointer border border-slate-700 shrink-0"
              title="Refresh Scores"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* NAVIGATION SUB-TABS */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => setActiveSubTab('MY_POINTS')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'MY_POINTS'
                ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 font-black'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <Star className="w-4 h-4" />
            <span>My Points & Captain</span>
          </button>

          <button
            onClick={() => setActiveSubTab('STANDINGS')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'STANDINGS'
                ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 font-black'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>League Standings</span>
          </button>

          <button
            onClick={() => setActiveSubTab('RESULTS')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
              activeSubTab === 'RESULTS'
                ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/20 font-black'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Match Results</span>
          </button>

          {isCommissioner && (
            <button
              onClick={() => setActiveSubTab('COMMISSIONER')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                activeSubTab === 'COMMISSIONER'
                  ? 'bg-gradient-to-r from-red-500 to-amber-500 text-slate-950 shadow-lg shadow-red-500/20 font-black'
                  : 'bg-slate-950 text-amber-400 hover:text-amber-300 border border-amber-500/30'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              <span>Enter Match Result (Commish)</span>
            </button>
          )}
        </div>
      </div>

      {/* GLOBAL NOTICES */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center justify-between gap-3 animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-red-400 font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* 2. SUB TAB 1: MY POINTS & CAPTAIN / VC */}
      {activeSubTab === 'MY_POINTS' && (
        <div className="space-y-6">
          {/* MY TEAM SUMMARY CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-400" />
                My Total Fantasy Points
              </span>
              <div className="flex items-baseline justify-between pt-1">
                <span className="text-3xl font-black text-amber-400">{myTeamTotalPoints} PTS</span>
                <span className="text-xs text-slate-400 font-bold">Rank #{myRank}</span>
              </div>
            </div>

            {/* MY CAPTAIN CARD */}
            <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-amber-400" />
                Captain (2x Multiplier)
              </span>
              {myCaptain ? (
                <div>
                  <h4 className="text-base font-black text-slate-100">{myCaptain.player_name}</h4>
                  <p className="text-xs text-slate-400 font-medium">
                    {myCaptain.player_role} • {myCaptain.real_team}
                  </p>
                </div>
              ) : (
                <div className="text-xs text-amber-300/80 italic font-medium pt-1">
                  No Captain assigned! Select Captain from your squad list below.
                </div>
              )}
            </div>

            {/* MY VICE CAPTAIN CARD */}
            <div className="p-5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <Star className="w-4 h-4 text-emerald-400" />
                Vice-Captain (1.5x Multiplier)
              </span>
              {myViceCaptain ? (
                <div>
                  <h4 className="text-base font-black text-slate-100">{myViceCaptain.player_name}</h4>
                  <p className="text-xs text-slate-400 font-medium">
                    {myViceCaptain.player_role} • {myViceCaptain.real_team}
                  </p>
                </div>
              ) : (
                <div className="text-xs text-emerald-300/80 italic font-medium pt-1">
                  No Vice-Captain assigned! Select VC from your squad list below.
                </div>
              )}
            </div>
          </div>

          {/* SQUAD BREAKDOWN TABLE */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-100 flex items-center gap-2">
                  <Users className="w-4 h-4 text-amber-400" />
                  My Squad Scoring Breakdown & Leadership Selection
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Auction purchase price has 0 effect on points. Base match points accumulate across all fixtures.
                </p>
              </div>
            </div>

            {myPlayerBreakdown.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-xs">
                No players acquired in your squad yet. Participate in the live auction to build your squad!
              </div>
            ) : (
              <div className="space-y-3">
                {myPlayerBreakdown.map((p) => {
                  const isCap = p.leadership_role === 'CAPTAIN';
                  const isVc = p.leadership_role === 'VICE_CAPTAIN';

                  return (
                    <div
                      key={p.id}
                      className={`p-4 rounded-2xl border transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        isCap
                          ? 'bg-amber-500/10 border-amber-500/40'
                          : isVc
                          ? 'bg-emerald-500/10 border-emerald-500/40'
                          : 'bg-slate-950 border-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center font-black text-xs text-amber-400 shrink-0">
                          {p.player_role.slice(0, 3)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-black text-slate-100">{p.player_name}</h4>
                            {isCap && (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                <Crown className="w-3 h-3 text-amber-400" /> CAPTAIN (2x)
                              </span>
                            )}
                            {isVc && (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                                <Star className="w-3 h-3 text-emerald-400" /> VC (1.5x)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Real Team: <span className="text-slate-300 font-bold">{p.real_team}</span> • Price:{' '}
                            <span className="text-amber-400 font-bold">{p.acquired_price} CR</span>
                          </p>
                        </div>
                      </div>

                      {/* STATS & CAPTAIN SELECTOR */}
                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 text-xs border-t lg:border-0 border-slate-800 pt-3 lg:pt-0">
                        <div className="text-left lg:text-right">
                          <span className="text-[10px] text-slate-500 uppercase font-bold block">
                            Base Points
                          </span>
                          <span className="font-bold text-slate-200">{p.basePointsTotal} pts</span>
                        </div>

                        <div className="text-left lg:text-right">
                          <span className="text-[10px] text-slate-500 uppercase font-bold block">
                            Multiplier
                          </span>
                          <span className="font-extrabold text-amber-400">
                            {isCap ? '2x' : isVc ? '1.5x' : '1x'}
                          </span>
                        </div>

                        <div className="text-left lg:text-right">
                          <span className="text-[10px] text-slate-500 uppercase font-bold block">
                            Fantasy Points
                          </span>
                          <span className="font-black text-emerald-400 text-sm">
                            {p.fantasyPointsTotal} pts
                          </span>
                        </div>

                        {/* SELECT CAPTAIN / VC ACTION */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSetLeadership(p.id, isCap ? 'NONE' : 'CAPTAIN')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 min-h-[34px] ${
                              isCap
                                ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                            }`}
                          >
                            <Crown className="w-3.5 h-3.5" />
                            <span>{isCap ? 'Captain (2x)' : 'Set Cap'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetLeadership(p.id, isVc ? 'NONE' : 'VICE_CAPTAIN')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 min-h-[34px] ${
                              isVc
                                ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                            }`}
                          >
                            <Star className="w-3.5 h-3.5" />
                            <span>{isVc ? 'VC (1.5x)' : 'Set VC'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. SUB TAB 2: LEAGUE STANDINGS */}
      {activeSubTab === 'STANDINGS' && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              <h3 className="text-base font-black text-slate-100">Football Fantasy League Standings</h3>
            </div>
            <span className="text-xs text-slate-400 font-bold">{standings.length} Teams</span>
          </div>

          {standings.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-xs">
              No league standings calculated yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {standings.map((team, idx) => {
                const isUserTeam = myTeam && team.team_id === myTeam.id;

                return (
                  <div
                    key={team.team_id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isUserTeam
                        ? 'bg-amber-500/10 border-amber-500/40'
                        : idx === 0
                        ? 'bg-gradient-to-r from-amber-500/20 via-slate-900 to-slate-950 border-amber-500/30'
                        : 'bg-slate-950 border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-amber-500 text-slate-950'
                            : idx === 1
                            ? 'bg-slate-300 text-slate-950'
                            : idx === 2
                            ? 'bg-amber-700 text-slate-100'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        #{idx + 1}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-black text-slate-100">{team.team_name}</h4>
                          {isUserTeam && (
                            <span className="text-[9px] font-extrabold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              My Franchise
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400">
                          Manager: <span className="text-slate-300 font-bold">@{team.manager_username}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-6 text-xs border-t sm:border-0 border-slate-800 pt-2 sm:pt-0">
                      <div className="text-left sm:text-right">
                        <span className="text-[10px] text-slate-500 uppercase font-bold block">
                          Captain / VC
                        </span>
                        <span className="text-slate-300 font-semibold text-[11px] block">
                          C: {team.captain_name || 'None'}
                        </span>
                        <span className="text-slate-400 font-medium text-[10px] block">
                          VC: {team.vice_captain_name || 'None'}
                        </span>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 uppercase font-bold block">
                          Total Points
                        </span>
                        <span className="text-lg font-black text-amber-400">
                          {team.total_fantasy_points} PTS
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. SUB TAB 3: MATCH RESULTS */}
      {activeSubTab === 'RESULTS' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-black text-slate-100">League Fixtures & Match Results</h3>
              </div>
              <span className="text-xs text-slate-400 font-bold">{matches.length} Fixtures Logged</span>
            </div>

            {matches.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-xs">
                No match fixtures created yet. Commissioner can enter match results in the Commissioner tab.
              </div>
            ) : (
              <div className="space-y-3">
                {matches.map((m) => {
                  const mStats = playerStats.filter((st) => st.match_id === m.id);

                  return (
                    <div
                      key={m.id}
                      className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-amber-400">GW {m.gameweek}</span>
                            <h4 className="text-sm font-bold text-slate-100">{m.opponent}</h4>
                          </div>
                          <span className="text-[10px] text-slate-500">
                            {new Date(m.match_date).toLocaleDateString()}
                          </span>
                        </div>

                        <span
                          className={`text-[10px] font-black px-2.5 py-1 rounded-full flex items-center gap-1 ${
                            m.is_finalized
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                              : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {m.is_finalized ? (
                            <>
                              <Lock className="w-3 h-3" /> FINALIZED & LOCKED
                            </>
                          ) : (
                            <>
                              <Clock className="w-3 h-3" /> PENDING / DRAFT
                            </>
                          )}
                        </span>
                      </div>

                      {/* PLAYER STATS IN MATCH */}
                      {mStats.length === 0 ? (
                        <div className="text-[11px] text-slate-500 italic py-1">
                          No player stats logged for this fixture yet.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                          {mStats.map((st) => {
                            const pName =
                              masterPlayers.find((mp) => mp.id === st.player_id)?.name || 'Player';
                            const pRole =
                              masterPlayers.find((mp) => mp.id === st.player_id)?.role || 'ROLE';

                            return (
                              <div
                                key={st.id}
                                className="p-2.5 rounded-xl bg-slate-900 border border-slate-800/80 flex items-center justify-between text-xs"
                              >
                                <div>
                                  <span className="font-bold text-slate-200 block truncate">{pName}</span>
                                  <span className="text-[10px] text-slate-400">
                                    {pRole} • {st.minutes_played}m • G:{st.goals} A:{st.assists}
                                  </span>
                                </div>
                                <span className="font-black text-emerald-400 shrink-0 ml-2">
                                  {st.base_points} PTS
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. SUB TAB 4: COMMISSIONER ENTER MATCH RESULT */}
      {activeSubTab === 'COMMISSIONER' && isCommissioner && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-5 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20">
                    COMMISSIONER ACTION
                  </span>
                  <span className="text-xs text-slate-400 font-bold">Official Match Statistics Entry</span>
                </div>
                <h2 className="text-lg font-black text-slate-100 mt-0.5">
                  Enter / Edit Match Results
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowCreateMatchModal(true)}
                className="bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 text-slate-950 font-black px-4 py-2.5 rounded-xl text-xs shadow-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Match Fixture</span>
              </button>
            </div>

            {/* MATCH SELECTOR & STATUS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-950 p-4 rounded-2xl border border-slate-800">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Select Match Fixture:</label>
                <select
                  value={selectedMatchId}
                  onChange={(e) => {
                    setSelectedMatchId(e.target.value);
                    setSelectedPlayerIdForStat('');
                  }}
                  className="w-full bg-slate-900 text-amber-400 font-bold text-xs rounded-xl p-3 border border-slate-700 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer min-h-[42px]"
                >
                  {matches.map((m) => (
                    <option key={m.id} value={m.id}>
                      Gameweek {m.gameweek}: {m.opponent}{' '}
                      {m.is_finalized ? '(FINALIZED & LOCKED)' : '(DRAFT / OPEN)'}
                    </option>
                  ))}
                </select>
              </div>

              {selectedMatch && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block uppercase">
                      Fixture Status
                    </span>
                    <span
                      className={`text-xs font-black flex items-center gap-1 ${
                        selectedMatch.is_finalized ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {selectedMatch.is_finalized ? (
                        <>
                          <Lock className="w-3.5 h-3.5" /> FINALIZED (Locked)
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5" /> Open For Result Entry
                        </>
                      )}
                    </span>
                  </div>

                  {!selectedMatch.is_finalized && (
                    <button
                      type="button"
                      onClick={handleFinalizeMatch}
                      disabled={isSavingStat}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-3.5 py-2 rounded-xl text-xs shadow-lg transition-all cursor-pointer min-h-[38px] flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Finalize Match</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {selectedMatch?.is_finalized && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0 text-amber-400" />
                <span>
                  This match fixture is <strong>FINALIZED</strong>. Any changes submitted will require
                  explicit commissioner override.
                </span>
              </div>
            )}

            {/* PLAYER PERFORMANCE FORM */}
            {selectedMatch && (
              <div className="space-y-4 pt-2 border-t border-slate-800">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">Select Football Player:</label>
                  <select
                    value={selectedPlayerIdForStat}
                    onChange={(e) => handlePlayerSelectForStat(e.target.value)}
                    className="w-full bg-slate-950 text-slate-100 font-bold text-xs rounded-xl p-3 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer min-h-[42px]"
                  >
                    <option value="">-- Choose Football Player --</option>
                    {masterPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.role} • {p.real_team})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedMasterPlayer && (
                  <div className="space-y-5 bg-slate-950 p-5 rounded-2xl border border-slate-800 animate-fadeIn">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                      <div>
                        <h3 className="text-base font-black text-slate-100">{selectedMasterPlayer.name}</h3>
                        <p className="text-xs text-slate-400 font-medium">
                          Position: <span className="text-amber-400 font-bold">{selectedMasterPlayer.role}</span> •
                          Real Team: <span className="text-slate-300 font-bold">{selectedMasterPlayer.real_team}</span>
                        </p>
                      </div>

                      {/* LIVE BASE POINTS CALCULATION PREVIEW */}
                      <div className="bg-slate-900 border border-amber-500/30 px-4 py-2 rounded-2xl flex items-center gap-3">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">
                          Calculated Base Points:
                        </span>
                        <span className="text-2xl font-black text-amber-400">{liveBasePoints} PTS</span>
                      </div>
                    </div>

                    {/* FPL INPUT FIELDS GRID */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 text-xs">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">Minutes Played</label>
                        <input
                          type="number"
                          min="0"
                          max="120"
                          value={statInput.minutes_played}
                          onChange={(e) =>
                            setStatInput({ ...statInput, minutes_played: Number(e.target.value) })
                          }
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">Goals Scored</label>
                        <input
                          type="number"
                          min="0"
                          value={statInput.goals}
                          onChange={(e) => setStatInput({ ...statInput, goals: Number(e.target.value) })}
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">Assists</label>
                        <input
                          type="number"
                          min="0"
                          value={statInput.assists}
                          onChange={(e) => setStatInput({ ...statInput, assists: Number(e.target.value) })}
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">Clean Sheet?</label>
                        <button
                          type="button"
                          onClick={() => setStatInput({ ...statInput, clean_sheet: !statInput.clean_sheet })}
                          className={`w-full py-2.5 px-3 rounded-xl font-bold transition-all cursor-pointer border text-xs min-h-[42px] ${
                            statInput.clean_sheet
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                              : 'bg-slate-900 text-slate-400 border-slate-800'
                          }`}
                        >
                          {statInput.clean_sheet ? '✓ YES (Clean Sheet)' : 'NO'}
                        </button>
                      </div>

                      {/* Goalkeeper Saves */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">
                          Saves (GKs: 3 saves = +1)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={statInput.saves}
                          onChange={(e) => setStatInput({ ...statInput, saves: Number(e.target.value) })}
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">Penalty Saves</label>
                        <input
                          type="number"
                          min="0"
                          value={statInput.penalty_saves}
                          onChange={(e) =>
                            setStatInput({ ...statInput, penalty_saves: Number(e.target.value) })
                          }
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">Penalty Misses</label>
                        <input
                          type="number"
                          min="0"
                          value={statInput.penalty_misses}
                          onChange={(e) =>
                            setStatInput({ ...statInput, penalty_misses: Number(e.target.value) })
                          }
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">Yellow Cards</label>
                        <input
                          type="number"
                          min="0"
                          value={statInput.yellow_cards}
                          onChange={(e) =>
                            setStatInput({ ...statInput, yellow_cards: Number(e.target.value) })
                          }
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">Red Cards</label>
                        <input
                          type="number"
                          min="0"
                          value={statInput.red_cards}
                          onChange={(e) =>
                            setStatInput({ ...statInput, red_cards: Number(e.target.value) })
                          }
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">Own Goals</label>
                        <input
                          type="number"
                          min="0"
                          value={statInput.own_goals}
                          onChange={(e) =>
                            setStatInput({ ...statInput, own_goals: Number(e.target.value) })
                          }
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">
                          Defensive Actions (10 = +1)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={statInput.defensive_actions}
                          onChange={(e) =>
                            setStatInput({ ...statInput, defensive_actions: Number(e.target.value) })
                          }
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-300 block">
                          Recoveries (10 = +1)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={statInput.recoveries}
                          onChange={(e) =>
                            setStatInput({ ...statInput, recoveries: Number(e.target.value) })
                          }
                          className="w-full bg-slate-900 text-slate-100 font-bold rounded-xl p-2.5 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveStat}
                        disabled={isSavingStat}
                        className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-6 py-3 rounded-xl text-xs shadow-lg shadow-amber-500/20 transition-all flex items-center gap-2 cursor-pointer min-h-[44px]"
                      >
                        <Save className="w-4 h-4" />
                        <span>{isSavingStat ? 'Saving Stat...' : 'Save Player Performance'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE MATCH MODAL */}
      {showCreateMatchModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateMatch}
            className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl shadow-2xl p-6 space-y-4 animate-fadeIn"
          >
            <h3 className="text-lg font-black text-slate-100">Create New Match Fixture</h3>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-300 block">Gameweek Number</label>
              <input
                type="number"
                min="1"
                required
                value={newGameweek}
                onChange={(e) => setNewGameweek(Number(e.target.value))}
                className="w-full bg-slate-950 text-slate-100 font-bold rounded-xl p-3 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-300 block">Fixture Title / Opponent</label>
              <input
                type="text"
                required
                placeholder="e.g. Gameweek 1 - Main Fixture"
                value={newOpponent}
                onChange={(e) => setNewOpponent(e.target.value)}
                className="w-full bg-slate-950 text-slate-100 font-bold rounded-xl p-3 border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500 text-xs"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateMatchModal(false)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-3 rounded-xl text-xs transition-colors cursor-pointer border border-slate-700 min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 rounded-xl text-xs shadow-lg transition-all cursor-pointer min-h-[44px]"
              >
                Create Match
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
