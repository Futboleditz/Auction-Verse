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
  fetchCricketMatchesFromDb,
  createCricketMatchInDb,
  fetchCricketPlayerStatsFromDb,
  saveCricketPlayerStatInDb,
  finalizeCricketMatchInDb,
  fetchCricketStandingsFromDb,
  CricketTeamStanding,
} from '../lib/db';
import {
  CricketMatch,
  CricketPlayerStat,
  CricketMatchStatsInput,
  CricketScoreBreakdown,
  calculateCricketScoreBreakdown,
} from '../lib/cricketScoring';

interface CricketFantasyViewProps {
  activeLeague: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
}

export const CricketFantasyView: React.FC<CricketFantasyViewProps> = ({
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
  const [standings, setStandings] = useState<CricketTeamStanding[]>([]);
  const [matches, setMatches] = useState<CricketMatch[]>([]);
  const [playerStats, setPlayerStats] = useState<CricketPlayerStat[]>([]);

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
  const [statInput, setStatInput] = useState<CricketMatchStatsInput>({
    starting_xi: false,
    runs: 0,
    balls_faced: 0,
    fours: 0,
    sixes: 0,
    overthrow_fours: 0,
    overthrow_sixes: 0,
    dismissed: false,
    dismissal_type: 'NOT_OUT',
    is_batter: true,
    balls_bowled: 0,
    runs_conceded: 0,
    dot_balls: 0,
    wickets: 0,
    lbw_bowled_wickets: 0,
    maiden_5_ball_sets: 0,
    catches: 0,
    is_substitute_fielder: false,
    direct_hit_runouts: 0,
    shared_runouts: 0,
    stumpings: 0,
  });

  const [selectedCaptainId, setSelectedCaptainId] = useState<string>('');
  const [selectedViceCaptainId, setSelectedViceCaptainId] = useState<string>('');
  const [isSavingLeadership, setIsSavingLeadership] = useState<boolean>(false);

  // Is user the commissioner?
  const isCommissioner = useMemo(() => {
    if (!user) return false;
    if (dbLeague && dbLeague.created_by === user.id) return true;
    if ('createdBy' in activeLeague && (activeLeague as any).createdBy === user.id) return true;
    return false;
  }, [user, dbLeague, activeLeague]);

  // Load primary league data
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [fetchedLeague, fetchedTeams, fetchedMaster] = await Promise.all([
        fetchLeagueByIdFromDb(leagueId),
        fetchTeamsWithManagersFromDb(leagueId),
        fetchMasterPlayersFromDb('CRICKET'),
      ]);

      if (fetchedLeague) setDbLeague(fetchedLeague);
      setAllTeams(fetchedTeams);
      setMasterPlayers(fetchedMaster);

      if (user) {
        const foundTeam = fetchedTeams.find((t) => t.manager_id === user.id);
        setMyTeam(foundTeam || null);

        if (foundTeam) {
          const members = await fetchSquadMembersWithDetailsFromDb(foundTeam.id);
          setSquadMembers(members);

          // Set leadership state
          const cap = members.find((m) => m.leadership_role === 'CAPTAIN');
          const vc = members.find((m) => m.leadership_role === 'VICE_CAPTAIN');
          if (cap) setSelectedCaptainId(cap.player_id);
          if (vc) setSelectedViceCaptainId(vc.player_id);
        }
      }

      // Load Cricket Matches & Player Performance Stats
      const [fetchedMatches, fetchedStats, fetchedStandings] = await Promise.all([
        fetchCricketMatchesFromDb(leagueId),
        fetchCricketPlayerStatsFromDb(leagueId),
        fetchCricketStandingsFromDb(leagueId),
      ]);

      setMatches(fetchedMatches);
      setPlayerStats(fetchedStats);
      setStandings(fetchedStandings);

      if (fetchedMatches.length > 0 && !selectedMatchId) {
        setSelectedMatchId(fetchedMatches[fetchedMatches.length - 1].id);
      }
    } catch (err: any) {
      console.error('Error loading Cricket fantasy view data:', err);
      setErrorMsg('Failed to load Cricket Fantasy data.');
    } finally {
      setIsLoading(false);
    }
  }, [leagueId, user, selectedMatchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Realtime updates subscription
  useEffect(() => {
    const channel = supabase
      .channel(`cricket_fantasy_${leagueId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'cricket_matches' },
        (payload) => {
          if (
            (payload.new && (payload.new as any).league_id === leagueId) ||
            (payload.old && (payload.old as any).league_id === leagueId)
          ) {
            fetchCricketMatchesFromDb(leagueId).then((m) => setMatches(m));
            fetchCricketStandingsFromDb(leagueId).then((s) => setStandings(s));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'cricket_player_stats' },
        (payload) => {
          if (
            (payload.new && (payload.new as any).league_id === leagueId) ||
            (payload.old && (payload.old as any).league_id === leagueId)
          ) {
            fetchCricketPlayerStatsFromDb(leagueId).then((st) => setPlayerStats(st));
            fetchCricketStandingsFromDb(leagueId).then((s) => setStandings(s));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [leagueId]);

  // Live score preview calculation
  const livePreviewBreakdown = useMemo(() => {
    return calculateCricketScoreBreakdown(statInput);
  }, [statInput]);

  // Handle player selection in commissioner stat entry form
  useEffect(() => {
    if (selectedMatchId && selectedPlayerIdForStat) {
      const existingStat = playerStats.find(
        (st) => st.match_id === selectedMatchId && st.player_id === selectedPlayerIdForStat
      );
      if (existingStat) {
        setStatInput({
          starting_xi: existingStat.starting_xi,
          runs: existingStat.runs,
          balls_faced: existingStat.balls_faced,
          fours: existingStat.fours,
          sixes: existingStat.sixes,
          overthrow_fours: existingStat.overthrow_fours || 0,
          overthrow_sixes: existingStat.overthrow_sixes || 0,
          dismissed: existingStat.dismissed,
          dismissal_type: existingStat.dismissal_type || 'NOT_OUT',
          is_batter: existingStat.is_batter ?? true,
          balls_bowled: existingStat.balls_bowled,
          runs_conceded: existingStat.runs_conceded,
          dot_balls: existingStat.dot_balls,
          wickets: existingStat.wickets,
          lbw_bowled_wickets: existingStat.lbw_bowled_wickets,
          maiden_5_ball_sets: existingStat.maiden_5_ball_sets,
          catches: existingStat.catches,
          is_substitute_fielder: existingStat.is_substitute_fielder,
          direct_hit_runouts: existingStat.direct_hit_runouts,
          shared_runouts: existingStat.shared_runouts,
          stumpings: existingStat.stumpings,
        });
      } else {
        setStatInput({
          starting_xi: false,
          runs: 0,
          balls_faced: 0,
          fours: 0,
          sixes: 0,
          overthrow_fours: 0,
          overthrow_sixes: 0,
          dismissed: false,
          dismissal_type: 'NOT_OUT',
          is_batter: true,
          balls_bowled: 0,
          runs_conceded: 0,
          dot_balls: 0,
          wickets: 0,
          lbw_bowled_wickets: 0,
          maiden_5_ball_sets: 0,
          catches: 0,
          is_substitute_fielder: false,
          direct_hit_runouts: 0,
          shared_runouts: 0,
          stumpings: 0,
        });
      }
    }
  }, [selectedMatchId, selectedPlayerIdForStat, playerStats]);

  // Handle Save Leadership (Captain & Vice Captain)
  const handleSaveLeadership = async () => {
    if (!myTeam) return;
    if (selectedCaptainId && selectedViceCaptainId && selectedCaptainId === selectedViceCaptainId) {
      setErrorMsg('Captain and Vice-Captain must be two different players.');
      return;
    }

    setIsSavingLeadership(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      for (const sm of squadMembers) {
        let newRole: 'CAPTAIN' | 'VICE_CAPTAIN' | 'NONE' = 'NONE';
        if (sm.player_id === selectedCaptainId) newRole = 'CAPTAIN';
        else if (sm.player_id === selectedViceCaptainId) newRole = 'VICE_CAPTAIN';

        if (sm.leadership_role !== newRole) {
          const mult = newRole === 'CAPTAIN' ? 2 : newRole === 'VICE_CAPTAIN' ? 1.5 : 1;
          await updateSquadLeadershipRoleInDb(sm.id, myTeam.id, newRole, mult);
        }
      }

      setSuccessMsg('Leadership selections saved successfully!');
      setTimeout(() => setSuccessMsg(null), 3000);

      // Reload squad details
      const updatedSquad = await fetchSquadMembersWithDetailsFromDb(myTeam.id);
      setSquadMembers(updatedSquad);

      // Refresh standings
      const updatedStandings = await fetchCricketStandingsFromDb(leagueId);
      setStandings(updatedStandings);
    } catch (err: any) {
      console.error('Error saving leadership roles:', err);
      setErrorMsg('Failed to update leadership roles.');
    } finally {
      setIsSavingLeadership(false);
    }
  };

  // Handle Create Match (Commissioner)
  const handleCreateMatch = async () => {
    if (!newOpponent.trim()) {
      setErrorMsg('Please enter an opponent/match description.');
      return;
    }

    try {
      const match = await createCricketMatchInDb(leagueId, newGameweek, newOpponent.trim());
      setMatches((prev) => [...prev, match]);
      setSelectedMatchId(match.id);
      setShowCreateMatchModal(false);
      setNewOpponent('');
      setNewGameweek((prev) => prev + 1);
      setSuccessMsg('Cricket Match fixture created!');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create match.');
    }
  };

  // Handle Save Player Stat (Commissioner)
  const handleSavePlayerStat = async () => {
    if (!selectedMatchId) {
      setErrorMsg('Please select a match first.');
      return;
    }
    if (!selectedPlayerIdForStat) {
      setErrorMsg('Please select a player.');
      return;
    }

    const matchObj = matches.find((m) => m.id === selectedMatchId);
    if (matchObj?.is_finalized) {
      setErrorMsg('This match is finalized and locked. Editing is disabled.');
      return;
    }

    const breakdown = calculateCricketScoreBreakdown(statInput);

    const payload = {
      league_id: leagueId,
      match_id: selectedMatchId,
      player_id: selectedPlayerIdForStat,
      ...statInput,
      breakdown,
      total_match_points: breakdown.total_match_points,
    };

    const res = await saveCricketPlayerStatInDb(payload);
    if (res.success) {
      setSuccessMsg('Player match statistics and breakdown saved!');
      setTimeout(() => setSuccessMsg(null), 3000);
      const updatedStats = await fetchCricketPlayerStatsFromDb(leagueId);
      setPlayerStats(updatedStats);
      const updatedStandings = await fetchCricketStandingsFromDb(leagueId);
      setStandings(updatedStandings);
    } else {
      setErrorMsg(res.error || 'Failed to save player stats.');
    }
  };

  // Handle Finalize Match (Commissioner)
  const handleFinalizeMatch = async () => {
    if (!selectedMatchId) return;
    const matchObj = matches.find((m) => m.id === selectedMatchId);
    if (!matchObj) return;
    if (matchObj.is_finalized) {
      setErrorMsg('Match is already finalized!');
      return;
    }

    if (!confirm(`Are you sure you want to finalize Match ${matchObj.gameweek}? This will lock stats and calculate final official fantasy standings.`)) {
      return;
    }

    const res = await finalizeCricketMatchInDb(selectedMatchId, leagueId);
    if (res.success) {
      setSuccessMsg(`Match ${matchObj.gameweek} finalized and locked!`);
      setTimeout(() => setSuccessMsg(null), 3000);

      const [updatedMatches, updatedStats, updatedStandings] = await Promise.all([
        fetchCricketMatchesFromDb(leagueId),
        fetchCricketPlayerStatsFromDb(leagueId),
        fetchCricketStandingsFromDb(leagueId),
      ]);
      setMatches(updatedMatches);
      setPlayerStats(updatedStats);
      setStandings(updatedStandings);
    } else {
      setErrorMsg(res.error || 'Failed to finalize match.');
    }
  };

  // Player match breakdown map
  const playerStatsMap = useMemo(() => {
    const map: Record<string, { totalPoints: number; matchCount: number; stats: CricketPlayerStat[] }> = {};
    playerStats.forEach((st) => {
      if (!map[st.player_id]) {
        map[st.player_id] = { totalPoints: 0, matchCount: 0, stats: [] };
      }
      map[st.player_id].totalPoints += st.total_match_points;
      map[st.player_id].matchCount += 1;
      map[st.player_id].stats.push(st);
    });
    return map;
  }, [playerStats]);

  const activeMatch = useMemo(() => matches.find((m) => m.id === selectedMatchId), [matches, selectedMatchId]);

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <RefreshCw className="w-8 h-8 text-[#29d39c] animate-spin mb-3" />
        <p className="font-bold text-[#a8b4ca] text-[13px] leading-6">Loading Cricket Fantasy Scoring Engine...</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 space-y-6 text-[#f5f8ff]">
      {/* HEADER BANNER */}
      <div className="bg-gradient-to-br from-amber-950/80 via-[#03122f] to-amber-900/60 border border-amber-500/30 rounded-none p-4 sm:p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Trophy className="w-48 h-48 text-amber-400" />
        </div>
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold mb-2">
              <span>🏏</span>
              <span>CRICKET FANTASY ENGINE</span>
            </div>
            <h1 className="text-white av-page-title">
              {activeLeague.name} — Fantasy Hub
            </h1>
            <p className="text-[#a8b4ca] mt-1 text-[13px] leading-6">
              Official Auction Verse Cricket Scoring • Playing XI, Milestones, SR, Economy & Fielding Rules
            </p>
          </div>

          <button
            onClick={() => setCurrentTab('league-lobby')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-none bg-[#071a3a] hover:bg-[#0a1f45] text-[#f5f8ff] text-xs font-semibold border border-[#17305e] transition transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
          >
            <ChevronLeft className="w-4 h-4" />
            Back to League
          </button>
        </div>
      </div>

      {/* MESSAGES */}
      {successMsg && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold rounded-none flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold rounded-none flex items-center gap-2 animate-fadeIn">
          <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* SUB-TAB NAVIGATION */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none border-b border-[#17305e]">
        <button
          onClick={() => setActiveSubTab('MY_POINTS')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-none text-xs font-bold transition whitespace-nowrap ${
            activeSubTab === 'MY_POINTS'
              ? 'bg-[#29d39c] text-[#06253c] shadow-lg shadow-[#29d39c]/20'
              : 'bg-[#071a3a]/80 text-[#a8b4ca] hover:bg-[#071a3a] hover:text-white border border-[#17305e]/50'
          }`}
        >
          <Crown className="w-4 h-4" />
          My Squad & Points
        </button>

        <button
          onClick={() => setActiveSubTab('STANDINGS')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-none text-xs font-bold transition whitespace-nowrap ${
            activeSubTab === 'STANDINGS'
              ? 'bg-[#29d39c] text-[#06253c] shadow-lg shadow-[#29d39c]/20'
              : 'bg-[#071a3a]/80 text-[#a8b4ca] hover:bg-[#071a3a] hover:text-white border border-[#17305e]/50'
          }`}
        >
          <Trophy className="w-4 h-4" />
          League Standings
        </button>

        <button
          onClick={() => setActiveSubTab('RESULTS')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-none text-xs font-bold transition whitespace-nowrap ${
            activeSubTab === 'RESULTS'
              ? 'bg-[#29d39c] text-[#06253c] shadow-lg shadow-[#29d39c]/20'
              : 'bg-[#071a3a]/80 text-[#a8b4ca] hover:bg-[#071a3a] hover:text-white border border-[#17305e]/50'
          }`}
        >
          <Activity className="w-4 h-4" />
          Match Results ({matches.length})
        </button>

        {isCommissioner && (
          <button
            onClick={() => setActiveSubTab('COMMISSIONER')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-none text-xs font-bold transition whitespace-nowrap ${
              activeSubTab === 'COMMISSIONER'
                ? 'bg-[#29d39c] text-[#06253c] shadow-lg shadow-[#29d39c]/20'
                : 'bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 border border-amber-500/30'
            }`}
          >
            <Shield className="w-4 h-4 text-amber-400" />
            Commissioner Entry
          </button>
        )}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* SUB-TAB 1: MY SQUAD & POINTS */}
      {/* ------------------------------------------------------------------ */}
      {activeSubTab === 'MY_POINTS' && (
        <div className="space-y-6">
          {!myTeam ? (
            <div className="p-8 text-center bg-[#03122f]/60 border border-[#17305e] rounded-none">
              <Users className="w-12 h-12 text-[#8795b2] mx-auto mb-3" />
              <p className="font-bold text-[#a8b4ca] text-[13px] leading-6">You do not own a team in this league.</p>
              <p className="text-[#a8b4ca] mt-1 text-[13px] leading-6">Join or create a team to manage your Cricket squad.</p>
            </div>
          ) : (
            <>
              {/* LEADERSHIP SELECTION SECTION */}
              <div className="bg-[#03122f]/80 border border-amber-500/30 rounded-none p-4 sm:p-5 shadow-lg space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-[#17305e] pb-3">
                  <div>
                    <h2 className="text-[#2de1aa] flex items-center gap-2 av-card-title">
                      <Crown className="w-4 h-4 text-amber-400" />
                      Captain & Vice-Captain Leadership
                    </h2>
                    <p className="text-[#a8b4ca] mt-0.5 text-[13px] leading-6">
                      Captain receives <span className="text-amber-400 font-bold">2.0x</span> points. Vice-Captain receives <span className="text-amber-400 font-bold">1.5x</span> points.
                    </p>
                  </div>

                  <button
                    onClick={handleSaveLeadership}
                    disabled={isSavingLeadership}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-none bg-[#29d39c] hover:bg-[#36dcaa] text-[#06253c] font-bold text-xs shadow-md transition disabled:opacity-50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                  >
                    <Save className="w-4 h-4" />
                    {isSavingLeadership ? 'Saving...' : 'Save Leadership'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Captain Select */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-amber-400" />
                      Captain (2.0x Points)
                    </label>
                    <select
                      value={selectedCaptainId}
                      onChange={(e) => setSelectedCaptainId(e.target.value)}
                      className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-3 py-2 text-xs font-medium text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                    >
                      <option value="">-- Select Captain --</option>
                      {squadMembers.map((sm) => (
                        <option key={`cap_${sm.id}`} value={sm.player_id}>
                          {sm.player_name} ({sm.role || 'Player'})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Vice Captain Select */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 text-amber-400" />
                      Vice-Captain (1.5x Points)
                    </label>
                    <select
                      value={selectedViceCaptainId}
                      onChange={(e) => setSelectedViceCaptainId(e.target.value)}
                      className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-3 py-2 text-xs font-medium text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                    >
                      <option value="">-- Select Vice-Captain --</option>
                      {squadMembers.map((sm) => (
                        <option key={`vc_${sm.id}`} value={sm.player_id}>
                          {sm.player_name} ({sm.role || 'Player'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* SQUAD BREAKDOWN TABLE */}
              <div className="bg-[#03122f]/80 border border-[#17305e] rounded-none p-4 sm:p-5 shadow-lg space-y-4">
                <div className="flex items-center justify-between border-b border-[#17305e] pb-3">
                  <h3 className="text-[#f5f8ff] flex items-center gap-2 av-card-title">
                    <Users className="w-4 h-4 text-amber-400" />
                    My Roster ({squadMembers.length} Players)
                  </h3>
                  <span className="text-xs text-[#a8b4ca] font-semibold">
                    Auction Price is separate from Scoring
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#17305e] text-[#a8b4ca] font-bold normal-case tracking-normal">
                        <th className="py-2.5 px-3">Player</th>
                        <th className="py-2.5 px-3">Role</th>
                        <th className="py-2.5 px-3">Auction Price</th>
                        <th className="py-2.5 px-3">Matches</th>
                        <th className="py-2.5 px-3">Base Points</th>
                        <th className="py-2.5 px-3">Multiplier</th>
                        <th className="py-2.5 px-3 text-right">Total Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#17305e]/60 font-medium">
                      {squadMembers.map((sm) => {
                        const pStatData = playerStatsMap[sm.player_id] || { totalPoints: 0, matchCount: 0 };
                        const isCap = sm.player_id === selectedCaptainId || sm.leadership_role === 'CAPTAIN';
                        const isVc = sm.player_id === selectedViceCaptainId || sm.leadership_role === 'VICE_CAPTAIN';
                        const mult = isCap ? 2 : isVc ? 1.5 : 1;
                        const finalPts = Math.round(pStatData.totalPoints * mult * 10) / 10;

                        return (
                          <tr key={`squad_row_${sm.id}`} className="hover:bg-[#071a3a]/40 transition">
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#f5f8ff]">{sm.player_name}</span>
                                {isCap && (
                                  <span className="px-1.5 py-0.5 rounded-none text-[11px] font-bold bg-[#29d39c] text-[#06253c]">
                                    C (2x)
                                  </span>
                                )}
                                {isVc && (
                                  <span className="px-1.5 py-0.5 rounded-none text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                    VC (1.5x)
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-[#a8b4ca]">{sm.role || 'ALL_ROUNDER'}</td>
                            <td className="py-3 px-3 text-amber-300 font-bold">
                              ₹{sm.purchase_price ? sm.purchase_price.toLocaleString() : '0'} Cr
                            </td>
                            <td className="py-3 px-3 text-[#a8b4ca]">{pStatData.matchCount}</td>
                            <td className="py-3 px-3 text-[#f5f8ff] font-bold">{pStatData.totalPoints}</td>
                            <td className="py-3 px-3 text-[#a8b4ca] font-bold">{mult}x</td>
                            <td className="py-3 px-3 text-right text-emerald-400 font-bold text-sm">
                              {finalPts}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* SUB-TAB 2: LEAGUE STANDINGS */}
      {/* ------------------------------------------------------------------ */}
      {activeSubTab === 'STANDINGS' && (
        <div className="bg-[#03122f]/80 border border-[#17305e] rounded-none p-4 sm:p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-[#17305e] pb-3">
            <div>
              <h2 className="text-[#f5f8ff] flex items-center gap-2 av-card-title">
                <Trophy className="w-4 h-4 text-amber-400" />
                Cricket Fantasy Standings
              </h2>
              <p className="text-[#a8b4ca] mt-0.5 text-[13px] leading-6">
                Official leaderboard updated in real-time based on finalized player performance
              </p>
            </div>
            <button
              onClick={() => fetchCricketStandingsFromDb(leagueId).then(setStandings)}
              className="p-2 rounded-none bg-[#071a3a] hover:bg-[#0a1f45] text-[#a8b4ca] transition transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
              title="Refresh Standings"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#17305e] text-[#a8b4ca] font-bold normal-case tracking-normal">
                  <th className="py-2.5 px-3 text-center">Rank</th>
                  <th className="py-2.5 px-3">Team & Manager</th>
                  <th className="py-2.5 px-3">Captain</th>
                  <th className="py-2.5 px-3">Vice-Captain</th>
                  <th className="py-2.5 px-3 text-right">Total Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17305e]/60 font-medium">
                {standings.map((st, idx) => {
                  const rank = idx + 1;
                  const isTop3 = rank <= 3;
                  return (
                    <tr key={`st_row_${st.team_id}`} className="hover:bg-[#071a3a]/40 transition">
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                            rank === 1
                              ? 'bg-amber-400 text-[#06253c]'
                              : rank === 2
                              ? 'bg-slate-300 text-[#06253c]'
                              : rank === 3
                              ? 'bg-amber-700 text-white'
                              : 'bg-[#071a3a] text-[#a8b4ca]'
                          }`}
                        >
                          {rank}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#f5f8ff]">{st.team_name}</div>
                        <div className="text-[11px] text-[#a8b4ca]">@{st.manager_username}</div>
                      </td>
                      <td className="py-3 px-3 text-amber-300 font-semibold">
                        {st.captain_name ? `👑 ${st.captain_name}` : '—'}
                      </td>
                      <td className="py-3 px-3 text-amber-300/80 font-semibold">
                        {st.vice_captain_name ? `⭐ ${st.vice_captain_name}` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-sm text-emerald-400">
                        {st.total_fantasy_points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* SUB-TAB 3: MATCH RESULTS */}
      {/* ------------------------------------------------------------------ */}
      {activeSubTab === 'RESULTS' && (
        <div className="space-y-6">
          <div className="bg-[#03122f]/80 border border-[#17305e] rounded-none p-4 sm:p-5 shadow-lg space-y-4">
            <h2 className="text-[#f5f8ff] flex items-center gap-2 av-card-title">
              <Activity className="w-4 h-4 text-amber-400" />
              Match Fixtures & Recorded Performances
            </h2>

            {matches.length === 0 ? (
              <p className="text-[#a8b4ca] text-center py-6 text-[13px] leading-6">
                No matches have been recorded yet by the commissioner.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {matches.map((m) => {
                  const mStats = playerStats.filter((st) => st.match_id === m.id);
                  return (
                    <div
                      key={`match_card_${m.id}`}
                      className="bg-[#03122f]/60 border border-[#17305e] rounded-none p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-[#17305e]/80 pb-2">
                        <div>
                          <div className="text-xs font-bold text-amber-400">Match #{m.gameweek}</div>
                          <div className="text-xs font-bold text-[#f5f8ff]">{m.opponent}</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-none text-[11px] font-bold ${
                            m.is_finalized
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {m.is_finalized ? 'Finalized & Locked' : 'In Progress'}
                        </span>
                      </div>

                      <div className="text-xs text-[#a8b4ca]">
                        Recorded Players: <span className="font-bold text-[#f5f8ff]">{mStats.length}</span>
                      </div>

                      {mStats.length > 0 && (
                        <div className="space-y-1 max-h-48 overflow-y-auto pr-1 text-xs">
                          {mStats.map((st) => {
                            const pName = masterPlayers.find((p) => p.id === st.player_id)?.name || st.player_id;
                            return (
                              <div
                                key={`m_st_${st.id}`}
                                className="flex items-center justify-between py-1 px-2 rounded-none bg-[#03122f]/60 text-[11px]"
                              >
                                <span className="font-medium text-[#f5f8ff]">{pName}</span>
                                <span className="font-bold text-amber-400">
                                  {st.total_match_points} pts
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

      {/* ------------------------------------------------------------------ */}
      {/* SUB-TAB 4: COMMISSIONER MATCH ENTRY */}
      {/* ------------------------------------------------------------------ */}
      {activeSubTab === 'COMMISSIONER' && isCommissioner && (
        <div className="space-y-6">
          {/* CREATE MATCH MODAL / BUTTON */}
          <div className="bg-[#03122f]/80 border border-amber-500/30 rounded-none p-4 sm:p-5 shadow-lg flex items-center justify-between gap-4">
            <div>
              <h2 className="text-[#2de1aa] flex items-center gap-2 av-card-title">
                <Shield className="w-4 h-4 text-amber-400" />
                Commissioner Cricket Match Control
              </h2>
              <p className="text-[#a8b4ca] mt-0.5 text-[13px] leading-6">
                Create match fixtures, enter player performance stats, preview point calculations, and finalize results.
              </p>
            </div>

            <button
              onClick={() => setShowCreateMatchModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-none bg-[#29d39c] hover:bg-[#36dcaa] text-[#06253c] font-bold text-xs shadow transition whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
            >
              <Plus className="w-4 h-4" />
              New Match
            </button>
          </div>

          {/* CREATE MATCH MODAL OVERLAY */}
          {showCreateMatchModal && (
            <div className="fixed inset-0 z-50 bg-[#03122f]/80 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-[#03122f] border border-amber-500/30 rounded-none p-5 max-w-md w-full space-y-4 shadow-2xl">
                <h3 className="text-[#2de1aa] av-card-title">Create New Cricket Match Fixture</h3>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold text-[#a8b4ca] block mb-1">Match # / Gameweek</label>
                    <input
                      type="number"
                      min={1}
                      value={newGameweek}
                      onChange={(e) => setNewGameweek(parseInt(e.target.value) || 1)}
                      className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-3 py-2 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-[#a8b4ca] block mb-1">Match Description / Opponent</label>
                    <input
                      type="text"
                      placeholder="e.g., Match 1 vs Mumbai Champions"
                      value={newOpponent}
                      onChange={(e) => setNewOpponent(e.target.value)}
                      className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-3 py-2 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    onClick={() => setShowCreateMatchModal(false)}
                    className="px-3 py-1.5 rounded-none bg-[#071a3a] hover:bg-[#0a1f45] text-[#a8b4ca] text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleCreateMatch}
                    className="px-4 py-1.5 rounded-none bg-[#29d39c] hover:bg-[#36dcaa] text-[#06253c] text-xs font-bold shadow transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                  >
                    Create Fixture
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MATCH SELECTOR & FINALIZATION BAR */}
          <div className="bg-[#03122f]/80 border border-[#17305e] rounded-none p-4 sm:p-5 shadow-lg space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="text-xs font-bold text-[#a8b4ca] block mb-1">Select Active Match Fixture</label>
                <select
                  value={selectedMatchId}
                  onChange={(e) => setSelectedMatchId(e.target.value)}
                  className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-3 py-2 text-xs font-medium text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                >
                  <option value="">-- Select Match --</option>
                  {matches.map((m) => (
                    <option key={`opt_m_${m.id}`} value={m.id}>
                      Match #{m.gameweek}: {m.opponent} {m.is_finalized ? '(FINALIZED)' : '(In Progress)'}
                    </option>
                  ))}
                </select>
              </div>

              {activeMatch && (
                <div className="flex items-center justify-end gap-3">
                  <span
                    className={`px-3 py-1.5 rounded-none text-xs font-bold ${
                      activeMatch.is_finalized
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    Status: {activeMatch.is_finalized ? 'FINALIZED & LOCKED' : 'UNFINALIZED / EDITABLE'}
                  </span>

                  {!activeMatch.is_finalized && (
                    <button
                      onClick={handleFinalizeMatch}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-none bg-emerald-500 hover:bg-emerald-400 text-[#06253c] font-bold text-xs shadow transition transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Finalize Match
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* PLAYER STAT FORM & LIVE PREVIEW BREAKDOWN */}
          {selectedMatchId && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* FORM (2 COLS) */}
              <div className="lg:col-span-2 bg-[#03122f]/80 border border-[#17305e] rounded-none p-4 sm:p-5 shadow-lg space-y-5">
                <div className="flex items-center justify-between border-b border-[#17305e] pb-3">
                  <h3 className="text-[#f5f8ff] flex items-center gap-2 av-card-title">
                    <Edit3 className="w-4 h-4 text-amber-400" />
                    Enter Player Performance Stats
                  </h3>
                  {activeMatch?.is_finalized && (
                    <span className="text-xs text-rose-400 font-bold flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5" /> Match Finalized (Read Only)
                    </span>
                  )}
                </div>

                {/* SELECT PLAYER */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#a8b4ca]">Select Player</label>
                  <select
                    value={selectedPlayerIdForStat}
                    onChange={(e) => setSelectedPlayerIdForStat(e.target.value)}
                    disabled={activeMatch?.is_finalized}
                    className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-3 py-2 text-xs font-medium text-[#f5f8ff] focus:outline-none focus:border-amber-500 disabled:opacity-50 focus:border-[#29d39c]"
                  >
                    <option value="">-- Choose Player --</option>
                    {masterPlayers.map((p) => (
                      <option key={`mplayer_${p.id}`} value={p.id}>
                        {p.name} ({p.role || 'Player'}) — {p.team_org || 'Org'}
                      </option>
                    ))}
                  </select>
                </div>

                {/* STATS INPUT FIELDS */}
                <div className="space-y-4">
                  {/* PLAYING XI */}
                  <div className="p-3 bg-[#03122f]/60 rounded-none border border-[#17305e] flex items-center justify-between">
                    <label className="text-xs font-bold text-[#f5f8ff]">Playing XI (Named in Starting XI: +4 pts)</label>
                    <input
                      type="checkbox"
                      checked={statInput.starting_xi}
                      onChange={(e) => setStatInput((prev) => ({ ...prev, starting_xi: e.target.checked }))}
                      disabled={activeMatch?.is_finalized}
                      className="w-4 h-4 rounded-none text-amber-500 focus:ring-amber-500 bg-[#03122f] border-[#17305e] focus:border-[#29d39c]"
                    />
                  </div>

                  {/* BATTING STATS */}
                  <div className="p-3 bg-[#03122f]/60 rounded-none border border-[#17305e] space-y-3">
                    <h4 className="text-[#2de1aa] normal-case av-card-title">Batting Performance</h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Runs Scored</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.runs}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, runs: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Balls Faced</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.balls_faced}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, balls_faced: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Fours (Boundary Bonus)</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.fours}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, fours: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Sixes (Boundary Bonus)</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.sixes}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, sixes: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="chk_dismissed"
                          checked={statInput.dismissed}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, dismissed: e.target.checked }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-4 h-4 rounded-none text-amber-500 focus:ring-amber-500 bg-[#03122f] border-[#17305e] focus:border-[#29d39c]"
                        />
                        <label htmlFor="chk_dismissed" className="text-xs font-bold text-[#a8b4ca]">
                          Player was Dismissed
                        </label>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="chk_is_batter"
                          checked={statInput.is_batter ?? true}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, is_batter: e.target.checked }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-4 h-4 rounded-none text-amber-500 focus:ring-amber-500 bg-[#03122f] border-[#17305e] focus:border-[#29d39c]"
                        />
                        <label htmlFor="chk_is_batter" className="text-xs font-medium text-[#a8b4ca]">
                          Is Batter (Duck Penalty applies if 0 runs)
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* BOWLING STATS */}
                  <div className="p-3 bg-[#03122f]/60 rounded-none border border-[#17305e] space-y-3">
                    <h4 className="text-[#2de1aa] normal-case av-card-title">Bowling Performance</h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Balls Bowled</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.balls_bowled}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, balls_bowled: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Runs Conceded</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.runs_conceded}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, runs_conceded: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Dot Balls (+2 pts each)</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.dot_balls}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, dot_balls: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Wickets (Excl. Run Out)</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.wickets}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, wickets: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">LBW/Bowled Portion (+8 bonus)</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.lbw_bowled_wickets}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, lbw_bowled_wickets: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Maiden 5-Ball Sets (+12 pts)</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.maiden_5_ball_sets}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, maiden_5_ball_sets: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* FIELDING STATS */}
                  <div className="p-3 bg-[#03122f]/60 rounded-none border border-[#17305e] space-y-3">
                    <h4 className="text-[#2de1aa] normal-case av-card-title">Fielding Performance</h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Catches (+8 pts each)</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.catches}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, catches: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Direct Hit Run Outs (+10 pts)</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.direct_hit_runouts}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, direct_hit_runouts: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Shared Run Outs (+5 pts)</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.shared_runouts}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, shared_runouts: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#a8b4ca] block mb-1">Stumpings (+12 pts)</label>
                        <input
                          type="number"
                          min={0}
                          value={statInput.stumpings}
                          onChange={(e) => setStatInput((prev) => ({ ...prev, stumpings: parseInt(e.target.value) || 0 }))}
                          disabled={activeMatch?.is_finalized}
                          className="w-full bg-[#03122f] border border-[#17305e] rounded-none px-2.5 py-1.5 text-xs text-[#f5f8ff] focus:outline-none focus:border-amber-500 focus:border-[#29d39c]"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="checkbox"
                        id="chk_sub"
                        checked={statInput.is_substitute_fielder}
                        onChange={(e) => setStatInput((prev) => ({ ...prev, is_substitute_fielder: e.target.checked }))}
                        disabled={activeMatch?.is_finalized}
                        className="w-4 h-4 rounded-none text-amber-500 focus:ring-amber-500 bg-[#03122f] border-[#17305e] focus:border-[#29d39c]"
                      />
                      <label htmlFor="chk_sub" className="text-xs font-medium text-[#a8b4ca]">
                        Is Substitute Fielder (Substitute catches earn 0 pts)
                      </label>
                    </div>
                  </div>
                </div>

                {!activeMatch?.is_finalized && (
                  <button
                    onClick={handleSavePlayerStat}
                    className="w-full py-2.5 rounded-none bg-[#29d39c] hover:bg-[#36dcaa] text-[#06253c] font-bold text-xs shadow-lg transition flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
                  >
                    <Save className="w-4 h-4" />
                    Save Player Match Performance
                  </button>
                )}
              </div>

              {/* LIVE BREAKDOWN PREVIEW (1 COL) */}
              <div className="bg-[#03122f]/80 border border-amber-500/30 rounded-none p-4 sm:p-5 shadow-lg space-y-4 h-fit sticky top-4">
                <div className="border-b border-[#17305e] pb-3">
                  <h3 className="text-[#2de1aa] flex items-center gap-2 av-card-title">
                    <Zap className="w-4 h-4 text-amber-400" />
                    Live Point Breakdown Preview
                  </h3>
                  <p className="text-[#a8b4ca] mt-0.5 text-[13px] leading-6">
                    Real-time official Cricket points breakdown calculation
                  </p>
                </div>

                <div className="space-y-2 text-xs font-medium">
                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Playing XI</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.playing_xi_points}</span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Batting Runs</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.batting_run_points}</span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Boundaries (4s & 6s)</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.boundary_points}</span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Batting Milestone</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.batting_milestone_points}</span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Strike Rate Points</span>
                    <span className="font-bold text-[#f5f8ff]">
                      {livePreviewBreakdown.strike_rate_points >= 0 ? `+${livePreviewBreakdown.strike_rate_points}` : livePreviewBreakdown.strike_rate_points}
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Bowling Dot Balls</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.bowling_dot_ball_points}</span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Wickets (+30 pts each)</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.wicket_points}</span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">LBW / Bowled Bonus</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.lbw_bowled_points}</span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Maiden 5-Ball Sets</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.maiden_points}</span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Bowling Milestone</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.bowling_milestone_points}</span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Economy Rate Points</span>
                    <span className="font-bold text-[#f5f8ff]">
                      {livePreviewBreakdown.economy_rate_points >= 0 ? `+${livePreviewBreakdown.economy_rate_points}` : livePreviewBreakdown.economy_rate_points}
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Catches & 3+ Catch Bonus</span>
                    <span className="font-bold text-[#f5f8ff]">
                      +{livePreviewBreakdown.catch_points + livePreviewBreakdown.catch_bonus_points}
                    </span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Run Outs (Solo / Shared)</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.run_out_points}</span>
                  </div>

                  <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60">
                    <span className="text-[#a8b4ca]">Stumpings</span>
                    <span className="font-bold text-[#f5f8ff]">+{livePreviewBreakdown.stumping_points}</span>
                  </div>

                  {livePreviewBreakdown.duck_points !== 0 && (
                    <div className="flex items-center justify-between py-1 border-b border-[#17305e]/60 text-rose-400">
                      <span>Duck Penalty</span>
                      <span className="font-bold">{livePreviewBreakdown.duck_points}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-3 text-sm font-bold text-emerald-400 border-t-2 border-[#17305e]">
                    <span>TOTAL MATCH POINTS</span>
                    <span className="text-base">{livePreviewBreakdown.total_match_points}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
