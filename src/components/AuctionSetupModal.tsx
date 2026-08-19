import React, { useState, useEffect, useCallback } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Gavel,
  Shield,
  Users,
  Trophy,
  CheckCircle2,
  AlertCircle,
  X,
  Lock,
  Zap,
  Clock,
  Sparkles,
  Sliders,
  DollarSign,
  Info,
  Check,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { League } from '../types';
import { Profile } from '../lib/supabase';
import {
  DbLeague,
  JoinedTeamWithManager,
  fetchTeamsWithManagersFromDb,
  checkEligiblePlayerPoolFromDb,
  initializeAuctionSessionInDb,
} from '../lib/db';

interface AuctionSetupModalProps {
  league: League | DbLeague;
  user: SupabaseUser | null;
  profile: Profile | null;
  isOpen: boolean;
  onClose: () => void;
  onAuctionStarted: () => void;
}

export const AuctionSetupModal: React.FC<AuctionSetupModalProps> = ({
  league,
  user,
  profile,
  isOpen,
  onClose,
  onAuctionStarted,
}) => {
  if (!isOpen) return null;

  const leagueId = league.id;
  const commissionerId = (league as DbLeague).commissioner_id || (league as League).commissionerId;
  const isCommissioner = Boolean(user && commissionerId && commissionerId === user.id);

  const sportName = (league.sport || 'Cricket').toUpperCase();

  // Default Budget calculation per sport
  const getDefaultBudget = (s: string) => {
    if (s.includes('FOOTBALL')) return 110;
    if (s.includes('CRICKET')) return 110;
    if (s.includes('BGMI')) return 100;
    if (s.includes('FREE_FIRE') || s.includes('FREE FIRE')) return 100;
    return 100;
  };

  // Form states
  const [auctionMode, setAuctionMode] = useState<'LIVE' | 'MANUAL'>(
    ((league as DbLeague).auction_mode || (league as League).auctionMode || 'LIVE') as 'LIVE' | 'MANUAL'
  );
  const [budgetPerTeam, setBudgetPerTeam] = useState<number>(
    Number((league as DbLeague).total_budget_per_team || (league as League).totalBudgetPerTeam) || getDefaultBudget(sportName)
  );
  const [basePlayerPrice, setBasePlayerPrice] = useState<number>(
    Number((league as DbLeague).base_player_price || (league as League).basePlayerPrice) || 1.0
  );
  const [minBidIncrement, setMinBidIncrement] = useState<number>(
    Number((league as DbLeague).min_bid_increment || (league as League).minBidIncrement) || 1.0
  );
  const [maxSquadSize, setMaxSquadSize] = useState<number>(
    Number((league as DbLeague).max_squad_size || (league as League).maxSquadSize) || 12
  );
  const [reauctionEnabled, setReauctionEnabled] = useState<boolean>(
    (league as DbLeague).reauction_enabled !== undefined ? (league as DbLeague).reauction_enabled : true
  );

  // Validation & data states
  const [joinedTeams, setJoinedTeams] = useState<JoinedTeamWithManager[]>([]);
  const [playerPoolCount, setPlayerPoolCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Confirmation dialog state
  const [showConfirmDialog, setShowConfirmDialog] = useState<boolean>(false);

  // Load setup data & check validation requirements
  const loadSetupData = useCallback(async () => {
    setIsLoading(true);
    setServerError(null);
    try {
      if (leagueId) {
        // 1. Fetch Joined Teams
        const teams = await fetchTeamsWithManagersFromDb(leagueId);
        setJoinedTeams(teams);

        // 2. Fetch Player Pool count
        const competitionId = 'footballCompetitionId' in league 
          ? (league as League).footballCompetitionId 
          : (league as DbLeague).football_competition_id;
        const pCount = await checkEligiblePlayerPoolFromDb(league.sport, competitionId || undefined);
        setPlayerPoolCount(pCount);
      }
    } catch (err) {
      console.warn('Error loading auction setup validation data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [leagueId, league.sport]);

  useEffect(() => {
    if (isOpen) {
      loadSetupData();
    }
  }, [isOpen, loadSetupData]);

  // Validation Checks
  const teamCountValid = joinedTeams.length >= 2;
  const allTeamsHaveManagers = joinedTeams.length > 0 && joinedTeams.every((t) => Boolean(t.manager_id));
  const allTeamsHaveBudget = joinedTeams.length > 0 && joinedTeams.every((t) => Number(t.budget) > 0);
  const playerPoolValid = playerPoolCount > 0;
  const readyTeamsCount = joinedTeams.filter((t) => Boolean(t.is_ready)).length;
  const allTeamsReady = joinedTeams.length >= 2 && joinedTeams.every((t) => Boolean(t.is_ready));

  // Duplicate team check
  const teamNames = joinedTeams.map((t) => (t.team_name || '').trim().toLowerCase());
  const hasDuplicateTeams = new Set(teamNames).size !== teamNames.length;

  const configValid =
    budgetPerTeam > 0 &&
    basePlayerPrice > 0 &&
    minBidIncrement > 0 &&
    maxSquadSize > 0;

  const canStartAuction =
    isCommissioner &&
    teamCountValid &&
    allTeamsHaveManagers &&
    allTeamsHaveBudget &&
    playerPoolValid &&
    !hasDuplicateTeams &&
    configValid &&
    allTeamsReady;

  // Final Action Handler
  const handleConfirmStartAuction = async () => {
    if (!canStartAuction || isSubmitting) return;

    setIsSubmitting(true);
    setServerError(null);

    console.log('START AUCTION CONFIRM CLICK');
    console.log('Before database operation:', {
      leagueId,
      userId: user?.id,
      currentLeagueStatus: (league as DbLeague).status || (league as League).status,
    });

    try {
      const updatedSettings = {
        auction_mode: auctionMode,
        total_budget_per_team: budgetPerTeam,
        base_player_price: basePlayerPrice,
        min_bid_increment: minBidIncrement,
        max_squad_size: maxSquadSize,
        reauction_enabled: reauctionEnabled,
      };

      const result = await initializeAuctionSessionInDb(leagueId, updatedSettings);

      console.log('After initializeAuctionSessionInDb:', {
        success: result.success,
        auctionSessionId: result.session?.id,
        error: result.error,
      });

      if (result.success) {
        console.log('AUCTION ROOM NAVIGATION', {
          leagueId,
          auctionSessionId: result.session?.id,
        });
        setShowConfirmDialog(false);
        onAuctionStarted();
        onClose();
      } else {
        console.error('initializeAuctionSessionInDb returned error:', result.error);
        setServerError(result.error || 'Failed to start auction.');
        setShowConfirmDialog(false);
      }
    } catch (err: any) {
      console.error('Error starting auction:', {
        message: err.message,
        details: err.details,
        hint: err.hint,
        code: err.code,
      });
      setServerError(err.message || 'An unexpected error occurred.');
      setShowConfirmDialog(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Get Sport Squad Rules Text
  const getSportRosterText = (sport: string, maxSquadSize: number, footballScoringRuleset?: string) => {
    const s = sport.toUpperCase();
    const starting = 11;
    const bench = Math.max(0, maxSquadSize - starting);

    if (s.includes('FOOTBALL')) {
      const scoringText = footballScoringRuleset === 'AUCTIONROOM_CUSTOM'
        ? 'Auction Verse custom scoring rules apply.'
        : 'FPL-style scoring rules apply.';
      return {
        defaultSquad: `${starting} starting + ${bench} bench`,
        maxSquadRule: `Maximum squad size: ${maxSquadSize} (editable by commissioner)`,
        notes: scoringText,
      };
    }
    if (s.includes('CRICKET')) {
      return {
        defaultSquad: `${starting} playing + ${bench} bench`,
        maxSquadRule: `Maximum squad size: ${maxSquadSize} (editable by commissioner)`,
        notes: 'Single official Cricket scoring system applies.',
      };
    }
    if (s.includes('BGMI')) {
      return {
        defaultSquad: '5 active players',
        maxSquadRule: 'Up to 8 purchased players',
        notes: 'IGL is selected after the auction. BGMI esports scoring rules apply.',
      };
    }
    if (s.includes('FREE_FIRE') || s.includes('FREE FIRE')) {
      return {
        defaultSquad: '5 active players',
        maxSquadRule: 'Up to 8 purchased players',
        notes: 'IGL is selected after the auction. Free Fire esports scoring rules apply.',
      };
    }
    return {
      defaultSquad: `${starting} starting + ${bench} bench`,
      maxSquadRule: `Maximum squad size: ${maxSquadSize}`,
      notes: 'Standard scoring rules apply.',
    };
  };

  const footballScoringRuleset = 'footballScoringRuleset' in league 
    ? (league as League).footballScoringRuleset 
    : (league as DbLeague).football_scoring_ruleset;

  const sportRosterInfo = getSportRosterText(sportName, maxSquadSize, footballScoringRuleset || undefined);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-fadeIn">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 bg-slate-900/95 backdrop-blur-md px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 p-0.5 shadow-lg shadow-amber-500/20">
              <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                <Sliders className="w-5 h-5 text-amber-400" />
              </div>
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-100 tracking-tight">Commissioner Auction Setup</h2>
              <p className="text-xs text-slate-400">Configure parameters before starting live bidding</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Security Guard */}
        {!isCommissioner ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-400 mx-auto flex items-center justify-center border border-red-500/20">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-100">Access Restricted</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Only the designated league commissioner can access the Auction Setup controls and initiate the auction.
              </p>
            </div>
            <button
              onClick={onClose}
              className="bg-slate-800 text-slate-200 font-bold px-5 py-2.5 rounded-xl text-xs border border-slate-700 cursor-pointer"
            >
              Close Window
            </button>
          </div>
        ) : (
          <div className="p-6 space-y-6 overflow-y-auto flex-1 text-slate-100">
            {/* Server Error Message */}
            {serverError && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-bold block">Auction Setup Error</span>
                  <span>{serverError}</span>
                </div>
              </div>
            )}

            {/* 1. GENERAL AUCTION INFORMATION */}
            <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                <span className="text-xs font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5" />
                  General Information
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {joinedTeams.length} / {(league as DbLeague).max_teams || (league as League).maxTeams || 8} Teams
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 block text-[11px]">League Name</span>
                  <span className="font-bold text-slate-200 text-sm">{league.name}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Sport Category</span>
                  <span className="font-extrabold text-amber-300 text-sm">{sportName}</span>
                </div>
              </div>

              {/* Auction Mode Selection */}
              <div className="pt-2 border-t border-slate-800/60 space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Auction Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAuctionMode('LIVE')}
                    className={`p-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      auctionMode === 'LIVE'
                        ? 'bg-amber-500/15 border-amber-500/80 text-amber-300 ring-1 ring-amber-500/30'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Gavel className="w-4 h-4 text-amber-400" />
                    <span>Live Auction</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAuctionMode('MANUAL')}
                    className={`p-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      auctionMode === 'MANUAL'
                        ? 'bg-amber-500/15 border-amber-500/80 text-amber-300 ring-1 ring-amber-500/30'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Sliders className="w-4 h-4 text-amber-400" />
                    <span>Manual Auction</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 2. BUDGET SETTINGS (CR) */}
            <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800/80 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                <span className="text-xs font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5" />
                  Budget Settings (CR)
                </span>
                <span className="text-[10px] text-slate-400">Currencies in CR</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Budget Per Team */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 block">Budget Per Team (CR)</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={budgetPerTeam}
                      onChange={(e) => setBudgetPerTeam(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-extrabold text-emerald-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                    <span className="absolute right-3 top-2 text-[10px] font-bold text-slate-500">CR</span>
                  </div>
                </div>

                {/* Base Player Price */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 block">Base Price (CR)</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={basePlayerPrice}
                      onChange={(e) => setBasePlayerPrice(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-extrabold text-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                    <span className="absolute right-3 top-2 text-[10px] font-bold text-slate-500">CR</span>
                  </div>
                </div>

                {/* Min Bid Increment */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-300 block">Min Bid Increment (CR)</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={minBidIncrement}
                      onChange={(e) => setMinBidIncrement(Number(e.target.value))}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-extrabold text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                    <span className="absolute right-3 top-2 text-[10px] font-bold text-slate-500">CR</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. SQUAD SETTINGS */}
            <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                <span className="text-xs font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Squad & Roster Settings
                </span>
                <span className="text-[10px] text-slate-400">{sportName} Rules</span>
              </div>

              <div className="space-y-2 text-xs text-slate-300">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800/80 space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-200">Default Squad:</span>
                    <span className="text-amber-400 font-extrabold">{sportRosterInfo.defaultSquad}</span>
                  </div>
                  <div className="flex justify-between items-center text-[11px] text-slate-400">
                    <span>Roster Constraint:</span>
                    <span>{sportRosterInfo.maxSquadRule}</span>
                  </div>
                </div>

                <div className="space-y-1 pt-1">
                  <label className="text-[11px] font-bold text-slate-300 block">Maximum Squad Size</label>
                  <input
                    type="number"
                    min="5"
                    max="30"
                    value={maxSquadSize}
                    onChange={(e) => setMaxSquadSize(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs font-extrabold text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              </div>
            </div>

            {/* 4. UNSOLD PLAYER SETTINGS */}
            <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <span className="text-xs font-extrabold text-amber-400 uppercase tracking-wider block">
                    Re-auction Unsold Players
                  </span>
                  <p className="text-[11px] text-slate-400">
                    {reauctionEnabled
                      ? 'Unsold players can return to the auction later.'
                      : 'Once marked unsold, the player cannot automatically return.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setReauctionEnabled(!reauctionEnabled)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    reauctionEnabled ? 'bg-amber-500' : 'bg-slate-800'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-slate-950 shadow ring-0 transition duration-200 ease-in-out ${
                      reauctionEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* 5. SCORING SETTINGS (INFORMATIONAL TEXT) */}
            <div className="bg-slate-950/70 p-4 rounded-2xl border border-slate-800/80 space-y-2">
              <span className="text-xs font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" />
                Scoring System (Active)
              </span>
              <p className="text-xs text-slate-300 leading-relaxed bg-slate-900 p-3 rounded-xl border border-slate-800/80">
                {sportRosterInfo.notes}
              </p>
            </div>

            {/* 6. AUCTION START REQUIREMENTS & VALIDATION CHECKLIST */}
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
              <span className="text-xs font-extrabold text-slate-200 uppercase tracking-wider block border-b border-slate-800 pb-2">
                Auction Launch Readiness Checklist
              </span>

              {isLoading ? (
                <div className="text-xs text-slate-400 py-2 flex items-center gap-2">
                  <Clock className="w-4 h-4 animate-spin text-amber-400" />
                  <span>Validating league parameters...</span>
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  {/* Check 1: Teams count */}
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      {teamCountValid ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-400" />
                      )}
                      <span>Joined Franchises (At least 2 required)</span>
                    </span>
                    <span className={teamCountValid ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                      {joinedTeams.length} Teams
                    </span>
                  </div>

                  {/* Check 2: Player pool */}
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      {playerPoolValid ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-400" />
                      )}
                      <span>Player Pool in {sportName}</span>
                    </span>
                    <span className={playerPoolValid ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                      {playerPoolCount} Master Players
                    </span>
                  </div>

                  {/* Check 3: Valid Managers */}
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      {allTeamsHaveManagers ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-400" />
                      )}
                      <span>Valid Team Managers</span>
                    </span>
                    <span className={allTeamsHaveManagers ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                      {allTeamsHaveManagers ? 'Verified' : 'Missing Manager'}
                    </span>
                  </div>

                  {/* Check 4: No Duplicate Teams */}
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      {!hasDuplicateTeams ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-400" />
                      )}
                      <span>Unique Team Names</span>
                    </span>
                    <span className={!hasDuplicateTeams ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                      {!hasDuplicateTeams ? 'Verified' : 'Duplicates Found'}
                    </span>
                  </div>

                  {/* Check 5: Participant Readiness */}
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      {allTeamsReady ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-red-400" />
                      )}
                      <span>Participant Readiness Status</span>
                    </span>
                    <span className={allTeamsReady ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                      {allTeamsReady ? '🟢 All Ready' : `🔴 ${readyTeamsCount} / ${joinedTeams.length} Ready`}
                    </span>
                  </div>

                  {/* Warning Messages box if any check failed */}
                  {!canStartAuction && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-[11px] space-y-1 mt-2">
                      <span className="font-bold block flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Cannot Start Auction Yet:
                      </span>
                      <ul className="list-disc list-inside space-y-0.5 text-slate-300">
                        {!teamCountValid && <li>At least 2 teams are required to start the auction.</li>}
                        {!playerPoolValid && <li>No eligible players found for this sport.</li>}
                        {!allTeamsHaveManagers && <li>Every team must have a valid manager.</li>}
                        {!allTeamsHaveBudget && <li>Every team must have a valid budget.</li>}
                        {hasDuplicateTeams && <li>Duplicate team names exist in this league.</li>}
                        {!configValid && <li>Invalid budget or increment settings.</li>}
                        {!allTeamsReady && <li>All active participants must mark themselves READY before starting.</li>}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modal Footer / Action Bar */}
        {isCommissioner && (
          <div className="sticky bottom-0 z-10 bg-slate-900/95 backdrop-blur-md p-4 sm:p-6 border-t border-slate-800 flex items-center justify-between gap-3">
            <button
              onClick={onClose}
              className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs border border-slate-700 transition-colors cursor-pointer min-h-[44px]"
            >
              Cancel
            </button>

            <button
              onClick={() => setShowConfirmDialog(true)}
              disabled={!canStartAuction || isSubmitting}
              className="flex-1 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-50 text-slate-950 font-black py-3 px-6 rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer min-h-[44px]"
            >
              <Zap className="w-4 h-4 fill-current" />
              <span>Set Up & Start Auction</span>
            </button>
          </div>
        )}
      </div>

      {/* FINAL CONFIRMATION MODAL */}
      {showConfirmDialog && (
        <div className="fixed inset-0 z-60 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 max-w-md w-full rounded-3xl p-6 space-y-5 shadow-2xl animate-scaleIn">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-400 mx-auto flex items-center justify-center border border-amber-500/20">
              <Gavel className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="text-lg font-black text-slate-100">Start Auction?</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Once the auction starts, teams will be able to participate in live bidding.
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setShowConfirmDialog(false)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-3 rounded-xl text-xs border border-slate-700 cursor-pointer min-h-[44px]"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmStartAuction}
                disabled={isSubmitting}
                className="flex-1 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black py-3 rounded-xl text-xs shadow-lg shadow-amber-500/20 cursor-pointer min-h-[44px] flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <Clock className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>Start Auction</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
