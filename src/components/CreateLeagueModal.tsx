import React, { useState, useEffect } from 'react';
import { X, Trophy, RefreshCw, Check, Sparkles, Gavel, Users, ShieldAlert, Copy } from 'lucide-react';
import { League, SportType } from '../types';

interface CreateLeagueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateLeague: (newLeague: League) => Promise<void> | void;
  isLoggedIn?: boolean;
}

// Utility to generate a unique 6-character uppercase invite code
function generate6CharInviteCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export const CreateLeagueModal: React.FC<CreateLeagueModalProps> = ({
  isOpen,
  onClose,
  onCreateLeague,
  isLoggedIn = true,
}) => {
  const [leagueName, setLeagueName] = useState('');
  const [sport, setSport] = useState<SportType>('Cricket');
  const [numTeams, setNumTeams] = useState<number>(8);
  const [mode, setMode] = useState<'AUCTION' | 'DRAFT'>('AUCTION');
  const [auctionMode, setAuctionMode] = useState<'LIVE' | 'MANUAL'>('LIVE');
  const [footballScoringRuleset, setFootballScoringRuleset] = useState<'CLASSIC_FPL' | 'AUCTIONROOM_CUSTOM'>('CLASSIC_FPL');
  const [footballCompetitions, setFootballCompetitions] = useState<{ id: string; name: string; is_launch_available: boolean }[]>([]);
  const [selectedFootballCompetitionId, setSelectedFootballCompetitionId] = useState<string>('');
  const [tradesEnabled, setTradesEnabled] = useState<boolean>(true);
  const [inviteCode, setInviteCode] = useState<string>('');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  
  const [isFetchingCompetitions, setIsFetchingCompetitions] = useState(false);

  // Generate invite code on modal open
  useEffect(() => {
    async function loadCompetitions() {
      if (isOpen) {
        setIsFetchingCompetitions(true);
        try {
          const { fetchFootballCompetitionsFromDb } = await import('../lib/db');
          const comps = await fetchFootballCompetitionsFromDb();
          const filteredComps = comps
            .filter(comp => comp.name !== 'CONMEBOL Sudamericana')
            .map(comp => {
              if (comp.name === 'UEFA Champions League') {
                return { ...comp, is_launch_available: false };
              }
              return comp;
            });
          setFootballCompetitions(filteredComps);
        } catch (e) {
          console.error('Failed to load competitions', e);
        } finally {
          setIsFetchingCompetitions(false);
        }
      }
    }
    
    if (isOpen) {
      setInviteCode(generate6CharInviteCode());
      setSuccessMsg(null);
      setErrorMsg(null);
      setCopiedCode(false);
      setSelectedFootballCompetitionId('');
      loadCompetitions();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRegenerateCode = () => {
    setInviteCode(generate6CharInviteCode());
  };

  const handleCopyCode = () => {
    if (inviteCode) {
      navigator.clipboard.writeText(inviteCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leagueName.trim()) return;

    setIsSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    const newLeague: League = {
      id: `league-${Date.now()}`,
      name: leagueName.trim(),
      sport,
      inviteCode: inviteCode || generate6CharInviteCode(),
      status: 'UPCOMING',
      mode,
      auctionMode,
      totalBudgetPerTeam: 100,
      maxSquadSize: 15,
      minBidIncrement: 0.5,
      teamsCount: 0,
      maxTeams: numTeams,
      tradesEnabled,
      footballScoringRuleset: sport === 'Football' ? footballScoringRuleset : undefined,
      footballCompetitionId: sport === 'Football' ? selectedFootballCompetitionId : null,
      createdAt: new Date().toISOString().split('T')[0],
    };

    try {
      await onCreateLeague(newLeague);
      setSuccessMsg(`League "${newLeague.name}" created successfully! Invite code: ${newLeague.inviteCode}`);
      
      // Auto close & redirect after brief delay
      setTimeout(() => {
        setIsSubmitting(false);
        onClose();
      }, 1200);
    } catch (err: any) {
      console.error('Failed to create league:', err);
      setErrorMsg(err.message || 'Failed to create league in database.');
      setIsSubmitting(false);
    }
  };

  const sportsList: { id: SportType; label: string; icon: string }[] = [
    { id: 'Cricket', label: 'Cricket', icon: '🏏' },
    { id: 'Football', label: 'Football', icon: '⚽' },
    { id: 'BGMI', label: 'BGMI', icon: '🎮' },
    { id: 'Free Fire', label: 'Free Fire', icon: '🔥' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-t-3xl sm:rounded-2xl w-full max-w-lg p-5 sm:p-6 space-y-5 shadow-2xl relative max-h-[92vh] overflow-y-auto">
        {/* Mobile top pull bar */}
        <div className="w-12 h-1 bg-slate-700 rounded-full mx-auto sm:hidden mb-1" />

        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="space-y-1 pr-8">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold">
            <Trophy className="w-3.5 h-3.5" />
            <span>Auction Verse League Creator</span>
          </div>
          <h3 className="text-xl font-extrabold text-slate-100 tracking-tight">
            Create Custom League
          </h3>
          <p className="text-xs text-slate-400">Set up your private fantasy auction league for mobile play</p>
        </div>

        {/* Success Banner */}
        {successMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2.5 animate-in fade-in">
            <Check className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="font-semibold">{successMsg}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. League Name */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-200 flex items-center justify-between">
              <span>League Name <span className="text-amber-400">*</span></span>
              <span className="text-[10px] text-slate-400 font-normal">e.g. Champions Trophy 2026</span>
            </label>
            <input
              type="text"
              required
              placeholder="Enter league name..."
              value={leagueName}
              onChange={(e) => setLeagueName(e.target.value)}
              className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-medium min-h-[46px]"
            />
          </div>

          {/* 2. Sport Selection (Mobile Touch Grid) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-200 block">
              Sport Category <span className="text-amber-400">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {sportsList.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSport(item.id)}
                  className={`flex flex-col items-center justify-center p-3 rounded-xl border text-xs font-bold transition-all min-h-[56px] ${
                    sport === item.id
                      ? 'bg-amber-500/10 border-amber-500 text-amber-400 ring-2 ring-amber-500/30'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span className="text-lg mb-0.5">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Football Scoring System Selection */}
          {sport === 'Football' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-200 block">
                  Select Competition <span className="text-amber-400">*</span>
                </label>
                {isFetchingCompetitions ? (
                  <div className="text-xs text-slate-400">Loading competitions...</div>
                ) : (
                  <select
                    required
                    value={selectedFootballCompetitionId}
                    onChange={(e) => setSelectedFootballCompetitionId(e.target.value)}
                    className="w-full bg-slate-950 text-slate-100 px-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-medium min-h-[46px]"
                  >
                    <option value="">Select a competition...</option>
                    {footballCompetitions.map((comp) => (
                      <option key={comp.id} value={comp.id} disabled={!comp.is_launch_available}>
                        {comp.name} {!comp.is_launch_available ? '(Coming Soon)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-200 block">
                  Football Scoring System <span className="text-amber-400">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800 min-h-[56px] items-center">
                  <button
                    type="button"
                    onClick={() => setFootballScoringRuleset('CLASSIC_FPL')}
                    className={`py-2.5 px-3 rounded-lg text-sm font-bold transition-all ${
                      footballScoringRuleset === 'CLASSIC_FPL'
                        ? 'bg-amber-500 text-slate-950 shadow-md'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Classic FPL
                  </button>
                  <button
                    type="button"
                    onClick={() => setFootballScoringRuleset('AUCTIONROOM_CUSTOM')}
                    className={`py-2.5 px-3 rounded-lg text-sm font-bold transition-all ${
                      footballScoringRuleset === 'AUCTIONROOM_CUSTOM'
                        ? 'bg-amber-500 text-slate-950 shadow-md'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Fantasy Scoring System
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3. League Mode (Auction vs Draft) */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-200 block">
              League Mode <span className="text-amber-400">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800 min-h-[56px] items-center">
              <button
                type="button"
                onClick={() => setMode('AUCTION')}
                className={`py-2.5 px-3 rounded-lg text-sm font-bold transition-all ${
                  mode === 'AUCTION'
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Auction Mode
              </button>
              <button
                type="button"
                onClick={() => setMode('DRAFT')}
                className={`py-2.5 px-3 rounded-lg text-sm font-bold transition-all ${
                  mode === 'DRAFT'
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Snake Draft Mode
              </button>
            </div>
          </div>

          {/* 4. Number of Teams & Auction Mode Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Number of Teams */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-amber-400" />
                <span>Number of Teams</span>
              </label>
              <select
                value={numTeams}
                onChange={(e) => setNumTeams(Number(e.target.value))}
                className="w-full bg-slate-950 text-slate-100 px-3 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold min-h-[46px]"
              >
                {[2, 4, 6, 8, 10, 12, 16, 20].map((count) => (
                  <option key={count} value={count}>
                    {count} Teams
                  </option>
                ))}
              </select>
            </div>

            {/* Auction Variant (only visible if mode === AUCTION) */}
            {mode === 'AUCTION' && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Gavel className="w-3.5 h-3.5 text-amber-400" />
                  <span>Auction Type</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 min-h-[46px] items-center">
                  <button
                    type="button"
                    onClick={() => setAuctionMode('LIVE')}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition-all ${
                      auctionMode === 'LIVE'
                        ? 'bg-amber-500 text-slate-950 shadow-md'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Live
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuctionMode('MANUAL')}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition-all ${
                      auctionMode === 'MANUAL'
                        ? 'bg-amber-500 text-slate-950 shadow-md'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Manual
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Player Trading Setting */}
          <div className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-slate-200 block">Player Trading (Trades)</span>
              <p className="text-[10px] text-slate-400">Player-for-player trades (max 3/wk, 0 CR budget exchange).</p>
            </div>
            <button
              type="button"
              onClick={() => setTradesEnabled(!tradesEnabled)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                tradesEnabled ? 'bg-amber-500' : 'bg-slate-800'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-slate-950 shadow ring-0 transition duration-200 ease-in-out ${
                  tradesEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* 5. Unique 6-Character Invite Code Display */}
          <div className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300">Generated 6-Char Invite Code</span>
              <button
                type="button"
                onClick={handleRegenerateCode}
                className="text-amber-400 hover:text-amber-300 flex items-center gap-1 text-[11px] font-semibold transition-colors"
                title="Generate new code"
              >
                <RefreshCw className="w-3 h-3" />
                <span>New Code</span>
              </button>
            </div>
            
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-slate-900 px-4 py-2.5 rounded-lg border border-slate-800 font-mono text-base font-extrabold text-amber-400 tracking-widest text-center select-all">
                {inviteCode}
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors min-h-[42px]"
              >
                {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <p className="text-[10px] text-slate-400">Managers will enter this code to join your private auction room.</p>
          </div>

          {/* Submit Action Button */}
          <button
            type="submit"
            disabled={isSubmitting || !leagueName.trim() || (sport === 'Football' && !selectedFootballCompetitionId)}
            className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black py-3.5 px-4 rounded-xl shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all text-sm flex items-center justify-center gap-2 min-h-[48px]"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                <span>Saving League to Database...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Create League & Enter</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

