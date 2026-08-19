import React, { useState, useEffect } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import {
  X,
  Key,
  Shield,
  Users,
  Trophy,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  DollarSign,
  UserPlus,
  Lock,
  Search,
} from 'lucide-react';
import {
  DbLeague,
  DbTeam,
  fetchLeagueByInviteCodeFromDb,
  fetchUserTeamInLeagueFromDb,
  fetchTeamsFromDb,
  createTeamInDb,
} from '../lib/db';

interface JoinLeagueModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: SupabaseUser | null;
  onOpenAuthModal: () => void;
  onSuccessJoined: (league: DbLeague, newTeam: DbTeam) => void;
  initialInviteCode?: string;
}

const PRESET_LOGOS = [
  {
    id: 'lion-gold',
    name: 'Royal Lions',
    url: 'https://images.unsplash.com/photo-1614027164847-1b28cfe1df60?w=150&auto=format&fit=crop&q=80',
    color: 'from-amber-500 to-yellow-600',
  },
  {
    id: 'panther-dark',
    name: 'Shadow Panthers',
    url: 'https://images.unsplash.com/photo-1534188753412-3e26d0d618d6?w=150&auto=format&fit=crop&q=80',
    color: 'from-purple-600 to-indigo-900',
  },
  {
    id: 'eagle-blue',
    name: 'Soaring Eagles',
    url: 'https://images.unsplash.com/photo-1611689342806-0863700ce1e4?w=150&auto=format&fit=crop&q=80',
    color: 'from-blue-500 to-cyan-600',
  },
  {
    id: 'dragon-red',
    name: 'Crimson Dragons',
    url: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?w=150&auto=format&fit=crop&q=80',
    color: 'from-red-500 to-orange-600',
  },
  {
    id: 'tiger-flame',
    name: 'Bengal Tigers',
    url: 'https://images.unsplash.com/photo-1561731216-c3a4d99437d5?w=150&auto=format&fit=crop&q=80',
    color: 'from-orange-500 to-amber-600',
  },
  {
    id: 'crown-amber',
    name: 'Golden Monarchs',
    url: 'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=150&auto=format&fit=crop&q=80',
    color: 'from-yellow-500 to-amber-700',
  },
];

export const JoinLeagueModal: React.FC<JoinLeagueModalProps> = ({
  isOpen,
  onClose,
  user,
  onOpenAuthModal,
  onSuccessJoined,
  initialInviteCode = '',
}) => {
  // Step 1: Verification, Step 2: Create Team
  const [step, setStep] = useState<1 | 2>(1);

  // Form Fields
  const [inviteCode, setInviteCode] = useState<string>(initialInviteCode);
  const [teamName, setTeamName] = useState<string>('');
  const [selectedLogo, setSelectedLogo] = useState<string>(PRESET_LOGOS[0].url);
  const [customLogoUrl, setCustomLogoUrl] = useState<string>('');
  const [useCustomLogo, setUseCustomLogo] = useState<boolean>(false);

  // Found League state
  const [foundLeague, setFoundLeague] = useState<DbLeague | null>(null);
  const [joinedTeamsCount, setJoinedTeamsCount] = useState<number>(0);
  const [existingUserTeam, setExistingUserTeam] = useState<DbTeam | null>(null);

  // Loading & Feedback
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setInviteCode(initialInviteCode);
      setTeamName('');
      setFoundLeague(null);
      setErrorMsg(null);
      setSuccessMsg(null);
      setExistingUserTeam(null);
    }
  }, [isOpen, initialInviteCode]);

  if (!isOpen) return null;

  // ------------------------------------------------------------------
  // STEP 1: LOOKUP & VALIDATE INVITE CODE
  // ------------------------------------------------------------------
  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = inviteCode.trim().toUpperCase();

    if (!cleanCode) {
      setErrorMsg('Please enter a 6-character invite code.');
      return;
    }

    if (!user) {
      setErrorMsg('You must be logged in to join a league.');
      return;
    }

    setIsSearching(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      console.log('[JoinLeagueModal] Verifying invite code:', cleanCode);
      
      // 1. Fetch League by Code
      const league = await fetchLeagueByInviteCodeFromDb(cleanCode);

      if (!league) {
        setErrorMsg(`Invalid invite code "${cleanCode}". Please check with your league commissioner.`);
        setIsSearching(false);
        return;
      }

      // 2. Fetch Joined Teams to check capacity
      const teamsInLeague = await fetchTeamsFromDb(league.id);
      const teamsCount = teamsInLeague.length;
      setJoinedTeamsCount(teamsCount);

      // 3. Check status
      if (league.status === 'COMPLETED') {
        setErrorMsg(`League "${league.name}" is completed. You cannot join finished leagues.`);
        setIsSearching(false);
        return;
      }

      // 4. Check capacity
      if (teamsCount >= league.max_teams) {
        setErrorMsg(`League "${league.name}" is full (${teamsCount}/${league.max_teams} teams).`);
        setIsSearching(false);
        return;
      }

      // 5. Check if user ALREADY has a team in this league
      const userTeam = await fetchUserTeamInLeagueFromDb(league.id, user.id);

      if (userTeam) {
        setExistingUserTeam(userTeam);
        setFoundLeague(league);
        setErrorMsg(`You already have a team ("${userTeam.team_name}") in this league! Redirecting to lobby...`);
        
        setTimeout(() => {
          onSuccessJoined(league, userTeam);
          onClose();
        }, 1800);
        setIsSearching(false);
        return;
      }

      // Valid league found & user eligible!
      setFoundLeague(league);
      setStep(2);
      // Auto suggest default team name
      setTeamName(`${user.email?.split('@')[0] || 'My'} XI`);
    } catch (err: any) {
      console.error('[JoinLeagueModal] Error verifying invite code:', err);
      setErrorMsg('Failed to verify invite code. Please check your network connection.');
    } finally {
      setIsSearching(false);
    }
  };

  // ------------------------------------------------------------------
  // STEP 2: CREATE TEAM IN DB
  // ------------------------------------------------------------------
  const handleCreateTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!foundLeague) {
      setErrorMsg('League session expired. Please verify code again.');
      setStep(1);
      return;
    }

    if (!user) {
      setErrorMsg('You must be logged in to create a team.');
      return;
    }

    const trimmedName = teamName.trim();
    if (!trimmedName) {
      setErrorMsg('Please enter a valid Team Name.');
      return;
    }

    if (trimmedName.length < 2 || trimmedName.length > 30) {
      setErrorMsg('Team name must be between 2 and 30 characters.');
      return;
    }

    const logoToUse = useCustomLogo && customLogoUrl.trim() ? customLogoUrl.trim() : selectedLogo;

    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      console.log('[JoinLeagueModal] Creating team in database:', {
        league_id: foundLeague.id,
        team_name: trimmedName,
        manager_id: user.id,
      });

      const newTeam = await createTeamInDb({
        league_id: foundLeague.id,
        team_name: trimmedName,
        team_logo_url: logoToUse,
      });

      if (newTeam) {
        setSuccessMsg(`Team "${newTeam.team_name}" successfully created! Welcome to ${foundLeague.name}!`);
        
        setTimeout(() => {
          onSuccessJoined(foundLeague, newTeam);
          onClose();
        }, 1200);
      } else {
        setErrorMsg('Failed to create team in database. Please try again.');
      }
    } catch (err: any) {
      console.error('[JoinLeagueModal] Error creating team:', err);
      setErrorMsg(err.message || 'An unexpected error occurred while creating your team.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl relative">
        {/* Top Header */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-100 leading-tight">Join Fantasy League</h2>
              <p className="text-[11px] text-slate-400">
                {step === 1 ? 'Enter your 6-character private invite code' : 'Set up your team profile'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div className="grid grid-cols-2 bg-slate-950 border-b border-slate-800 text-center text-xs font-bold">
          <div
            className={`py-2 flex items-center justify-center gap-1.5 border-r border-slate-800 transition-all ${
              step === 1 ? 'text-amber-400 bg-amber-500/10 border-b-2 border-b-amber-500' : 'text-slate-500'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-slate-800 text-[10px] flex items-center justify-center">1</span>
            <span>Verify Invite Code</span>
          </div>

          <div
            className={`py-2 flex items-center justify-center gap-1.5 transition-all ${
              step === 2 ? 'text-amber-400 bg-amber-500/10 border-b-2 border-b-amber-500' : 'text-slate-500'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-slate-800 text-[10px] flex items-center justify-center">2</span>
            <span>Create Team</span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Error Banner */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-extrabold block">Notice</span>
                <p className="text-red-200 leading-relaxed">{errorMsg}</p>
                {!user && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenAuthModal();
                    }}
                    className="mt-1.5 underline font-extrabold text-amber-400 hover:text-amber-300"
                  >
                    Click here to Sign In / Register
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Success Banner */}
          {successMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span className="font-bold">{successMsg}</span>
            </div>
          )}

          {/* STEP 1: VERIFY CODE FORM */}
          {step === 1 && (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-extrabold text-slate-200 block uppercase tracking-wider">
                  Invite Code <span className="text-amber-400">*</span>
                </label>
                <div className="relative">
                  <Key className="w-5 h-5 text-amber-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="e.g. VERSE2026"
                    className="w-full bg-slate-950 text-amber-300 font-mono tracking-widest text-lg font-black pl-11 pr-4 py-3 rounded-2xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 uppercase placeholder:text-slate-600 placeholder:font-sans placeholder:tracking-normal placeholder:text-sm"
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  Invite codes are 6-character private identifiers generated by league commissioners.
                </p>
              </div>

              {!user && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-300 flex items-center justify-between">
                  <span>Sign in required to create team</span>
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="px-3 py-1 bg-amber-500 text-slate-950 rounded-lg font-black hover:bg-amber-400 text-[11px]"
                  >
                    Sign In
                  </button>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs border border-slate-700 transition-colors min-h-[42px]"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSearching || !inviteCode.trim()}
                  className="flex-1 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black py-2.5 px-5 rounded-xl shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-50 transition-all text-xs flex items-center justify-center gap-2 min-h-[42px]"
                >
                  {isSearching ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                      <span>Verifying Code...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      <span>Find League & Proceed</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* STEP 2: CREATE TEAM FORM */}
          {step === 2 && foundLeague && (
            <form onSubmit={handleCreateTeamSubmit} className="space-y-4">
              {/* League Info Badge */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                    {foundLeague.sport}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">
                    Joined: <strong className="text-amber-400 font-extrabold">{joinedTeamsCount} / {foundLeague.max_teams}</strong> Teams
                  </span>
                </div>
                <h3 className="text-sm font-black text-slate-100">{foundLeague.name}</h3>
                <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400 pt-1 border-t border-slate-900">
                  <div>
                    Purse: <strong className="text-emerald-400 font-extrabold">${foundLeague.total_budget_per_team}M</strong>
                  </div>
                  <div>
                    Squad Limit: <strong className="text-slate-200 font-extrabold">{foundLeague.max_squad_size}</strong>
                  </div>
                  <div>
                    Mode: <strong className="text-amber-400 font-extrabold">{foundLeague.auction_mode}</strong>
                  </div>
                </div>
              </div>

              {/* Team Name Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-200 block">
                  Your Team Name <span className="text-amber-400">*</span>
                </label>
                <div className="relative">
                  <Shield className="w-4 h-4 text-amber-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    maxLength={30}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Royal Strikers XI"
                    className="w-full bg-slate-950 text-slate-100 font-extrabold text-sm pl-10 pr-4 py-3 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[44px]"
                  />
                </div>
              </div>

              {/* Preset Logo Selection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-slate-200 block">
                    Select Team Logo Preset
                  </label>
                  <button
                    type="button"
                    onClick={() => setUseCustomLogo(!useCustomLogo)}
                    className="text-[11px] font-bold text-amber-400 hover:underline"
                  >
                    {useCustomLogo ? 'Use Presets' : 'Custom Image URL'}
                  </button>
                </div>

                {!useCustomLogo ? (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {PRESET_LOGOS.map((logo) => {
                      const isSelected = selectedLogo === logo.url;
                      return (
                        <button
                          key={logo.id}
                          type="button"
                          onClick={() => setSelectedLogo(logo.url)}
                          className={`p-1.5 rounded-xl border transition-all flex flex-col items-center gap-1 cursor-pointer relative overflow-hidden ${
                            isSelected
                              ? 'bg-amber-500/10 border-amber-500 ring-2 ring-amber-500/30'
                              : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <img
                            src={logo.url}
                            alt={logo.name}
                            className="w-10 h-10 rounded-lg object-cover"
                          />
                          <span className="text-[9px] font-bold text-slate-300 truncate w-full text-center">
                            {logo.name.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <input
                    type="url"
                    value={customLogoUrl}
                    onChange={(e) => setCustomLogoUrl(e.target.value)}
                    placeholder="https://example.com/logo.png"
                    className="w-full bg-slate-950 text-slate-100 text-xs px-3 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                )}
              </div>

              {/* Submit Buttons */}
              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs border border-slate-700 transition-colors min-h-[42px]"
                >
                  Back
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting || !teamName.trim()}
                  className="flex-1 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black py-2.5 px-5 rounded-xl shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-50 transition-all text-xs flex items-center justify-center gap-2 min-h-[42px]"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-slate-950" />
                      <span>Creating Team...</span>
                    </>
                  ) : (
                    <>
                      <Shield className="w-4 h-4" />
                      <span>Create Team & Join Lobby</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
