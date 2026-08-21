import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, Gavel, RefreshCw, ShieldCheck, Sparkles, Trophy, Users, X } from 'lucide-react';
import { League, SportType } from '../types';

interface CreateLeagueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateLeague: (newLeague: League) => Promise<void> | void;
  isLoggedIn?: boolean;
  presetCompetition?: { id: string; name: string } | null;
}

function generate6CharInviteCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 6; i += 1) result += chars.charAt(Math.floor(Math.random() * chars.length));
  return result;
}

const sportsList: { id: SportType; label: string; icon: string }[] = [
  { id: 'Cricket', label: 'Cricket', icon: '🏏' },
  { id: 'Football', label: 'Football', icon: '⚽' },
  { id: 'BGMI', label: 'BGMI', icon: '🎮' },
  { id: 'Free Fire', label: 'Free Fire', icon: '🔥' },
];

export const CreateLeagueModal: React.FC<CreateLeagueModalProps> = ({
  isOpen,
  onClose,
  onCreateLeague,
  isLoggedIn = true,
  presetCompetition = null,
}) => {
  const [step, setStep] = useState(1);
  const [leagueName, setLeagueName] = useState('');
  const [sport, setSport] = useState<SportType>('Football');
  const [numTeams, setNumTeams] = useState(8);
  const [mode, setMode] = useState<'AUCTION' | 'DRAFT'>('AUCTION');
  const [auctionMode, setAuctionMode] = useState<'LIVE' | 'MANUAL'>('LIVE');
  const [footballScoringRuleset, setFootballScoringRuleset] = useState<'CLASSIC_FPL' | 'AUCTIONROOM_CUSTOM'>('CLASSIC_FPL');
  const [footballCompetitions, setFootballCompetitions] = useState<{ id: string; name: string; is_launch_available: boolean }[]>([]);
  const [selectedFootballCompetitionId, setSelectedFootballCompetitionId] = useState('');
  const [tradesEnabled, setTradesEnabled] = useState(true);
  const [waiversEnabled, setWaiversEnabled] = useState(true);
  const [inviteCode, setInviteCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isFetchingCompetitions, setIsFetchingCompetitions] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setLeagueName('');
    setMode('AUCTION');
    setAuctionMode('LIVE');
    setNumTeams(8);
    setTradesEnabled(true);
    setWaiversEnabled(true);
    setFootballScoringRuleset('CLASSIC_FPL');
    setInviteCode(generate6CharInviteCode());
    setSuccessMsg(null);
    setErrorMsg(null);
    setCopiedCode(false);

    if (presetCompetition) {
      setSport('Football');
      setSelectedFootballCompetitionId(presetCompetition.id);
    } else {
      setSport('Football');
      setSelectedFootballCompetitionId('');
    }

    const loadCompetitions = async () => {
      setIsFetchingCompetitions(true);
      try {
        const { fetchFootballCompetitionsFromDb } = await import('../lib/db');
        const comps = await fetchFootballCompetitionsFromDb();
        setFootballCompetitions(
          comps
            .filter((comp) => comp.name !== 'CONMEBOL Sudamericana')
            .map((comp) => (comp.name === 'UEFA Champions League' ? { ...comp, is_launch_available: false } : comp)),
        );
      } catch (e) {
        console.error('Failed to load competitions', e);
      } finally {
        setIsFetchingCompetitions(false);
      }
    };
    loadCompetitions();
  }, [isOpen, presetCompetition?.id]);

  const selectedCompetitionName = useMemo(() => {
    if (presetCompetition?.id === selectedFootballCompetitionId) return presetCompetition.name;
    return footballCompetitions.find((c) => c.id === selectedFootballCompetitionId)?.name || 'Not selected';
  }, [footballCompetitions, presetCompetition, selectedFootballCompetitionId]);

  if (!isOpen) return null;

  const canContinueStep1 = leagueName.trim().length > 0 && (sport !== 'Football' || !!selectedFootballCompetitionId);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleSubmit = async () => {
    if (!canContinueStep1) return;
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
      waiversEnabled,
      footballScoringRuleset: sport === 'Football' ? footballScoringRuleset : undefined,
      footballCompetitionId: sport === 'Football' ? selectedFootballCompetitionId : null,
      createdAt: new Date().toISOString().split('T')[0],
    };

    try {
      await onCreateLeague(newLeague);
      setSuccessMsg(`League created. Invite code: ${newLeague.inviteCode}`);
      setTimeout(() => {
        setIsSubmitting(false);
        onClose();
      }, 900);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create league.');
      setIsSubmitting(false);
    }
  };

  const steps = [
    ['1', 'Basics', 'Name, tournament and mode'],
    ['2', 'League Rules', 'Teams, scoring and controls'],
    ['3', 'Review', 'Check everything before creating'],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="relative flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden border border-[var(--border)] bg-[#0b0e12] sm:max-h-[90vh] sm:rounded-2xl">
        <div className="border-b border-[var(--border)] px-5 py-5 sm:px-7">
          <button onClick={onClose} className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-white/5 hover:text-white" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
          <div className="pr-12">
            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--accent)]">Create League</div>
            <h2 className="mt-1 text-2xl font-black tracking-[-0.03em] text-white sm:text-3xl">Set up your league in 3 simple steps</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">Each step explains exactly what the setting does, so you can create the right league without guessing.</p>
          </div>
        </div>

        <div className="grid border-b border-[var(--border)] bg-[#0d1117] sm:grid-cols-3">
          {steps.map(([number, title, description], index) => {
            const active = step === index + 1;
            const complete = step > index + 1;
            return (
              <div key={number} className={`flex gap-3 border-b border-[var(--border)] px-5 py-4 sm:border-b-0 sm:border-r ${active ? 'bg-white/[0.03]' : ''}`}>
                <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border text-xs font-black ${complete ? 'border-emerald-500 bg-emerald-500 text-black' : active ? 'border-[var(--accent)] bg-[var(--accent)] text-black' : 'border-[var(--border)] text-[var(--text-muted)]'}`}>
                  {complete ? <Check className="h-4 w-4" /> : number}
                </div>
                <div>
                  <div className={`text-xs font-black ${active || complete ? 'text-white' : 'text-[var(--text-muted)]'}`}>{title}</div>
                  <div className="mt-0.5 text-[10px] leading-4 text-[var(--text-muted)]">{description}</div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          {successMsg && <div className="mb-4 border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{successMsg}</div>}
          {errorMsg && <div className="mb-4 border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{errorMsg}</div>}

          {step === 1 && (
            <div className="grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
              <section className="space-y-5 border border-[var(--border)] bg-[var(--main-surface)] p-5">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">League identity</div>
                  <h3 className="mt-1 text-xl font-black text-white">Name your league</h3>
                  <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">This is what every manager will see when they join.</p>
                </div>
                <input value={leagueName} onChange={(e) => setLeagueName(e.target.value)} placeholder="e.g. Weekend Warriors" className="min-h-[50px] w-full border border-[var(--border)] bg-[#080b10] px-4 text-sm font-bold text-white outline-none focus:border-[var(--accent)]" />

                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Competition</div>
                  {presetCompetition ? (
                    <div className="mt-2 flex items-center gap-3 border border-emerald-500/20 bg-emerald-500/[0.06] p-4">
                      <Trophy className="h-5 w-5 text-emerald-400" />
                      <div><div className="text-sm font-black text-white">{presetCompetition.name}</div><div className="text-[10px] text-[var(--text-muted)]">Selected from the tournament page</div></div>
                    </div>
                  ) : (
                    <div className="mt-2 space-y-3">
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {sportsList.map((item) => (
                          <button key={item.id} type="button" onClick={() => { setSport(item.id); if (item.id !== 'Football') setSelectedFootballCompetitionId(''); }} className={`min-h-[70px] border p-3 text-center text-xs font-black ${sport === item.id ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-white' : 'border-[var(--border)] bg-[#080b10] text-[var(--text-secondary)]'}`}>
                            <span className="mb-1 block text-xl">{item.icon}</span>{item.label}
                          </button>
                        ))}
                      </div>
                      {sport === 'Football' && (isFetchingCompetitions ? <div className="text-xs text-[var(--text-muted)]">Loading competitions...</div> : <select value={selectedFootballCompetitionId} onChange={(e) => setSelectedFootballCompetitionId(e.target.value)} className="min-h-[50px] w-full border border-[var(--border)] bg-[#080b10] px-4 text-sm font-bold text-white outline-none"><option value="">Choose competition</option>{footballCompetitions.map((comp) => <option key={comp.id} value={comp.id} disabled={!comp.is_launch_available}>{comp.name}{!comp.is_launch_available ? ' — Coming Soon' : ''}</option>)}</select>)}
                    </div>
                  )}
                </div>
              </section>

              <section className="space-y-4 border border-[var(--border)] bg-[var(--main-surface)] p-5">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">How squads are built</div>
                  <h3 className="mt-1 text-xl font-black text-white">Choose league mode</h3>
                </div>
                <button type="button" onClick={() => setMode('AUCTION')} className={`w-full border p-4 text-left ${mode === 'AUCTION' ? 'border-[var(--accent)] bg-[var(--accent)]/[0.07]' : 'border-[var(--border)] bg-[#080b10]'}`}>
                  <div className="flex items-start gap-3"><Gavel className={`mt-0.5 h-5 w-5 ${mode === 'AUCTION' ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`} /><div><div className="text-sm font-black text-white">Auction</div><div className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Managers bid against each other using a fixed budget. Best for live competitive sessions.</div></div></div>
                </button>
                <button type="button" onClick={() => setMode('DRAFT')} className={`w-full border p-4 text-left ${mode === 'DRAFT' ? 'border-[var(--accent)] bg-[var(--accent)]/[0.07]' : 'border-[var(--border)] bg-[#080b10]'}`}>
                  <div className="flex items-start gap-3"><Users className={`mt-0.5 h-5 w-5 ${mode === 'DRAFT' ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`} /><div><div className="text-sm font-black text-white">Snake Draft</div><div className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Managers pick one player at a time in rotating order. No bidding required.</div></div></div>
                </button>
              </section>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-5 lg:grid-cols-2">
              <section className="space-y-5 border border-[var(--border)] bg-[var(--main-surface)] p-5">
                <div><div className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">League size</div><h3 className="mt-1 text-xl font-black text-white">How many managers?</h3><p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">This controls how many teams can join the league.</p></div>
                <select value={numTeams} onChange={(e) => setNumTeams(Number(e.target.value))} className="min-h-[50px] w-full border border-[var(--border)] bg-[#080b10] px-4 text-sm font-bold text-white outline-none">{[2,4,6,8,10,12,16,20].map((count) => <option key={count} value={count}>{count} Teams</option>)}</select>

                {mode === 'AUCTION' && <div><div className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--text-muted)]">Auction control</div><div className="mt-2 grid grid-cols-2 gap-2"><button type="button" onClick={() => setAuctionMode('LIVE')} className={`border p-4 text-left ${auctionMode === 'LIVE' ? 'border-[var(--accent)] bg-[var(--accent)]/[0.07]' : 'border-[var(--border)] bg-[#080b10]'}`}><div className="text-sm font-black text-white">Live</div><div className="mt-1 text-[10px] leading-4 text-[var(--text-muted)]">Timer, real-time bids and automatic flow.</div></button><button type="button" onClick={() => setAuctionMode('MANUAL')} className={`border p-4 text-left ${auctionMode === 'MANUAL' ? 'border-[var(--accent)] bg-[var(--accent)]/[0.07]' : 'border-[var(--border)] bg-[#080b10]'}`}><div className="text-sm font-black text-white">Manual</div><div className="mt-1 text-[10px] leading-4 text-[var(--text-muted)]">Commissioner controls the auction pace.</div></button></div></div>}
              </section>

              <section className="space-y-5 border border-[var(--border)] bg-[var(--main-surface)] p-5">
                {sport === 'Football' && <div><div className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Scoring</div><h3 className="mt-1 text-xl font-black text-white">Choose points system</h3><p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">You can use classic FPL scoring or AuctionVerse fantasy scoring.</p><div className="mt-3 grid gap-2 sm:grid-cols-2"><button type="button" onClick={() => setFootballScoringRuleset('CLASSIC_FPL')} className={`border p-4 text-left ${footballScoringRuleset === 'CLASSIC_FPL' ? 'border-[var(--accent)] bg-[var(--accent)]/[0.07]' : 'border-[var(--border)] bg-[#080b10]'}`}><div className="text-sm font-black text-white">Classic FPL</div><div className="mt-1 text-[10px] leading-4 text-[var(--text-muted)]">Traditional Fantasy Premier League-style points.</div></button><button type="button" onClick={() => setFootballScoringRuleset('AUCTIONROOM_CUSTOM')} className={`border p-4 text-left ${footballScoringRuleset === 'AUCTIONROOM_CUSTOM' ? 'border-[var(--accent)] bg-[var(--accent)]/[0.07]' : 'border-[var(--border)] bg-[#080b10]'}`}><div className="text-sm font-black text-white">Fantasy Scoring</div><div className="mt-1 text-[10px] leading-4 text-[var(--text-muted)]">AuctionVerse's event-based football scoring system.</div></button></div></div>}

                <div className="flex items-start justify-between gap-4 border border-[var(--border)] bg-[#080b10] p-4"><div><div className="text-sm font-black text-white">Player Trades</div><div className="mt-1 text-[10px] leading-4 text-[var(--text-muted)]">Managers can offer player-for-player swaps after the auction. Maximum 3 accepted trades per week.</div></div><button type="button" onClick={() => setTradesEnabled((v) => !v)} className={`relative mt-1 h-6 w-11 shrink-0 rounded-full ${tradesEnabled ? 'bg-[var(--accent)]' : 'bg-slate-700'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-black transition ${tradesEnabled ? 'left-[22px]' : 'left-0.5'}`} /></button></div>
                <div className="flex items-start justify-between gap-4 border border-[var(--border)] bg-[#080b10] p-4"><div><div className="text-sm font-black text-white">Waivers</div><div className="mt-1 text-[10px] leading-4 text-[var(--text-muted)]">Allow managers to replace players from the unsold pool after the auction using waiver budget.</div></div><button type="button" onClick={() => setWaiversEnabled((v) => !v)} className={`relative mt-1 h-6 w-11 shrink-0 rounded-full ${waiversEnabled ? 'bg-[var(--accent)]' : 'bg-slate-700'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-black transition ${waiversEnabled ? 'left-[22px]' : 'left-0.5'}`} /></button></div>
              </section>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
              <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
                <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-400" /><div><div className="text-[10px] font-black uppercase tracking-[0.12em] text-emerald-400">Ready to create</div><h3 className="mt-1 text-xl font-black text-white">Review your league</h3></div></div>
                <div className="mt-5 divide-y divide-[var(--border)] border border-[var(--border)]">
                  <ReviewRow label="League" value={leagueName || 'Untitled'} />
                  <ReviewRow label="Competition" value={sport === 'Football' ? selectedCompetitionName : sport} />
                  <ReviewRow label="Mode" value={mode === 'AUCTION' ? `${auctionMode === 'LIVE' ? 'Live' : 'Manual'} Auction` : 'Snake Draft'} />
                  <ReviewRow label="Teams" value={String(numTeams)} />
                  {sport === 'Football' && <ReviewRow label="Scoring" value={footballScoringRuleset === 'CLASSIC_FPL' ? 'Classic FPL' : 'Fantasy Scoring'} />}
                  <ReviewRow label="Trades" value={tradesEnabled ? 'Enabled' : 'Disabled'} />
                  <ReviewRow label="Waivers" value={waiversEnabled ? 'Enabled' : 'Disabled'} />
                </div>
              </section>

              <section className="border border-[var(--border)] bg-[var(--main-surface)] p-5">
                <div className="text-[10px] font-black uppercase tracking-[0.12em] text-[var(--accent)]">Invite managers</div><h3 className="mt-1 text-xl font-black text-white">Your league code</h3><p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">Share this code after creating the league. Managers use it to join.</p>
                <div className="mt-5 border border-[var(--border)] bg-[#080b10] p-5 text-center"><div className="font-mono text-3xl font-black tracking-[0.25em] text-[var(--accent)]">{inviteCode}</div></div>
                <div className="mt-3 grid grid-cols-2 gap-2"><button type="button" onClick={handleCopyCode} className="inline-flex min-h-[42px] items-center justify-center gap-2 border border-[var(--border)] bg-[#080b10] text-xs font-black text-white">{copiedCode ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}{copiedCode ? 'Copied' : 'Copy'}</button><button type="button" onClick={() => setInviteCode(generate6CharInviteCode())} className="inline-flex min-h-[42px] items-center justify-center gap-2 border border-[var(--border)] bg-[#080b10] text-xs font-black text-white"><RefreshCw className="h-4 w-4" />New Code</button></div>
              </section>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] bg-[#0d1117] px-5 py-4 sm:px-7">
          <button type="button" onClick={step === 1 ? onClose : () => setStep((s) => Math.max(1, s - 1))} className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--border)] px-4 text-xs font-black text-white"><ArrowLeft className="h-4 w-4" />{step === 1 ? 'Cancel' : 'Back'}</button>
          {step < 3 ? <button type="button" onClick={() => setStep((s) => Math.min(3, s + 1))} disabled={step === 1 && !canContinueStep1} className="inline-flex min-h-[44px] items-center gap-2 bg-[var(--accent)] px-5 text-xs font-black text-black disabled:opacity-35">Continue <ArrowRight className="h-4 w-4" /></button> : <button type="button" onClick={handleSubmit} disabled={isSubmitting || !canContinueStep1 || !isLoggedIn} className="inline-flex min-h-[44px] items-center gap-2 bg-[var(--accent)] px-5 text-xs font-black text-black disabled:opacity-35">{isSubmitting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{isSubmitting ? 'Creating...' : 'Create League'}</button>}
        </div>
      </div>
    </div>
  );
};

const ReviewRow = ({ label, value }: { label: string; value: string }) => <div className="grid grid-cols-[110px_1fr] gap-3 px-4 py-3"><span className="text-[10px] font-black uppercase tracking-[0.08em] text-[var(--text-muted)]">{label}</span><span className="text-sm font-bold text-white">{value}</span></div>;
