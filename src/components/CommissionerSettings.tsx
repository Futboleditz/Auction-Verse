import React, { useState, useEffect, useCallback } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  Crown,
  Shield,
  ShieldAlert,
  Save,
  RefreshCw,
  Check,
  AlertTriangle,
  ArrowLeft,
  Gavel,
  Users,
  DollarSign,
  Sliders,
  Sparkles,
  Lock,
  Trophy,
  Zap,
  Clock,
  RotateCcw,
  ArrowLeftRight,
} from 'lucide-react';
import { League } from '../types';
import { Profile } from '../lib/supabase';
import {
  DbLeague,
  fetchLeagueByIdFromDb,
  fetchTeamsFromDb,
  fetchProfileByIdFromDb,
  updateLeagueSettingsInDb,
} from '../lib/db';

interface CommissionerSettingsProps {
  activeLeague: League;
  user: SupabaseUser | null;
  profile: Profile | null;
  setCurrentTab: (tab: string) => void;
  onUpdateLeagueInState?: (updated: League) => void;
}

export const CommissionerSettings: React.FC<CommissionerSettingsProps> = ({
  activeLeague,
  user,
  profile,
  setCurrentTab,
  onUpdateLeagueInState,
}) => {
  const [dbLeague, setDbLeague] = useState<DbLeague | null>(null);
  const [commissionerName, setCommissionerName] = useState<string>('Commissioner');
  const [joinedTeamsCount, setJoinedTeamsCount] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form Fields State
  const [name, setName] = useState<string>('');
  const [maxTeams, setMaxTeams] = useState<number>(8);
  const [maxSquadSize, setMaxSquadSize] = useState<number>(15);
  const [totalBudgetPerTeam, setTotalBudgetPerTeam] = useState<number>(100);
  const [basePlayerPrice, setBasePlayerPrice] = useState<number>(1.0);
  const [minBidIncrement, setMinBidIncrement] = useState<number>(0.5);
  const [auctionMode, setAuctionMode] = useState<'LIVE' | 'MANUAL'>('LIVE');
  const [reauctionEnabled, setReauctionEnabled] = useState<boolean>(true);
  const [scoringRosterType, setScoringRosterType] = useState<'TOP_11' | 'ALL_PLAYERS'>('TOP_11');
  const [esportsActiveCount, setEsportsActiveCount] = useState<number>(5);
  const [waiverBudget, setWaiverBudget] = useState<number>(100);
  const [weeklyWaiverLimit, setWeeklyWaiverLimit] = useState<number>(4);
  const [waiverLockHours, setWaiverLockHours] = useState<number>(24);
  const [tradesEnabled, setTradesEnabled] = useState<boolean>(true);

  // Load League Data from Supabase
  const loadLeagueData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      console.log('[CommissionerSettings] Fetching settings for league ID:', activeLeague.id);
      
      // 1. Fetch League Row from Supabase
      const fetchedLeague = await fetchLeagueByIdFromDb(activeLeague.id);
      
      // 2. Fetch Joined Teams to check capacity validation
      const teams = await fetchTeamsFromDb(activeLeague.id);
      setJoinedTeamsCount(teams.length || 1);

      if (fetchedLeague) {
        setDbLeague(fetchedLeague);
        setName(fetchedLeague.name || activeLeague.name);
        setMaxTeams(fetchedLeague.max_teams || 8);
        setMaxSquadSize(fetchedLeague.max_squad_size || 15);
        setTotalBudgetPerTeam(Number(fetchedLeague.total_budget_per_team) || 100);
        setBasePlayerPrice(Number(fetchedLeague.base_player_price) || 1.0);
        setMinBidIncrement(Number(fetchedLeague.min_bid_increment) || 0.5);
        setAuctionMode(fetchedLeague.auction_mode || 'LIVE');
        setReauctionEnabled(fetchedLeague.reauction_enabled ?? true);
        setScoringRosterType(fetchedLeague.scoring_roster_type || 'TOP_11');
        setEsportsActiveCount(fetchedLeague.esports_active_count || 5);
        setWaiverBudget(Number(fetchedLeague.default_waiver_budget) || 100);
        setWeeklyWaiverLimit(fetchedLeague.weekly_waiver_limit ?? 4);
        setWaiverLockHours(fetchedLeague.waiver_lock_hours ?? 24);
        setTradesEnabled(fetchedLeague.trades_enabled ?? activeLeague.tradesEnabled ?? true);

        if (fetchedLeague.commissioner_id) {
          if (user && fetchedLeague.commissioner_id === user.id) {
            setCommissionerName(profile?.username || user.email?.split('@')[0] || 'You (Commissioner)');
          } else {
            const commishName = await fetchProfileByIdFromDb(fetchedLeague.commissioner_id);
            setCommissionerName(commishName ? `@${commishName}` : `@commish_${fetchedLeague.commissioner_id.slice(0, 6)}`);
          }
        }
      } else {
        // Fallback to activeLeague prop values
        setName(activeLeague.name);
        setMaxTeams(activeLeague.maxTeams || 8);
        setMaxSquadSize(activeLeague.maxSquadSize || 15);
        setTotalBudgetPerTeam(activeLeague.totalBudgetPerTeam || 100);
        setBasePlayerPrice(activeLeague.basePlayerPrice || 1.0);
        setMinBidIncrement(activeLeague.minBidIncrement || 0.5);
        setAuctionMode(activeLeague.auctionMode || 'LIVE');
        setReauctionEnabled(activeLeague.reauctionEnabled ?? true);
        setScoringRosterType(activeLeague.scoringRosterType || 'TOP_11');
        setEsportsActiveCount(activeLeague.esportsActiveCount || 5);
        setWaiverBudget(activeLeague.defaultWaiverBudget || 100);
        setWeeklyWaiverLimit(activeLeague.weeklyWaiverLimit ?? 4);
        setWaiverLockHours(activeLeague.waiverLockHours ?? 24);
        setTradesEnabled(activeLeague.tradesEnabled ?? true);
      }
    } catch (err: any) {
      console.error('[CommissionerSettings] Error loading league data:', err);
      setErrorMsg('Failed to load league settings from Supabase database.');
    } finally {
      setIsLoading(false);
    }
  }, [activeLeague, user, profile]);

  useEffect(() => {
    loadLeagueData();
  }, [loadLeagueData]);

  // Check if logged-in user is the commissioner
  const commissionerId = dbLeague?.commissioner_id || activeLeague.commissionerId;
  const isCommissioner = Boolean(user && commissionerId && commissionerId === user.id);

  // Validation Logic
  const validateForm = (): string | null => {
    if (!name.trim()) return 'League Name cannot be empty.';
    if (maxTeams < joinedTeamsCount) {
      return `Maximum teams (${maxTeams}) cannot be smaller than currently joined teams count (${joinedTeamsCount}).`;
    }
    if (maxTeams < 2 || maxTeams > 32) return 'Maximum teams must be between 2 and 32.';
    if (maxSquadSize < 5 || maxSquadSize > 50) return 'Maximum squad size must be between 5 and 50 players.';
    if (totalBudgetPerTeam <= 0) return 'Total Budget Per Team must be greater than $0M.';
    if (basePlayerPrice <= 0) return 'Base player price must be greater than $0M.';
    if (basePlayerPrice > totalBudgetPerTeam) return 'Base player price cannot exceed total team budget.';
    if (minBidIncrement <= 0) return 'Minimum bid increment must be greater than $0M.';
    if (esportsActiveCount < 1 || esportsActiveCount > maxSquadSize) {
      return 'Esports active player count must be between 1 and max squad size.';
    }
    if (waiverBudget < 0) return 'Waiver budget cannot be negative.';
    if (weeklyWaiverLimit < 0) return 'Weekly waiver limit cannot be negative.';
    if (waiverLockHours < 0) return 'Waiver lock duration cannot be negative.';
    return null;
  };

  // Handle Form Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCommissioner) {
      setErrorMsg('Unauthorized: Only the league commissioner can save changes.');
      return;
    }

    const valError = validateForm();
    if (valError) {
      setErrorMsg(valError);
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const settingsToUpdate: Partial<DbLeague> = {
      name: name.trim(),
      max_teams: maxTeams,
      max_squad_size: maxSquadSize,
      total_budget_per_team: totalBudgetPerTeam,
      base_player_price: basePlayerPrice,
      min_bid_increment: minBidIncrement,
      auction_mode: auctionMode,
      reauction_enabled: reauctionEnabled,
      scoring_roster_type: scoringRosterType,
      trades_enabled: tradesEnabled,
      esports_active_count: esportsActiveCount,
      default_waiver_budget: waiverBudget,
      weekly_waiver_limit: weeklyWaiverLimit,
      waiver_lock_hours: waiverLockHours,
    };

    try {
      console.log('[CommissionerSettings] Saving settings to Supabase public.leagues:', settingsToUpdate);
      const success = await updateLeagueSettingsInDb(activeLeague.id, settingsToUpdate);

      if (success) {
        setSuccessMsg('League settings successfully updated and saved to Supabase!');
        
        // Update local component state
        if (dbLeague) {
          setDbLeague({ ...dbLeague, ...settingsToUpdate });
        }

        // Notify parent state
        if (onUpdateLeagueInState) {
          onUpdateLeagueInState({
            ...activeLeague,
            name: name.trim(),
            maxTeams,
            maxSquadSize,
            totalBudgetPerTeam,
            basePlayerPrice,
            minBidIncrement,
            auctionMode,
            reauctionEnabled,
            scoringRosterType,
            tradesEnabled,
            esportsActiveCount,
            defaultWaiverBudget: waiverBudget,
            weeklyWaiverLimit,
            waiverLockHours,
          });
        }

        // Scroll to top to see success banner
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setErrorMsg('Failed to update league settings in Supabase. Please check database permissions.');
      }
    } catch (err: any) {
      console.error('[CommissionerSettings] Error updating settings:', err);
      setErrorMsg('An unexpected error occurred while saving to Supabase: ' + (err.message || ''));
    } finally {
      setIsSaving(false);
    }
  };

  // ------------------------------------------------------------------
  // UNAUTHORIZED ACCESS VIEW (REQUIREMENT 5)
  // ------------------------------------------------------------------
  if (!isLoading && !isCommissioner) {
    return (
      <div className="max-w-xl mx-auto py-8 px-4 space-y-6">
        <div className="bg-slate-900 border border-red-500/30 rounded-3xl p-6 text-center space-y-4 shadow-2xl relative overflow-hidden">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mx-auto shadow-inner">
            <Lock className="w-8 h-8" />
          </div>

          <div className="space-y-1.5 pr-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-bold uppercase tracking-wider">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Access Restricted</span>
            </div>
            <h2 className="text-xl font-black text-slate-100">Commissioner Only Page</h2>
            <p className="text-xs text-slate-400 leading-relaxed max-w-md mx-auto">
              Only the commissioner (<strong className="text-amber-400">{commissionerName}</strong>) of{' '}
              <span className="text-slate-200 font-bold">"{activeLeague.name}"</span> has administrative access to modify league settings.
            </p>
          </div>

          <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => setCurrentTab('lobby')}
              className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-xl shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 text-xs min-h-[46px] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to League Lobby</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // LOADING SKELETON
  // ------------------------------------------------------------------
  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto py-6 px-4 space-y-6 animate-pulse">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="h-6 w-1/3 bg-slate-800 rounded" />
          <div className="h-4 w-1/2 bg-slate-800/60 rounded" />
        </div>
        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-44 bg-slate-900/60 border border-slate-800 rounded-2xl p-4" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-6 px-3 sm:px-4 space-y-6 pb-24">
      {/* ---------------------------------------------------------------- */}
      {/* 1. HEADER BAR                                                    */}
      {/* ---------------------------------------------------------------- */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-2xl relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setCurrentTab('lobby')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Lobby</span>
            </button>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-bold">
              <Crown className="w-3.5 h-3.5" />
              <span>Commissioner Panel</span>
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-100 tracking-tight flex items-center gap-2 pt-1">
            <Sliders className="w-6 h-6 text-amber-400 shrink-0" />
            <span>League Settings & Rules</span>
          </h1>
          <p className="text-xs text-slate-400">
            Configure auction rules, roster limits, budgets, and waivers for <strong className="text-slate-200">{name}</strong>.
          </p>
        </div>

        <button
          onClick={loadLeagueData}
          className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition-colors shrink-0 flex items-center gap-2 text-xs font-semibold min-h-[44px]"
          title="Reload settings from Supabase"
        >
          <RefreshCw className="w-4 h-4 text-amber-400" />
          <span className="hidden sm:inline">Reload</span>
        </button>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* 2. FEEDBACK BANNERS                                               */}
      {/* ---------------------------------------------------------------- */}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-3 animate-in fade-in">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-extrabold text-sm block">Validation Error</span>
            <p className="text-red-200 leading-relaxed">{errorMsg}</p>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-3 animate-in fade-in">
          <Check className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="font-bold text-sm">{successMsg}</div>
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* 3. SETTINGS FORM                                                 */}
      {/* ---------------------------------------------------------------- */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* CARD 1: GENERAL LEAGUE INFO */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-extrabold text-slate-100">1. General League Information</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* League Name */}
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-bold text-slate-200 block">
                League Name <span className="text-amber-400">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. IPL Premier Auction League 2026"
                className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
              />
            </div>

            {/* Sport Category (Read only badge) */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">Sport Category</label>
              <div className="bg-slate-950 px-4 py-3 rounded-xl border border-slate-800/80 text-xs font-bold text-slate-300 flex items-center justify-between min-h-[46px]">
                <span>{dbLeague?.sport || activeLeague.sport}</span>
                <span className="text-[10px] text-slate-400 font-normal">(Fixed on creation)</span>
              </div>
            </div>

            {/* Invite Code */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">Invite Code</label>
              <div className="bg-slate-950 px-4 py-3 rounded-xl border border-slate-800/80 text-xs font-mono font-extrabold text-amber-400 tracking-widest flex items-center justify-between min-h-[46px]">
                <span>{dbLeague?.invite_code || activeLeague.inviteCode}</span>
                <span className="text-[10px] text-slate-400 font-mono font-normal">Private Code</span>
              </div>
            </div>
          </div>
        </div>

        {/* CARD 2: AUCTION & BIDDING RULES */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <Gavel className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-extrabold text-slate-100">2. Auction & Bidding Rules</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Auction Mode */}
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-bold text-slate-200 block">Auction Mode</label>
              <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setAuctionMode('LIVE')}
                  className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 min-h-[44px] ${
                    auctionMode === 'LIVE'
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Gavel className="w-4 h-4" />
                  <span>Live Auction Room</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAuctionMode('MANUAL')}
                  className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 min-h-[44px] ${
                    auctionMode === 'MANUAL'
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Sliders className="w-4 h-4" />
                  <span>Manual Entry Mode</span>
                </button>
              </div>
            </div>

            {/* Total Budget Per Team */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">
                Total Budget Per Team ($M)
              </label>
              <div className="relative">
                <DollarSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="1000"
                  required
                  value={totalBudgetPerTeam}
                  onChange={(e) => setTotalBudgetPerTeam(Number(e.target.value))}
                  className="w-full bg-slate-950 text-slate-100 pl-10 pr-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
                />
              </div>
            </div>

            {/* Base Player Price */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">
                Base Player Price ($M)
              </label>
              <div className="relative">
                <DollarSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="100"
                  required
                  value={basePlayerPrice}
                  onChange={(e) => setBasePlayerPrice(Number(e.target.value))}
                  className="w-full bg-slate-950 text-slate-100 pl-10 pr-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
                />
              </div>
            </div>

            {/* Minimum Bid Increment */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">
                Minimum Bid Increment ($M)
              </label>
              <select
                value={minBidIncrement}
                onChange={(e) => setMinBidIncrement(Number(e.target.value))}
                className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
              >
                <option value={0.1}>$0.10M</option>
                <option value={0.25}>$0.25M</option>
                <option value={0.5}>$0.50M</option>
                <option value={1.0}>$1.00M</option>
                <option value={2.0}>$2.00M</option>
                <option value={5.0}>$5.00M</option>
              </select>
            </div>

            {/* Reauction Enabled Toggle */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">Reauction Unsold Players</label>
              <button
                type="button"
                onClick={() => setReauctionEnabled(!reauctionEnabled)}
                className={`w-full px-4 py-3 rounded-xl border text-xs font-bold flex items-center justify-between transition-all min-h-[46px] ${
                  reauctionEnabled
                    ? 'bg-amber-500/10 border-amber-500/50 text-amber-400'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <span className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4" />
                  <span>Reauction Unsold Players</span>
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${reauctionEnabled ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'}`}>
                  {reauctionEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* CARD 3: SQUAD & TEAM CAPACITY */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <Users className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-extrabold text-slate-100">3. Squad & Team Capacity Limits</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Maximum Teams */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">
                Maximum Teams Capacity
              </label>
              <select
                value={maxTeams}
                onChange={(e) => setMaxTeams(Number(e.target.value))}
                className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
              >
                {[2, 4, 6, 8, 10, 12, 16, 20, 24, 32].map((num) => (
                  <option key={num} value={num}>
                    {num} Teams
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-400">Joined teams count: {joinedTeamsCount}</p>
            </div>

            {/* Maximum Squad Size */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">
                Max Squad Size (Roster)
              </label>
              <input
                type="number"
                min="5"
                max="50"
                required
                value={maxSquadSize}
                onChange={(e) => setMaxSquadSize(Number(e.target.value))}
                className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
              />
              <p className="text-[10px] text-slate-400">Players per manager team</p>
            </div>

            {/* Esports Active Player Count */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">
                Esports Active Players Count
              </label>
              <input
                type="number"
                min="1"
                max={maxSquadSize}
                required
                value={esportsActiveCount}
                onChange={(e) => setEsportsActiveCount(Number(e.target.value))}
                className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
              />
              <p className="text-[10px] text-slate-400">Active starting lineup for BGMI/FreeFire</p>
            </div>
          </div>
        </div>

        {/* CARD 4: ROSTER SCORING & WAIVERS */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <Zap className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-extrabold text-slate-100">4. Roster Scoring & Waiver Settings</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Scoring Roster Type */}
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-bold text-slate-200 block">Scoring Roster Type</label>
              <select
                value={scoringRosterType}
                onChange={(e) => setScoringRosterType(e.target.value as 'TOP_11' | 'ALL_PLAYERS')}
                className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
              >
                <option value="TOP_11">TOP_11 (Count Top Performers)</option>
                <option value="ALL_PLAYERS">ALL_PLAYERS (Count Full Squad Score)</option>
              </select>
            </div>

            {/* Waiver Budget */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">
                Default Waiver Budget ($)
              </label>
              <input
                type="number"
                min="0"
                max="1000"
                required
                value={waiverBudget}
                onChange={(e) => setWaiverBudget(Number(e.target.value))}
                className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
              />
            </div>

            {/* Weekly Waiver Limit */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 block">
                Weekly Waiver Add Limit
              </label>
              <input
                type="number"
                min="0"
                max="50"
                required
                value={weeklyWaiverLimit}
                onChange={(e) => setWeeklyWaiverLimit(Number(e.target.value))}
                className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
              />
            </div>

            {/* Waiver Lock Duration */}
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
              <label className="text-xs font-bold text-slate-200 block">
                Waiver Lock Duration (Hours)
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="number"
                  min="0"
                  max="168"
                  required
                  value={waiverLockHours}
                  onChange={(e) => setWaiverLockHours(Number(e.target.value))}
                  className="w-full bg-slate-950 text-slate-100 pl-10 pr-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
                />
              </div>
              <p className="text-[10px] text-slate-400">Hours dropped players remain locked before becoming free agents.</p>
            </div>
          </div>
        </div>

        {/* CARD 5: PLAYER TRADING & ROSTER EXCHANGE SETTINGS */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-5 h-5 text-amber-400" />
              <h2 className="text-base font-extrabold text-slate-100">5. Player Trading & Roster Exchange</h2>
            </div>
            <span className={`px-2.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${tradesEnabled ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-slate-800 text-slate-400 border border-slate-700'}`}>
              {tradesEnabled ? 'Trading Active' : 'Trading Disabled'}
            </span>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-950 border border-slate-800/80">
              <div className="space-y-1">
                <span className="text-sm font-bold text-slate-100 block">Enable Player Trading (Trades)</span>
                <p className="text-xs text-slate-400">
                  Allow franchise managers to propose and negotiate player-for-player trades during the season.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setTradesEnabled(!tradesEnabled)}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  tradesEnabled ? 'bg-amber-500' : 'bg-slate-800'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-slate-950 shadow ring-0 transition duration-200 ease-in-out ${
                    tradesEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* League Trade Rules Summary */}
            <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800/60 space-y-2.5">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block">Standard League Trade Rules:</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span><strong>Player-for-Player:</strong> Direct player swaps only</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span><strong>No Budget/CR:</strong> No cash or purse exchange</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span><strong>Weekly Limit:</strong> Max 3 trades per team per week</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span><strong>Offer Flow:</strong> Propose → Accept / Reject / Counter</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span><strong>No Forced Trades:</strong> Both managers must agree</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span><strong>No Trade Deadline:</strong> Open trading throughout season</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* STICKY BOTTOM SAVE ACTION BAR FOR MOBILE */}
        <div className="fixed bottom-0 left-0 right-0 p-3 sm:p-4 bg-slate-950/90 backdrop-blur-md border-t border-slate-800/80 z-40 flex items-center justify-center">
          <div className="max-w-4xl w-full flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCurrentTab('lobby')}
              className="px-4 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs border border-slate-700 min-h-[46px]"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 max-w-md bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black py-3.5 px-6 rounded-xl shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-50 transition-all text-sm flex items-center justify-center gap-2 min-h-[46px]"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                  <span>Saving to Supabase...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save League Settings</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
