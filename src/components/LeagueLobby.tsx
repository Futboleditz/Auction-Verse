import React, { useState, useEffect, useCallback } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Trophy,
  Copy,
  Check,
  RefreshCw,
  Crown,
  Users,
  Shield,
  Gavel,
  Settings,
  Sparkles,
  AlertCircle,
  Share2,
  Calendar,
  X,
  Sliders,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { League, Team } from '../types';
import { Profile, supabase } from '../lib/supabase';
import {
  DbLeague,
  JoinedTeamWithManager,
  fetchLeagueByIdFromDb,
  fetchTeamsWithManagersFromDb,
  fetchProfileByIdFromDb,
  updateLeagueStatusInDb,
  updateLeagueSettingsInDb,
  updateTeamReadinessInDb,
} from '../lib/db';
import { AuctionSetupModal } from './AuctionSetupModal';

interface LeagueLobbyProps {
  activeLeague: League;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
  onUpdateLeagueInState?: (updated: League) => void;
}

export const LeagueLobby: React.FC<LeagueLobbyProps> = ({
  activeLeague,
  user,
  profile,
  setCurrentTab,
  onUpdateLeagueInState,
}) => {
  const [dbLeague, setDbLeague] = useState<DbLeague | null>(null);
  const [teams, setTeams] = useState<JoinedTeamWithManager[]>([]);
  const [commissionerName, setCommissionerName] = useState<string>('Commissioner');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState<boolean>(false);

  // Settings Modal state
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isSavingSettings, setIsSavingSettings] = useState<boolean>(false);
  const [settingsSuccess, setSettingsSuccess] = useState<boolean>(false);

  // Auction Setup Modal state
  const [isAuctionSetupOpen, setIsAuctionSetupOpen] = useState<boolean>(false);

  // Settings form fields
  const [editPurse, setEditPurse] = useState<number>(100);
  const [editMaxSquad, setEditMaxSquad] = useState<number>(15);
  const [editMaxTeams, setEditMaxTeams] = useState<number>(8);
  const [editAuctionMode, setEditAuctionMode] = useState<'LIVE' | 'MANUAL'>('LIVE');
  const [editMinIncrement, setEditMinIncrement] = useState<number>(0.5);

  const [isStartingAuction, setIsStartingAuction] = useState<boolean>(false);
  const [isTogglingReady, setIsTogglingReady] = useState<string | null>(null);

  // Fetch League Details and Joined Teams from Supabase
  const loadLobbyData = useCallback(async (showFullLoader = true) => {
    if (showFullLoader) {
      setIsLoading(true);
      setTeams([]);
    } else {
      setIsRefreshing(true);
    }
    setError(null);

    if (!activeLeague?.id) {
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    try {
      console.log('[LeagueLobby] Loading lobby data for league ID:', activeLeague.id);
      
      // 1. Fetch League Row from Supabase
      const fetchedLeague = await fetchLeagueByIdFromDb(activeLeague.id);
      if (fetchedLeague) {
        setDbLeague(fetchedLeague);
        setEditPurse(Number(fetchedLeague.total_budget_per_team) || 100);
        setEditMaxSquad(fetchedLeague.max_squad_size || 15);
        setEditMaxTeams(fetchedLeague.max_teams || 8);
        setEditAuctionMode(fetchedLeague.auction_mode || 'LIVE');
        setEditMinIncrement(Number(fetchedLeague.min_bid_increment) || 0.5);

        // Fetch commissioner name if commissioner_id exists
        if (fetchedLeague.commissioner_id) {
          if (user && fetchedLeague.commissioner_id === user.id) {
            setCommissionerName(profile?.username || user.email?.split('@')[0] || 'You (Commissioner)');
          } else {
            const commishName = await fetchProfileByIdFromDb(fetchedLeague.commissioner_id);
            setCommissionerName(commishName ? `@${commishName}` : `@commish_${fetchedLeague.commissioner_id.slice(0, 6)}`);
          }
        }
      } else {
        setCommissionerName(activeLeague?.commissionerId ? `Commish_${activeLeague.commissionerId.slice(0, 6)}` : 'League Admin');
      }

      // 2. Fetch Teams directly from Supabase
      const fetchedTeams = await fetchTeamsWithManagersFromDb(activeLeague.id);
      setTeams(fetchedTeams || []);
    } catch (err: any) {
      console.error('[LeagueLobby] Error loading lobby data:', err);
      setError('Failed to load league data. Please check your network connection.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [activeLeague?.id, activeLeague?.commissionerId, user, profile]);

  useEffect(() => {
    loadLobbyData(true);
  }, [loadLobbyData]);

  // Derived variables
  const currentStatus = dbLeague?.status || activeLeague.status || 'UPCOMING';
  const currentSport = dbLeague?.sport === 'FOOTBALL' ? 'Football' : dbLeague?.sport === 'BGMI' ? 'BGMI' : dbLeague?.sport === 'FREE_FIRE' ? 'Free Fire' : dbLeague?.sport || activeLeague.sport || 'Cricket';
  const inviteCode = dbLeague?.invite_code || activeLeague.inviteCode;
  const maxTeams = dbLeague?.max_teams || activeLeague.maxTeams || 8;
  const teamsJoinedCount = teams.length;

  // Pre-auction readiness metrics
  const readyCount = teams.filter((t) => Boolean(t.is_ready)).length;
  const notReadyCount = teamsJoinedCount - readyCount;
  const allParticipantsReady = teamsJoinedCount >= 2 && notReadyCount === 0;

  // Check if logged in user is commissioner
  const commissionerId = dbLeague?.commissioner_id || activeLeague.commissionerId;
  const isCommissioner = Boolean(user && commissionerId && commissionerId === user.id);

  // Toggle Team Readiness Handler (Only active logged-in participant for their own team)
  const handleToggleReadiness = async (team: JoinedTeamWithManager) => {
    if (!user) {
      setError('You must be logged in to update readiness.');
      return;
    }

    if (team.manager_id !== user.id) {
      setError('You can only update readiness for your own team.');
      return;
    }

    const newReadyState = !team.is_ready;
    setIsTogglingReady(team.id);
    setError(null);

    // Optimistic local update
    setTeams((prev) =>
      prev.map((t) => (t.id === team.id ? { ...t, is_ready: newReadyState } : t))
    );

    try {
      await updateTeamReadinessInDb(team.id, activeLeague.id, newReadyState);
      // Refetch complete team list from Supabase to ensure all participants stay strictly in sync
      await loadLobbyData(false);
    } catch (err: any) {
      console.error('[LeagueLobby] Error updating readiness:', err);
      await loadLobbyData(false);
      setError(err.message || 'Failed to update readiness status.');
    } finally {
      setIsTogglingReady(null);
    }
  };

  // Copy Invite Code
  const handleCopyInviteCode = () => {
    if (inviteCode) {
      navigator.clipboard.writeText(inviteCode);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  // Share Invite Code
  const handleShareInviteCode = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join my ${activeLeague.name} League on Auction Verse!`,
          text: `Use invite code "${inviteCode}" to join my fantasy sports auction league!`,
          url: window.location.href,
        });
      } catch (err) {
        console.log('Share canceled or failed');
      }
    } else {
      handleCopyInviteCode();
    }
  };

  // Start Auction Handler (Commissioner only)
  const handleStartAuction = async () => {
    setIsStartingAuction(true);
    try {
      console.log('[LeagueLobby] Commissioner starting live auction for league:', activeLeague.id);
      const success = await updateLeagueStatusInDb(activeLeague.id, 'LIVE_AUCTION');
      if (success) {
        if (dbLeague) {
          setDbLeague({ ...dbLeague, status: 'LIVE_AUCTION' });
        }
        if (onUpdateLeagueInState) {
          onUpdateLeagueInState({ ...activeLeague, status: 'LIVE_AUCTION' });
        }
      }
      // Redirect to Auction Room
      setCurrentTab('auction');
    } catch (err) {
      console.error('Failed to start auction:', err);
      alert('Failed to update auction status. Please try again.');
    } finally {
      setIsStartingAuction(false);
    }
  };

  // Save Settings Handler (Commissioner only)
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSettingsSuccess(false);

    try {
      const updatedData: Partial<DbLeague> = {
        total_budget_per_team: editPurse,
        max_squad_size: editMaxSquad,
        max_teams: editMaxTeams,
        auction_mode: editAuctionMode,
        min_bid_increment: editMinIncrement,
      };

      const success = await updateLeagueSettingsInDb(activeLeague.id, updatedData);
      if (success) {
        setSettingsSuccess(true);
        if (dbLeague) {
          setDbLeague({ ...dbLeague, ...updatedData });
        }
        if (onUpdateLeagueInState) {
          onUpdateLeagueInState({
            ...activeLeague,
            totalBudgetPerTeam: editPurse,
            maxSquadSize: editMaxSquad,
            maxTeams: editMaxTeams,
            auctionMode: editAuctionMode,
            minBidIncrement: editMinIncrement,
          });
        }
        setTimeout(() => {
          setSettingsSuccess(false);
          setIsSettingsOpen(false);
        }, 1200);
      }
    } catch (err) {
      console.error('Failed to save league settings:', err);
      alert('Error saving settings to Supabase.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  // Sport Icon Map
  const getSportBadge = (sportName: string) => {
    switch (sportName.toUpperCase()) {
      case 'FOOTBALL':
        return { icon: '⚽', label: 'Football', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' };
      case 'BGMI':
        return { icon: '🎮', label: 'BGMI Esports', color: 'bg-purple-500/10 text-purple-400 border-purple-500/30' };
      case 'FREE_FIRE':
      case 'FREE FIRE':
        return { icon: '🔥', label: 'Free Fire Esports', color: 'bg-orange-500/10 text-orange-400 border-orange-500/30' };
      default:
        return { icon: '🏏', label: 'Cricket', color: 'bg-amber-500/10 text-amber-400 border-amber-500/30' };
    }
  };

  const sportBadge = getSportBadge(currentSport);

  // Status Badge Helper
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'LIVE_AUCTION':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 font-extrabold text-xs uppercase tracking-wider animate-pulse">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            Live Auction
          </span>
        );
      case 'SEASON_ACTIVE':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-bold text-xs uppercase tracking-wider">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Season Active
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-400 font-bold text-xs uppercase tracking-wider">
            Completed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-400 font-bold text-xs uppercase tracking-wider">
            <Calendar className="w-3.5 h-3.5" />
            Upcoming
          </span>
        );
    }
  };

  // Loading Skeleton State
  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse max-w-5xl mx-auto">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="h-6 w-3/4 bg-slate-800 rounded-lg" />
          <div className="h-4 w-1/2 bg-slate-800/60 rounded" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 bg-slate-950 rounded-xl" />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-28 bg-slate-900/60 rounded-2xl border border-slate-800 p-4" />
          ))}
        </div>
      </div>
    );
  }

  // Error State
  if (error) {
    return (
      <div className="bg-slate-900 border border-red-500/30 rounded-2xl p-6 text-center space-y-4 max-w-lg mx-auto">
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto" />
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-slate-100">League Lobby Error</h3>
          <p className="text-xs text-slate-400">{error}</p>
        </div>
        <button
          onClick={() => loadLobbyData(true)}
          className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 mx-auto"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry Loading</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* ---------------------------------------------------------------- */}
      {/* 1. LEAGUE HEADER CARD (MOBILE OPTIMIZED)                          */}
      {/* ---------------------------------------------------------------- */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-2xl relative overflow-hidden">
        {/* Glowing Background Accent */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col gap-4">
          {/* Top Row: Sport Badge + Status + Refresh Button */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${sportBadge.color}`}>
                <span>{sportBadge.icon}</span>
                <span>{sportBadge.label}</span>
              </span>
              {getStatusBadge(currentStatus)}
            </div>

            {/* Refresh Button */}
            <button
              onClick={() => loadLobbyData(false)}
              disabled={isRefreshing}
              className="p-2.5 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700/60 transition-all flex items-center justify-center min-h-[44px] min-w-[44px]"
              title="Refresh League Data from Supabase"
              aria-label="Refresh League Lobby"
            >
              <RefreshCw className={`w-4 h-4 text-amber-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* League Title & Commissioner */}
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-100 tracking-tight flex items-center gap-2">
              <Trophy className="w-6 h-6 text-amber-400 shrink-0" />
              <span>{dbLeague?.name || activeLeague.name}</span>
            </h1>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                Commissioner: <strong className="text-slate-200 font-semibold">{commissionerName}</strong>
              </span>
            </div>
          </div>

          {/* Invite Code Bar */}
          <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                <Share2 className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
                  Invite Code to Join
                </span>
                <span className="font-mono text-base font-black text-amber-400 tracking-widest">
                  {inviteCode}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleCopyInviteCode}
                className="flex-1 sm:flex-none px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors border border-slate-700 min-h-[44px]"
              >
                {isCopied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-400">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-amber-400" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>

              <button
                onClick={handleShareInviteCode}
                className="px-3.5 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors border border-amber-500/30 min-h-[44px]"
                title="Share Invite"
              >
                <Share2 className="w-4 h-4" />
                <span className="hidden sm:inline">Share</span>
              </button>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-3 gap-2 bg-slate-950/60 p-3 rounded-xl text-center border border-slate-800/60">
            <div>
              <span className="text-[10px] text-slate-400 block font-medium">Joined Teams</span>
              <span className="font-extrabold text-amber-400 text-sm sm:text-base">
                {teamsJoinedCount} / {maxTeams}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block font-medium">Purse / Team</span>
              <span className="font-extrabold text-emerald-400 text-sm sm:text-base">
                ${dbLeague?.total_budget_per_team || activeLeague.totalBudgetPerTeam || 100}M
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 block font-medium">Max Squad</span>
              <span className="font-extrabold text-slate-200 text-sm sm:text-base">
                {dbLeague?.max_squad_size || activeLeague.maxSquadSize || 15} Players
              </span>
            </div>
          </div>

          {/* Commissioner Action Buttons */}
          {isCommissioner ? (
            <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row items-stretch gap-2.5">
              {currentStatus === 'SEASON_ACTIVE' || currentStatus === 'COMPLETED' ? (
                <>
                  <button
                    onClick={() => setCurrentTab('roster')}
                    className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 px-4 rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 text-sm min-h-[48px] cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-slate-950" />
                    <span>View My Roster</span>
                  </button>

                  <button
                    onClick={() => setCurrentTab('summary')}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold py-3 px-4 rounded-xl border border-slate-700 transition-all flex items-center justify-center gap-2 text-xs min-h-[48px] cursor-pointer"
                  >
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span>Auction Summary</span>
                  </button>
                </>
              ) : currentStatus === 'LIVE_AUCTION' ? (
                <button
                  onClick={() => setCurrentTab('auction')}
                  className="flex-1 bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-400 hover:to-amber-400 text-slate-950 font-black py-3 px-4 rounded-xl shadow-lg shadow-red-500/20 transition-all flex items-center justify-center gap-2 text-sm min-h-[48px] cursor-pointer"
                >
                  <Gavel className="w-4 h-4" />
                  <span>Enter Live Auction Room</span>
                </button>
              ) : activeLeague.mode === 'DRAFT' ? (
                <div className="flex-1 flex flex-col gap-2">
                  <button
                    onClick={() => setCurrentTab('draft')}
                    className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black py-3 px-4 rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 text-sm min-h-[48px] cursor-pointer"
                  >
                    <Sliders className="w-4 h-4 text-slate-950" />
                    <span>Enter Draft Room</span>
                  </button>
                </div>
              ) : (
                <div className="flex-1 flex flex-col gap-2">
                  <button
                    onClick={() => setIsAuctionSetupOpen(true)}
                    disabled={!allParticipantsReady}
                    className={`w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black py-3 px-4 rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 text-sm min-h-[48px] ${
                      !allParticipantsReady ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <Sliders className="w-4 h-4 text-slate-950" />
                    <span>Set Up & Start Auction</span>
                  </button>
                  {!allParticipantsReady && (
                    <span className="text-[11px] text-amber-400/90 font-medium text-center">
                      🔒 Start Auction disabled — Waiting for all participants to mark READY ({readyCount}/{teamsJoinedCount} Ready)
                    </span>
                  )}
                </div>
              )}
              <button
                onClick={() => setCurrentTab('settings')}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-3 px-4 rounded-xl border border-slate-700 transition-all flex items-center justify-center gap-2 text-xs min-h-[48px] cursor-pointer"
              >
                <Settings className="w-4 h-4 text-amber-400" />
                <span>League Settings</span>
              </button>
            </div>
          ) : (
            <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-400">
              {currentStatus === 'SEASON_ACTIVE' || currentStatus === 'COMPLETED' ? (
                <div className="w-full flex flex-col sm:flex-row items-stretch gap-2.5">
                  <button
                    onClick={() => setCurrentTab('roster')}
                    className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-3 px-4 rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 text-sm min-h-[48px] cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-slate-950" />
                    <span>View My Roster</span>
                  </button>

                  <button
                    onClick={() => setCurrentTab('summary')}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold py-3 px-4 rounded-xl border border-slate-700 transition-all flex items-center justify-center gap-2 text-xs min-h-[48px] cursor-pointer"
                  >
                    <Trophy className="w-4 h-4 text-amber-400" />
                    <span>Auction Summary</span>
                  </button>
                </div>
              ) : currentStatus === 'LIVE_AUCTION' ? (
                <button
                  onClick={() => setCurrentTab('auction')}
                  className="w-full bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-400 hover:to-amber-400 text-slate-950 font-black py-3 px-4 rounded-xl shadow-lg shadow-red-500/20 transition-all flex items-center justify-center gap-2 text-sm min-h-[48px] cursor-pointer"
                >
                  <Gavel className="w-4 h-4" />
                  <span>Enter Live Auction Room</span>
                </button>
              ) : activeLeague.mode === 'DRAFT' ? (
                <>
                  <span className="flex items-center gap-1.5 text-slate-300 font-medium">
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                    Only Commissioner ({commissionerName}) can start the draft.
                  </span>
                  <button
                    onClick={() => setCurrentTab('draft')}
                    className="text-amber-400 hover:underline font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <span>View Draft Room</span>
                    <Sliders className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <span className="flex items-center gap-1.5 text-slate-300 font-medium">
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                    Only Commissioner ({commissionerName}) can start the live auction or modify settings.
                  </span>
                  <button
                    onClick={() => setCurrentTab('auction')}
                    className="text-amber-400 hover:underline font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <span>View Auction Room</span>
                    <Gavel className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* 1.5. AUCTION READINESS SECTION (PRE-AUCTION LOBBY)                */}
      {/* ---------------------------------------------------------------- */}
      {currentStatus === 'UPCOMING' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <h2 className="text-base sm:text-lg font-black text-slate-100 tracking-wide uppercase">
                  Auction Readiness
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Participants must mark themselves READY before the commissioner can start the auction.
              </p>
            </div>

            {/* Ready / Not Ready Counters */}
            <div className="flex items-center gap-2.5 bg-slate-950 px-3.5 py-2 rounded-xl border border-slate-800 text-xs font-black shrink-0">
              <span className="text-emerald-400 flex items-center gap-1">
                <span>🟢</span>
                <span>{readyCount} / {teamsJoinedCount} READY</span>
              </span>
              <span className="text-slate-700">|</span>
              <span className="text-red-400 flex items-center gap-1">
                <span>🔴</span>
                <span>{notReadyCount} NOT READY</span>
              </span>
            </div>
          </div>

          {/* Participant Readiness List */}
          {teams.length === 0 ? (
            <p className="text-xs text-slate-500 italic">No participants have joined this league yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {teams.map((t) => {
                const isReady = Boolean(t.is_ready);
                const isMyTeam = Boolean(user && t.manager_id === user.id);
                const username = t.manager_username ? (t.manager_username.startsWith('@') ? t.manager_username : `@${t.manager_username}`) : '@manager';
                return (
                  <div
                    key={t.id}
                    className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-2 text-xs ${
                      isReady
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-red-500/10 border-red-500/20 text-red-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm shrink-0">{isReady ? '🟢' : '🔴'}</span>
                      <div className="truncate">
                        <span className="font-extrabold text-slate-200 block truncate">{username}</span>
                        <span className="text-[10px] text-slate-400 block truncate">{t.team_name}</span>
                      </div>
                    </div>

                    <button
                      onClick={async () => {
                        if (isMyTeam) {
                          try {
                            await updateTeamReadinessInDb(t.id, activeLeague.id, !isReady);
                            loadLobbyData(false);
                          } catch (err) {
                            setError('Couldn\'t update ready status, try again');
                            console.error('[Readiness Toggle Error]', err);
                          }
                        }
                      }}
                      className={`font-black text-[10px] uppercase px-2.5 py-1 rounded-lg shrink-0 border transition-all ${
                        isMyTeam ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                      } ${
                        isReady
                          ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                          : 'bg-red-500/20 text-red-400 border-red-500/30'
                      }`}
                    >
                      {isReady ? 'READY' : 'NOT READY'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Visual Confirmation / Warning Banner */}
          {allParticipantsReady ? (
            <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>All participants are ready. The auction can begin.</span>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-medium flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
              <span>
                {teams.length < 2
                  ? 'At least 2 participants are required to join and mark READY before starting.'
                  : `Waiting for ${notReadyCount} participant${notReadyCount > 1 ? 's' : ''} to mark READY.`}
              </span>
            </div>
          )}
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* 2. JOINED TEAMS SECTION                                           */}
      {/* ---------------------------------------------------------------- */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-extrabold text-slate-100">Joined Teams</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-amber-400 font-bold border border-slate-700">
              {teamsJoinedCount}
            </span>
          </div>

          <div className="text-xs text-slate-400">
            Max Capacity: <strong className="text-slate-200">{maxTeams} Teams</strong>
          </div>
        </div>

        {/* Empty State */}
        {teams.length === 0 ? (
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
            <Shield className="w-10 h-10 text-slate-600 mx-auto" />
            <h3 className="text-base font-bold text-slate-300">No Teams Joined Yet</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Share the invite code <strong className="text-amber-400 font-mono">{inviteCode}</strong> with managers to join your private league.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {teams.map((t, index) => {
              // Highlight logged in user's team (Requirement 8)
              const isMyTeam = Boolean(user && t.manager_id === user.id);

              return (
                <div
                  key={t.id || index}
                  className={`p-4 rounded-2xl border transition-all relative overflow-hidden flex flex-col justify-between ${
                    isMyTeam
                      ? 'bg-amber-500/10 border-amber-500/80 ring-2 ring-amber-500/30 shadow-xl shadow-amber-500/10'
                      : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {/* Highlight Ribbon for My Team */}
                  {isMyTeam && (
                    <div className="absolute top-0 right-0 bg-gradient-to-l from-amber-500 to-orange-500 text-slate-950 font-black text-[9px] uppercase px-3 py-1 rounded-bl-xl shadow-md flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      <span>YOUR TEAM</span>
                    </div>
                  )}

                  <div className="flex items-start gap-3.5">
                    {/* Team Logo / Avatar */}
                    <div className="w-12 h-12 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                      {t.team_logo_url ? (
                        <img
                          src={t.team_logo_url}
                          alt={t.team_name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-amber-500/20 to-orange-500/20 text-amber-400 font-black text-lg flex items-center justify-center">
                          {t.team_name ? t.team_name.slice(0, 2).toUpperCase() : 'TM'}
                        </div>
                      )}
                    </div>

                    {/* Team Info */}
                    <div className="space-y-1 flex-1 min-w-0">
                      <h3 className="font-extrabold text-slate-100 text-base truncate pr-16">
                        {t.team_name || 'Unnamed Team'}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate">
                        <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="truncate">
                          Manager: <strong className="text-amber-300 font-semibold">{t.manager_username || 'Manager'}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Team Purse Specs */}
                  <div className="grid grid-cols-2 gap-2 bg-slate-950/70 p-2.5 rounded-xl text-xs mt-3.5 border border-slate-800/60">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">Purse Remaining</span>
                      <span className="font-extrabold text-emerald-400">
                        ${Number(t.remaining_budget ?? t.budget ?? 100).toFixed(1)}M
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">Players Acquired</span>
                      <span className="font-bold text-slate-200">
                        {t.players_count || 0} / {dbLeague?.max_squad_size || activeLeague.maxSquadSize || 15}
                      </span>
                    </div>
                  </div>

                  {/* Readiness Status & Toggle Button */}
                  <div className="mt-3.5 pt-3 border-t border-slate-800/80 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-medium">Auction Readiness:</span>
                      {t.is_ready ? (
                        <span className="inline-flex items-center gap-1 font-black text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 rounded-full text-[11px]">
                          <span>🟢</span> READY
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-black text-amber-400 bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 rounded-full text-[11px]">
                          <span>🟡</span> NOT READY
                        </span>
                      )}
                    </div>

                    {/* READY Toggle Button - Only active logged in participant for their team */}
                    {isMyTeam && currentStatus === 'UPCOMING' && (
                      <button
                        onClick={() => handleToggleReadiness(t)}
                        disabled={isTogglingReady === t.id}
                        className={`w-full mt-1 py-2.5 px-4 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-1.5 shadow-md min-h-[44px] cursor-pointer ${
                          t.is_ready
                            ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/40 ring-1 ring-emerald-500/20'
                            : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-amber-500/20'
                        }`}
                      >
                        {isTogglingReady === t.id ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : t.is_ready ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-400" />
                            <span>READY ✓</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-slate-950" />
                            <span>READY</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* 3. LEAGUE SETTINGS MODAL (COMMISSIONER ONLY)                       */}
      {/* ---------------------------------------------------------------- */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-2xl w-full max-w-lg p-5 sm:p-6 space-y-5 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            {/* Mobile top pull bar */}
            <div className="w-12 h-1 bg-slate-700 rounded-full mx-auto sm:hidden mb-1" />

            <button
              onClick={() => setIsSettingsOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Close settings modal"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1 pr-8">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold">
                <Crown className="w-3.5 h-3.5" />
                <span>Commissioner Control Panel</span>
              </div>
              <h3 className="text-xl font-extrabold text-slate-100">League Settings</h3>
              <p className="text-xs text-slate-400">Update auction budgets, squad sizes, and league modes in Supabase</p>
            </div>

            {settingsSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                <Check className="w-5 h-5 text-emerald-400 shrink-0" />
                <span className="font-bold">League settings updated successfully in Supabase!</span>
              </div>
            )}

            <form onSubmit={handleSaveSettings} className="space-y-4">
              {/* Purse Budget */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-200">Purse Budget Per Team ($M)</label>
                <input
                  type="number"
                  min="10"
                  max="1000"
                  value={editPurse}
                  onChange={(e) => setEditPurse(Number(e.target.value))}
                  className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Max Squad Size */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-200">Max Squad Size</label>
                  <input
                    type="number"
                    min="5"
                    max="30"
                    value={editMaxSquad}
                    onChange={(e) => setEditMaxSquad(Number(e.target.value))}
                    className="w-full bg-slate-950 text-slate-100 px-3 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
                  />
                </div>

                {/* Max Teams */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-200">Max Teams Capacity</label>
                  <select
                    value={editMaxTeams}
                    onChange={(e) => setEditMaxTeams(Number(e.target.value))}
                    className="w-full bg-slate-950 text-slate-100 px-3 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
                  >
                    {[2, 4, 6, 8, 10, 12, 16, 20].map((num) => (
                      <option key={num} value={num}>
                        {num} Teams
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Auction Mode */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-200">Auction Mode</label>
                <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setEditAuctionMode('LIVE')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                      editAuctionMode === 'LIVE'
                        ? 'bg-amber-500 text-slate-950 shadow-md'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Live Auction Room
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditAuctionMode('MANUAL')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                      editAuctionMode === 'MANUAL'
                        ? 'bg-amber-500 text-slate-950 shadow-md'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Manual Entry Mode
                  </button>
                </div>
              </div>

              {/* Min Bid Increment */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-200">Min Bid Increment ($M)</label>
                <select
                  value={editMinIncrement}
                  onChange={(e) => setEditMinIncrement(Number(e.target.value))}
                  className="w-full bg-slate-950 text-slate-100 px-3 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
                >
                  <option value={0.1}>$0.1M Increment</option>
                  <option value={0.25}>$0.25M Increment</option>
                  <option value={0.5}>$0.5M Increment</option>
                  <option value={1.0}>$1.0M Increment</option>
                  <option value={2.0}>$2.0M Increment</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={isSavingSettings}
                className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black py-3.5 px-4 rounded-xl shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-50 transition-all text-sm flex items-center justify-center gap-2 min-h-[48px]"
              >
                {isSavingSettings ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                    <span>Saving Settings to Supabase...</span>
                  </>
                ) : (
                  <>
                    <Sliders className="w-4 h-4" />
                    <span>Save League Settings</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Auction Setup Modal */}
      {dbLeague && (
        <AuctionSetupModal
          league={dbLeague}
          user={user}
          profile={profile}
          isOpen={isAuctionSetupOpen}
          onClose={() => setIsAuctionSetupOpen(false)}
          onAuctionStarted={() => {
            setIsAuctionSetupOpen(false);
            if (dbLeague) {
              setDbLeague({ ...dbLeague, status: 'LIVE_AUCTION' });
            }
            if (onUpdateLeagueInState) {
              onUpdateLeagueInState({ ...activeLeague, status: 'LIVE_AUCTION' });
            }
            setCurrentTab('auction');
          }}
        />
      )}
    </div>
  );
};
